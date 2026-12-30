// Claude Code CLI headless process management (adapted from Anyplane's MIT-licensed
// server/src/backends/claude/processManager.ts, trimmed for the embedded engine).

import { existsSync } from 'node:fs'
import { spawn, spawnSync, type Subprocess } from 'bun'
import {
  childEnv,
  claudeSpawnArgv,
  errorMessage,
  log,
  pumpLines,
  resolveClaudeCommand,
  warn,
} from './util'
import {
  coerceCallUsage,
  contextUsageOf,
  contextWindowOf,
  rememberSessionModel,
} from './claude-transcript'
import type { ApprovalDecision, CliMessage, ConnectionMode, ImageAttachment } from './types'

export type SessionRunState = 'idle' | 'running' | 'requires_action'

export interface BackgroundTask {
  id: string
  description: string
  taskType?: string
  toolUseId?: string
  parentToolUseId?: string
  startedAt: number
  lastToolName?: string
  summary?: string
}

export interface ClaudeSpawnOpts {
  cwd: string
  resumeSessionId?: string
  forkFromSessionId?: string
  permissionMode?: string
  model?: string
  effort?: string
  sessionName?: string
  mode?: ConnectionMode
}

export interface ClaudeCallbacks {
  onMessage(msg: CliMessage): void
  onApprovalRequest(req: { requestId: string; toolName: string; input: unknown; toolUseId?: string }): void
  onStatusChange?(): void
  onTurnTearingDown?(): void
  onExit(code: number): void
}

export function isInternalUserMessage(m: Record<string, unknown>): boolean {
  if (m.type !== 'user') return false
  if (m.isMeta === true || m.isSynthetic === true || m.isCompactSummary === true) return true
  const origin = m.origin
  if (origin && typeof origin === 'object' && (origin as { kind?: unknown }).kind === 'task-notification') return true
  const content = (m.message as { content?: unknown } | undefined)?.content
  const text = typeof content === 'string' ? content : undefined
  if (!text) return false
  const withoutEnvelopes = text
    .replace(/<task-notification\b[^>]*>[\s\S]*?<\/task-notification>/gi, '')
    .replace(/<system-reminder\b[^>]*>[\s\S]*?<\/system-reminder>/gi, '')
    .trim()
  return withoutEnvelopes.length === 0 && /<(?:task-notification|system-reminder)\b/i.test(text)
}

let reqCounter = 0
function nextRequestId(): string {
  return `ccr-${Date.now().toString(36)}-${++reqCounter}`
}

/**
 * 参考 Claude Desktop 启动 bundled claude-code 时的 CLAUDE_LAUNCHER_CONTRACT：
 * desktop 模式使用 --await-initialize / --replay-user-messages / --setting-sources /
 * --thinking-display 与预分配 --session-id；agent 模式保持原有参数不变。
 */
export function buildClaudeArgs(opts: ClaudeSpawnOpts, assignedSessionId?: string): string[] {
  const desktop = opts.mode === 'desktop'
  const args = [
    '--print',
    '--verbose',
    '--input-format', 'stream-json',
    '--output-format', 'stream-json',
    '--include-partial-messages',
    '--allow-dangerously-skip-permissions',
  ]
  if (desktop) {
    args.push(
      '--permission-prompt-tool=stdio',
      '--replay-user-messages',
      '--thinking-display', 'summarized',
      '--setting-sources', 'user,project,local',
      '--await-initialize',
    )
  } else {
    args.push('--permission-prompt-tool', 'stdio')
  }
  if (opts.forkFromSessionId) {
    args.push('--fork-session', '--resume', opts.forkFromSessionId)
  } else if (opts.resumeSessionId) {
    args.push('--resume', opts.resumeSessionId)
  } else if (desktop && assignedSessionId) {
    args.push('--session-id', assignedSessionId)
  }
  if (opts.model) args.push('--model', opts.model)
  if (opts.effort) args.push('--effort', opts.effort)
  if (opts.sessionName) args.push('-n', opts.sessionName)
  if (opts.permissionMode) args.push('--permission-mode', opts.permissionMode)
  return args
}

function userMessage(
  text: string,
  priority?: 'now' | 'next' | 'later',
  images?: ImageAttachment[],
): Record<string, unknown> {
  const content: string | unknown[] = images?.length
    ? [
        ...images.map((img) => ({
          type: 'image',
          source: { type: 'base64', media_type: img.mediaType, data: img.dataBase64 },
        })),
        ...(text.trim() ? [{ type: 'text', text }] : []),
      ]
    : text
  return {
    type: 'user',
    message: { role: 'user', content },
    parent_tool_use_id: null,
    ...(priority ? { priority } : {}),
  }
}

export class ClaudeSession {
  key: string
  readonly opts: ClaudeSpawnOpts
  sessionId: string | undefined
  initModel: string | undefined
  exited = false
  slashCommands: Array<{ name: string; description?: string }> = []
  private sawStateEvents = false
  private runState: SessionRunState = 'idle'
  private fallbackBusy = false
  private busyStartedAt: number | undefined
  private activityAt: number | undefined
  private interruptRequested = false
  private activeTasks = new Map<string, BackgroundTask>()
  private toolUseParents = new Map<string, string>()
  private queuedTexts: Array<{ text: string; images?: ImageAttachment[] }> = []
  private proc: Subprocess | undefined
  private cb: ClaudeCallbacks
  private clientCount = 0
  private exitEmitted = false
  private disposing = false
  private desktopMode: boolean
  private allowedTools: Set<string> | undefined
  private usageAcc = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 }
  private lastCallUsage: { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number } | undefined
  private pendingControlRequests = new Map<
    string,
    { resolve: (response: unknown) => void; reject: (error: Error) => void; timeout: ReturnType<typeof setTimeout> }
  >()

  constructor(key: string, opts: ClaudeSpawnOpts, cb: ClaudeCallbacks) {
    this.key = key
    this.opts = opts
    this.cb = cb
    this.desktopMode = opts.mode === 'desktop'
  }

  get busy(): boolean {
    if (this.exited) return false
    if (this.queuedTexts.length > 0) return true
    if (this.pendingControlRequests.size > 0) return true
    if (this.fallbackBusy) return true
    if (this.sawStateEvents) return this.runState === 'running' || this.runState === 'requires_action'
    return false
  }

  get waiting(): boolean {
    if (this.exited) return false
    return this.runState === 'requires_action'
  }

  get sessionState(): SessionRunState {
    return this.exited ? 'idle' : this.runState
  }

  get busySince(): number | undefined {
    return this.busy ? this.busyStartedAt : undefined
  }

  get lastActivityAt(): number | undefined {
    return this.activityAt
  }

  get interrupting(): boolean {
    return this.interruptRequested && this.busy
  }

  get connectedClients(): number {
    return this.clientCount
  }

  get activeTaskCount(): number {
    return this.activeTasks.size
  }

  get backgroundTasks(): BackgroundTask[] {
    return [...this.activeTasks.values()].map((task) => ({ ...task }))
  }

  get tokenUsage() {
    return { ...this.usageAcc }
  }

  get contextUsage() {
    const u = this.lastCallUsage
    if (!u) return undefined
    return contextUsageOf(u, contextWindowOf(this.initModel ?? this.opts.model))
  }

  rememberAllowTool(toolName: string): void {
    ;(this.allowedTools ??= new Set()).add(toolName)
  }

  allowsTool(toolName: string): boolean {
    return this.allowedTools?.has(toolName) ?? false
  }

  discardAllowTools(): void {
    this.allowedTools = undefined
  }

  syncClients(count: number): void {
    this.clientCount = Math.max(0, count)
  }

  spawn(): void {
    if (this.proc && !this.exited) return
    const flagValues: Array<[string, string | undefined]> = [
      ['--model', this.opts.model],
      ['--effort', this.opts.effort],
      ['-n', this.opts.sessionName],
      ['--permission-mode', this.opts.permissionMode],
      ['--resume', this.opts.resumeSessionId ?? this.opts.forkFromSessionId],
    ]
    for (const [flag, v] of flagValues) {
      if (v !== undefined && v.startsWith('-')) throw new Error(`spawn 参数非法：${flag} 的值不得以 '-' 开头`)
    }
    if (!existsSync(this.opts.cwd)) throw new Error(`项目目录不存在: ${this.opts.cwd}`)
    const cmd = resolveClaudeCommand()
    const assignedSessionId =
      this.desktopMode && !this.opts.resumeSessionId && !this.opts.forkFromSessionId
        ? crypto.randomUUID()
        : undefined
    const args = buildClaudeArgs(this.opts, assignedSessionId)
    if (assignedSessionId) this.sessionId = assignedSessionId

    log(`[session ${this.key}] spawn: ${cmd} ${args.join(' ')}`)
    try {
      this.proc = spawn(claudeSpawnArgv(args, cmd), {
        cwd: this.opts.cwd,
        stdin: 'pipe',
        stdout: 'pipe',
        stderr: 'pipe',
        env: childEnv({
          CLAUDE_CODE_ENABLE_SDK_FILE_CHECKPOINTING: '1',
          CLAUDE_CODE_EMIT_SESSION_STATE_EVENTS: '1',
        }),
      })
    } catch (e) {
      this.exited = true
      this.proc = undefined
      throw new Error(`无法启动 claude CLI (${cmd}): ${errorMessage(e)}`)
    }
    const proc = this.proc
    log(`[session ${this.key}] spawned pid=${proc.pid}`)
    this.exited = false
    this.exitEmitted = false
    this.disposing = false
    this.sawStateEvents = false
    this.runState = 'idle'
    this.fallbackBusy = false
    this.busyStartedAt = undefined
    this.activityAt = Date.now()
    this.interruptRequested = false
    this.activeTasks.clear()
    this.toolUseParents.clear()
    const initTimeout = this.desktopMode ? 15_000 : 10_000
    const initOnce = () => this.sendControlAndWait('initialize', { promptSuggestions: true }, initTimeout)
    void initOnce()
      .catch((err) => {
        if (!this.desktopMode || this.exited || !this.proc) throw err
        warn(`[session ${this.key}] desktop initialize 首次失败，重试一次:`, errorMessage(err))
        return initOnce()
      })
      .then((resp) => {
        const commands = (resp as { commands?: Array<{ name?: string; description?: string }> } | undefined)?.commands
        if (Array.isArray(commands)) {
          this.slashCommands = commands
            .filter((c): c is { name: string; description?: string } => typeof c?.name === 'string')
            .map((c) => ({ name: c.name, description: c.description }))
          this.cb.onStatusChange?.()
        }
      })
      .catch((err) => {
        if (this.desktopMode && !this.exited) warn(`[session ${this.key}] desktop initialize 失败:`, errorMessage(err))
      })
    void pumpLines(
      proc.stdout as ReadableStream<Uint8Array>,
      (line) => this.handleLine(line),
      (e) => warn(`[session ${this.key}] stdout 读取异常:`, e),
    )
    void (async () => {
      try {
        const stderrText = await new Response(proc.stderr as ReadableStream<Uint8Array>).text()
        if (stderrText.trim()) log(`[session ${this.key}] stderr: ${stderrText.trim().slice(0, 1500)}`)
      } catch {}
    })()
    void proc.exited.then((code) => {
      log(`[session ${this.key}] exited code=${code}`)
      this.emitExit(code)
    })
  }

  write(msg: Record<string, unknown>): void {
    if (!this.proc || this.exited) throw new Error('进程未运行')
    const stdin = this.proc.stdin
    if (typeof stdin === 'number' || !stdin) throw new Error('stdin 不可用')
    stdin.write(JSON.stringify(msg) + '\n')
  }

  sendUserText(text: string, sendMode?: 'steer' | 'queue', images?: ImageAttachment[]): void {
    if (sendMode === 'queue' && this.busy) {
      this.queuedTexts.push({ text, images })
      this.cb.onStatusChange?.()
      return
    }
    const wasBusy = this.busy
    const priority = sendMode === 'steer' && wasBusy ? ('now' as const) : undefined
    this.write(userMessage(text, priority, images))
    if (priority) this.cb.onTurnTearingDown?.()
    if (!wasBusy) this.busyStartedAt = Date.now()
    this.activityAt = Date.now()
    this.interruptRequested = false
    this.fallbackBusy = true
    this.cb.onStatusChange?.()
  }

  sendControl(subtype: string, extra: Record<string, unknown> = {}): string {
    const requestId = nextRequestId()
    this.write({ type: 'control_request', request_id: requestId, request: { ...extra, subtype } })
    if (subtype === 'interrupt') {
      this.interruptRequested = true
      this.activityAt = Date.now()
      this.cb.onTurnTearingDown?.()
    }
    return requestId
  }

  sendControlAndWait(subtype: string, extra: Record<string, unknown> = {}, timeoutMs = 15_000): Promise<unknown> {
    return new Promise((resolve, reject) => {
      let requestId: string
      try {
        requestId = this.sendControl(subtype, extra)
      } catch (error) {
        reject(error instanceof Error ? error : new Error(String(error)))
        return
      }
      const timeout = setTimeout(() => {
        this.pendingControlRequests.delete(requestId)
        reject(new Error(`控制请求 ${subtype} 超时`))
      }, timeoutMs)
      this.pendingControlRequests.set(requestId, { resolve, reject, timeout })
    })
  }

  sendApproval(requestId: string, decision: ApprovalDecision): void {
    this.write({
      type: 'control_response',
      response: { subtype: 'success', request_id: requestId, response: decision },
    })
  }

  attachClient(): void {
    this.clientCount++
  }

  detachClient(): void {
    this.clientCount = Math.max(0, this.clientCount - 1)
  }

  dispose(): void {
    this.disposing = true
    this.discardAllowTools()
    const pid = this.proc?.pid
    try {
      this.proc?.kill()
    } catch (e) {
      warn(`[session ${this.key}] proc.kill failed pid=${pid}:`, e)
    }
    if (process.platform === 'win32' && pid) {
      try {
        spawnSync(['taskkill', '/PID', String(pid), '/T', '/F'], { stdout: 'ignore', stderr: 'ignore', stdin: 'ignore' })
      } catch {}
    }
    this.proc = undefined
    this.emitExit(-1)
  }

  private emitExit(code: number): void {
    if (this.exitEmitted) return
    this.exitEmitted = true
    this.exited = true
    this.fallbackBusy = false
    this.runState = 'idle'
    this.busyStartedAt = undefined
    this.interruptRequested = false
    this.activityAt = Date.now()
    this.activeTasks.clear()
    this.toolUseParents.clear()
    this.queuedTexts.length = 0
    for (const pending of this.pendingControlRequests.values()) {
      clearTimeout(pending.timeout)
      pending.reject(new Error('Claude 进程已退出'))
    }
    this.pendingControlRequests.clear()
    if (this.desktopMode && !this.disposing && code !== 0) {
      const resumable = this.sessionId
      this.cb.onMessage({
        type: 'system',
        subtype: 'status',
        text: resumable
          ? `⚠ Claude 进程意外退出（code=${code}），下一条消息会自动通过 --resume 恢复`
          : `⚠ Claude 进程意外退出（code=${code}）`,
      })
    }
    this.cb.onExit(code)
  }

  private flushQueue(): void {
    if (this.exited || this.queuedTexts.length === 0) return
    if (this.sawStateEvents ? this.runState !== 'idle' : this.fallbackBusy) return
    const next = this.queuedTexts.shift()!
    try {
      this.sendUserText(next.text, undefined, next.images)
    } catch (e) {
      warn(`[session ${this.key}] 排队消息发送失败:`, e)
      this.queuedTexts.unshift(next)
    }
  }

  private noteContextUsage(u: unknown): void {
    const next = coerceCallUsage(u)
    if (!next) return
    if (next.inputTokens + next.outputTokens + next.cacheReadTokens + next.cacheWriteTokens === 0) return
    const prev = this.lastCallUsage
    if (
      prev &&
      prev.inputTokens === next.inputTokens &&
      prev.outputTokens === next.outputTokens &&
      prev.cacheReadTokens === next.cacheReadTokens &&
      prev.cacheWriteTokens === next.cacheWriteTokens
    ) {
      return
    }
    this.lastCallUsage = next
    this.cb.onStatusChange?.()
  }

  private handleLine(line: string): void {
    let msg: CliMessage
    try {
      msg = JSON.parse(line) as CliMessage
    } catch {
      warn(`[session ${this.key}] 非 JSON 行:`, line.slice(0, 200))
      return
    }
    this.activityAt = Date.now()
    if (msg.type === 'system' && msg.subtype === 'init') {
      this.sessionId = typeof msg.session_id === 'string' ? msg.session_id : this.sessionId
      if (typeof msg.model === 'string') {
        this.initModel = msg.model
        if (this.sessionId) rememberSessionModel(this.sessionId, msg.model)
      }
      if (Array.isArray(msg.slash_commands)) {
        const commands = (msg.slash_commands as unknown[])
          .map((c) => (typeof c === 'string' ? { name: c } : (c as { name?: string; description?: string })))
          .filter((c): c is { name: string; description?: string } => typeof c?.name === 'string')
        if (commands.length) this.slashCommands = commands
      }
      log(`[session ${this.key}] init session_id=${this.sessionId}`)
      this.cb.onStatusChange?.()
    }

    if (msg.type === 'system' && msg.subtype === 'session_state_changed') {
      const st = msg.state
      if (st === 'idle' || st === 'running' || st === 'requires_action') {
        this.sawStateEvents = true
        this.runState = st
        if (st === 'idle') {
          this.fallbackBusy = false
          this.busyStartedAt = undefined
          this.interruptRequested = false
          this.activeTasks.clear()
          this.flushQueue()
        } else if (!this.busyStartedAt) {
          this.busyStartedAt = Date.now()
        }
        this.cb.onStatusChange?.()
      }
    }

    if (msg.type === 'assistant' && typeof msg.parent_tool_use_id === 'string') {
      const content = (msg as { message?: { content?: unknown } }).message?.content
      if (Array.isArray(content)) {
        for (const block of content) {
          const b = block as { type?: string; id?: string; name?: string } | undefined
          if (b?.type === 'tool_use' && typeof b.id === 'string' && (b.name === 'Agent' || b.name === 'Task')) {
            this.toolUseParents.set(b.id, msg.parent_tool_use_id)
          }
        }
      }
    }
    if (msg.type === 'system' && msg.subtype === 'task_started' && typeof msg.task_id === 'string') {
      const toolUseId = typeof msg.tool_use_id === 'string' ? msg.tool_use_id : undefined
      this.activeTasks.set(msg.task_id, {
        id: msg.task_id,
        description: typeof msg.description === 'string' ? msg.description : '',
        taskType: typeof msg.task_type === 'string' ? msg.task_type : undefined,
        toolUseId,
        parentToolUseId: toolUseId ? this.toolUseParents.get(toolUseId) : undefined,
        startedAt: Date.now(),
      })
      this.cb.onStatusChange?.()
    }
    if (msg.type === 'system' && msg.subtype === 'task_progress' && typeof msg.task_id === 'string') {
      const task = this.activeTasks.get(msg.task_id)
      if (task) {
        if (typeof msg.last_tool_name === 'string') task.lastToolName = msg.last_tool_name
        if (typeof msg.summary === 'string') task.summary = msg.summary
      }
      this.cb.onStatusChange?.()
    }
    if (msg.type === 'system' && msg.subtype === 'task_notification' && typeof msg.task_id === 'string') {
      if (this.activeTasks.delete(msg.task_id)) this.cb.onStatusChange?.()
    }
    if (msg.type === 'result') {
      this.fallbackBusy = false
      this.runState = 'idle'
      this.busyStartedAt = undefined
      this.interruptRequested = false
      this.activeTasks.clear()
      this.flushQueue()
      this.cb.onStatusChange?.()
    }
    if (msg.type === 'assistant' && msg.parent_tool_use_id == null && msg.isSidechain !== true) {
      this.noteContextUsage((msg.message as { usage?: unknown } | undefined)?.usage)
    }
    if (msg.type === 'result' && msg.usage && typeof msg.usage === 'object') {
      const u = msg.usage as Record<string, unknown>
      const acc = (field: keyof typeof this.usageAcc, v: unknown) => {
        this.usageAcc[field] += Number(v ?? 0) || 0
      }
      acc('inputTokens', u.input_tokens)
      acc('outputTokens', u.output_tokens)
      acc('cacheReadTokens', u.cache_read_input_tokens)
      acc('cacheWriteTokens', u.cache_creation_input_tokens)
      const out = Number(u.output_tokens ?? 0) || 0
      if (this.lastCallUsage && out !== this.lastCallUsage.outputTokens) {
        this.lastCallUsage = { ...this.lastCallUsage, outputTokens: out }
      }
      this.cb.onStatusChange?.()
    }

    if (msg.type === 'control_response' && msg.response) {
      const response = msg.response as {
        subtype?: unknown
        request_id?: unknown
        response?: unknown
        error?: unknown
      }
      const requestId = typeof response.request_id === 'string' ? response.request_id : undefined
      const pending = requestId ? this.pendingControlRequests.get(requestId) : undefined
      if (pending && requestId) {
        this.pendingControlRequests.delete(requestId)
        clearTimeout(pending.timeout)
        if (response.subtype === 'success') pending.resolve(response.response)
        else pending.reject(new Error(typeof response.error === 'string' ? response.error : '控制请求失败'))
        this.cb.onStatusChange?.()
        return
      }
    }

    if (msg.type === 'control_request' && typeof msg.request_id === 'string' && msg.request) {
      const req = msg.request
      if (req.subtype === 'can_use_tool') {
        if (!this.sawStateEvents) this.fallbackBusy = true
        this.cb.onApprovalRequest({
          requestId: msg.request_id,
          toolName: String(req.tool_name ?? ''),
          input: req.input,
          toolUseId: req.tool_use_id as string | undefined,
        })
        this.cb.onStatusChange?.()
        return
      }
    }
    if (isInternalUserMessage(msg as Record<string, unknown>)) return
    if (msg.type === 'system' && msg.subtype === 'thinking_tokens') return
    this.cb.onMessage(msg)
  }
}

class ClaudeProcessManager {
  private sessions = new Map<string, ClaudeSession>()

  get(key: string): ClaudeSession | undefined {
    return this.sessions.get(key)
  }

  ensure(key: string, opts: ClaudeSpawnOpts, cb: ClaudeCallbacks): ClaudeSession {
    const existing = this.sessions.get(key)
    if (existing && !existing.exited) return existing
    if (existing) this.sessions.delete(key)
    const s = new ClaudeSession(key, opts, {
      ...cb,
      onExit: (code) => {
        if (this.sessions.get(key) !== s) return
        this.sessions.delete(key)
        cb.onExit(code)
      },
    })
    this.sessions.set(key, s)
    try {
      s.spawn()
    } catch (e) {
      this.sessions.delete(key)
      throw e
    }
    return s
  }

  dispose(key: string): void {
    const s = this.sessions.get(key)
    if (!s) return
    this.sessions.delete(key)
    s.dispose()
  }

  rekey(oldKey: string, newKey: string): boolean {
    const s = this.sessions.get(oldKey)
    if (!s) return false
    this.sessions.delete(oldKey)
    s.key = newKey
    this.sessions.set(newKey, s)
    return true
  }

  disposeAll(): void {
    const all = [...this.sessions.values()]
    this.sessions.clear()
    for (const s of all) s.dispose()
  }
}

export const claudeProcesses = new ClaudeProcessManager()
