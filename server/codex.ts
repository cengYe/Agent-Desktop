// Embedded Codex engine: one shared `codex app-server --stdio` process + thread sessions
// (adapted from Anyplane's MIT-licensed codex runtime/session modules).

import { homedir } from 'node:os'
import { join } from 'node:path'
import { connectCodexAppServer, killCodexDesktopServer, RpcError, type RpcChannel } from './codex-rpc'
import { readHistoryForThread, threadMeta } from './codex-history'
import { listThreadsFromDisk } from './codex-discovery'
import {
  mapThreadStatus,
  partialToolResultMsg,
  ThreadTranslator,
  turnCompletedMsg,
  type ThreadItem,
} from './codex-translate'
import { saveUpload } from './uploads'
import { defaultMode } from './session-modes'
import { errorMessage, log, warn } from './util'
import type { ApprovalDecision, CliMessage, ConnectionMode, HistoryMessage } from './types'

type Params = Record<string, unknown>

export interface CodexModelInfo {
  id: string
  label: string
  description: string
  efforts: Array<{ value: string; description: string }>
  defaultEffort?: string
  isDefault?: boolean
}

export interface CodexCallbacks {
  onMessage(msg: CliMessage): void
  onApprovalRequest(req: { requestId: string; toolName: string; input: unknown; toolUseId?: string }): void
  onApprovalResolved?(requestId: string): void
  onStatusChange?(): void
  onExit(code: number): void
}

export interface CodexSpawnOpts {
  cwd?: string
  resumeThreadId?: string
  model?: string
  permissionMode?: string
  effort?: string
  mode?: ConnectionMode
}

/**
 * 对齐官方 Codex 客户端默认（Auto）策略：workspace-write 沙箱内自动执行，
 * 不为沙箱升级反复弹审批；只对额外权限申请与 MCP 征询询问用户。
 */
const CODEX_AUTO_APPROVAL = {
  granular: {
    sandbox_approval: false,
    rules: false,
    skill_approval: false,
    request_permissions: true,
    mcp_elicitations: true,
  },
}

export function mapPermissionMode(mode?: string): { approvalPolicy?: unknown; sandbox?: string } {
  switch (mode) {
    case 'readOnly':
    case 'plan':
      return { approvalPolicy: 'on-request', sandbox: 'read-only' }
    case 'workspaceAuto':
    case 'acceptEdits':
    case 'auto':
      return { approvalPolicy: 'never', sandbox: 'workspace-write' }
    case 'fullAccess':
    case 'bypassPermissions':
      return { approvalPolicy: 'never', sandbox: 'danger-full-access' }
    case 'workspace':
    case 'default':
    default:
      return { approvalPolicy: CODEX_AUTO_APPROVAL, sandbox: 'workspace-write' }
  }
}

function sandboxPolicyOf(kebab: string): Record<string, unknown> | undefined {
  const map: Record<string, string> = {
    'read-only': 'readOnly',
    'workspace-write': 'workspaceWrite',
    'danger-full-access': 'dangerFullAccess',
  }
  const type = map[kebab]
  return type ? { type } : undefined
}

function mapTokenUsage(u: Record<string, number> | undefined) {
  const n = (v: unknown) => Number(v ?? 0) || 0
  return {
    inputTokens: n(u?.inputTokens),
    outputTokens: n(u?.outputTokens),
    cacheReadTokens: n(u?.cachedInputTokens),
    cacheWriteTokens: n(u?.cacheWriteInputTokens),
    reasoningTokens: n(u?.reasoningOutputTokens),
  }
}

function mapApprovalDecision(d: ApprovalDecision): string {
  if (d.behavior === 'allow') {
    return (d as { updatedPermissions?: unknown }).updatedPermissions ? 'acceptForSession' : 'accept'
  }
  return 'decline'
}

interface OutputBuf {
  text: string
  truncated?: boolean
  mode: 'accumulate' | 'latest'
  dirty: boolean
}

const OUTPUT_PARTIAL_MS = 300
const OUTPUT_PARTIAL_CAP = 32 * 1024

export class CodexSession {
  key: string
  threadId: string | undefined
  exited = false
  historyMode: string | undefined
  private runState: 'idle' | 'running' | 'requires_action' = 'idle'
  private busyStartedAt: number | undefined
  private activityAt: number | undefined
  private interruptRequested = false
  private clientCount = 0
  private currentTurnId: string | undefined
  private nextStartId = 0
  private pendingStartId = 0
  private interruptSentForTurnId: string | undefined
  private approvals = new Map<string, { rpcId: number | string; input?: unknown; channel?: RpcChannel }>()
  readonly mode: ConnectionMode
  private translator: ThreadTranslator | undefined
  private lastUsage: Record<string, number> | undefined
  private totalUsage: Record<string, number> | undefined
  private turnStartOutputTokens: number | undefined
  private modelContextWindow: number | undefined
  private turnOverrides: Params = {}
  private starting: Promise<void> | undefined
  private outputBufs = new Map<string, OutputBuf>()
  private outputFlushTimer: ReturnType<typeof setTimeout> | undefined
  private allowedTools = new Set<string>()
  private lastSelfRename: { name: string; at: number } | undefined
  private cb: CodexCallbacks

  constructor(
    key: string,
    private opts: CodexSpawnOpts,
    private runtime: CodexRuntime,
    cb: CodexCallbacks,
  ) {
    this.key = key
    this.threadId = opts.resumeThreadId
    this.cb = cb
    this.mode = opts.mode === 'desktop' ? 'desktop' : 'agent'
    this.applyPermissionMode(opts.permissionMode)
  }

  get connectionMode(): ConnectionMode {
    return this.mode
  }

  private rpcRequest(method: string, params?: unknown, timeoutMs?: number): Promise<unknown> {
    return this.runtime.rpcRequest(method, params, timeoutMs, this.mode)
  }

  rebind(cb: CodexCallbacks): void {
    this.cb = cb
  }

  get sessionId(): string | undefined {
    return this.threadId
  }
  get busy(): boolean {
    return !this.exited && this.runState !== 'idle'
  }
  get waiting(): boolean {
    return !this.exited && this.runState === 'requires_action'
  }
  get sessionState() {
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
  get cwd(): string | undefined {
    return this.opts.cwd
  }
  get tokenUsage() {
    return mapTokenUsage(this.totalUsage)
  }
  get contextUsage() {
    const u = this.lastUsage
    const w = this.modelContextWindow
    if (!u || !w) return undefined
    return {
      usedTokens: Number(u.totalTokens ?? 0) || 0,
      windowSize: w,
      ...mapTokenUsage(u),
    }
  }

  rememberAllowTool(toolName: string): void {
    this.allowedTools.add(toolName)
  }
  allowsTool(toolName: string): boolean {
    return this.allowedTools.has(toolName)
  }
  discardAllowTools(): void {
    this.allowedTools.clear()
  }

  syncClients(count: number): void {
    this.clientCount = Math.max(0, count)
  }
  attachClient(): void {
    this.clientCount++
  }
  detachClient(): void {
    this.clientCount = Math.max(0, this.clientCount - 1)
  }

  async start(): Promise<void> {
    if (this.threadId && this.translator) return
    if (this.starting) return this.starting
    this.starting = this.doStart()
    try {
      await this.starting
    } finally {
      this.starting = undefined
    }
  }

  private async doStart(): Promise<void> {
    if (this.threadId && this.translator) return
    const rpc = await this.runtime.ensureRpc(this.mode)
    const perm = mapPermissionMode(this.opts.permissionMode)
    try {
      if (this.threadId) {
        const res = (await rpc.request('thread/resume', {
          threadId: this.threadId,
          excludeTurns: true,
          ...perm,
          ...(this.opts.model ? { model: this.opts.model } : {}),
        })) as { thread?: { historyMode?: string; cwd?: string } }
        this.historyMode = res.thread?.historyMode
        if (res.thread?.cwd) this.opts.cwd = res.thread.cwd
      } else {
        const res = (await rpc.request('thread/start', {
          cwd: this.opts.cwd,
          ...perm,
          ...(this.opts.model ? { model: this.opts.model } : {}),
          serviceName: 'agent-desktop',
          historyMode: 'paginated',
        })) as { thread: { id: string; cwd?: string; historyMode?: string } }
        this.threadId = res.thread.id
        this.historyMode = res.thread.historyMode
        if (res.thread.cwd) this.opts.cwd = res.thread.cwd
      }
    } catch (e) {
      if (e instanceof RpcError && e.code === -32600) {
        throw new Error(`该线程正被另一个 codex 进程占用（TUI/VSCode？），请先关闭那边: ${e.message}`)
      }
      throw e
    }
    this.translator = new ThreadTranslator()
    this.runtime.registerThread(this.threadId!, this)
    this.applyPermissionMode(this.opts.permissionMode)
    if (this.opts.effort) this.turnOverrides.effort = this.opts.effort
    this.activityAt = Date.now()
    this.cb.onMessage({ type: 'system', subtype: 'init', session_id: this.threadId, model: this.opts.model } as CliMessage)
    this.cb.onStatusChange?.()
  }

  handleNotification(method: string, params: Params): void {
    const t = this.translator
    this.activityAt = Date.now()
    switch (method) {
      case 'thread/status/changed': {
        const st = mapThreadStatus(params.status as { type?: string } | undefined)
        if (this.approvals.size === 0) this.setRunState(st)
        break
      }
      case 'turn/started': {
        this.pendingStartId = 0
        this.currentTurnId = (params.turn as { id?: string })?.id
        this.turnStartOutputTokens = Number(this.totalUsage?.outputTokens) || 0
        this.setRunState('running')
        if (this.interruptRequested && this.currentTurnId) this.requestTurnInterrupt(this.currentTurnId)
        break
      }
      case 'turn/completed': {
        const turn = (params.turn as Params) ?? {}
        const beforeTotal = this.turnStartOutputTokens
        const afterTotal = Number(this.totalUsage?.outputTokens) || 0
        const turnOutputTokens = beforeTotal != null && afterTotal >= beforeTotal
          ? afterTotal - beforeTotal
          : Number(this.lastUsage?.outputTokens) || 0
        this.turnStartOutputTokens = undefined
        this.pendingStartId = 0
        this.currentTurnId = undefined
        this.interruptRequested = false
        this.interruptSentForTurnId = undefined
        this.setRunState('idle')
        this.resetOutputBufs()
        this.emit(turnCompletedMsg(this.threadId!, turn, { ...(this.lastUsage ?? {}), outputTokens: turnOutputTokens }))
        break
      }
      case 'thread/tokenUsage/updated': {
        const tu = params.tokenUsage as
          | { last?: Record<string, number>; total?: Record<string, number>; modelContextWindow?: number }
          | undefined
        if (!tu) break
        if (tu.last) this.lastUsage = tu.last
        if (tu.total) this.totalUsage = tu.total
        if (typeof tu.modelContextWindow === 'number' && tu.modelContextWindow > 0) this.modelContextWindow = tu.modelContextWindow
        this.cb.onStatusChange?.()
        break
      }
      case 'thread/name/updated': {
        const name = typeof params.threadName === 'string' ? params.threadName.trim() : ''
        if (!name) break
        const self = this.lastSelfRename
        if (self && self.name === name && Date.now() - self.at < 30_000) {
          this.lastSelfRename = undefined
          break
        }
        this.emit({ type: 'system', subtype: 'thread_renamed', text: name })
        break
      }
      case 'item/started': {
        const item = params.item as Params
        if ((item as { type?: string }).type === 'userMessage') break
        for (const m of t?.itemStarted(item as never) ?? []) this.emit(m)
        break
      }
      case 'item/completed': {
        const item = params.item as Params
        const itemType = (item as { type?: string }).type
        if (itemType === 'userMessage') break
        const itemId = (item as { id?: string }).id
        if (itemId) this.outputBufs.delete(itemId)
        if (itemType === 'contextCompaction') {
          this.emit({ type: 'system', subtype: 'compact_boundary', uuid: itemId } as CliMessage)
          break
        }
        for (const m of t?.itemCompleted(item as never) ?? []) this.emit(m)
        break
      }
      case 'item/agentMessage/delta':
      case 'item/reasoning/textDelta':
      case 'item/reasoning/summaryTextDelta':
      case 'item/reasoning/summaryPartAdded': {
        for (const m of t?.itemDelta(method, params) ?? []) this.emit(m)
        break
      }
      case 'item/commandExecution/outputDelta': {
        this.noteOutputDelta(String(params.itemId ?? ''), String(params.delta ?? ''), 'accumulate')
        break
      }
      case 'item/commandExecution/terminalInteraction': {
        this.noteOutputDelta(String(params.itemId ?? ''), String(params.stdin ?? ''), 'accumulate')
        break
      }
      case 'item/mcpToolCall/progress': {
        this.noteOutputDelta(String(params.itemId ?? ''), String(params.message ?? ''), 'latest')
        break
      }
      case 'serverRequest/resolved': {
        const rid = (params as { requestId?: string | number }).requestId
        if (rid !== undefined && this.approvals.delete(`cx-${rid}`)) {
          this.cb.onApprovalResolved?.(`cx-${rid}`)
          if (this.approvals.size === 0 && this.runState === 'requires_action') {
            this.setRunState(this.currentTurnId ? 'running' : 'idle')
          }
        }
        break
      }
      case 'error': {
        const err = params.error as { message?: string } | undefined
        if (params.willRetry === true) {
          this.emit({ type: 'system', subtype: 'status', text: `⚠ ${err?.message ?? 'codex 错误'}（上游自动重试中）` })
          break
        }
        const failedTurnId = this.currentTurnId
        this.pendingStartId = 0
        this.currentTurnId = undefined
        this.turnStartOutputTokens = undefined
        this.interruptRequested = false
        this.interruptSentForTurnId = undefined
        this.emit({
          type: 'result',
          subtype: 'error',
          is_error: true,
          result: err?.message ?? 'codex 错误',
          session_id: this.threadId,
          ...(failedTurnId ? { turn_id: failedTurnId } : {}),
        })
        this.setRunState('idle')
        break
      }
      case 'warning': {
        this.emit({ type: 'system', subtype: 'status', text: `⚠ ${String(params.message ?? '')}` })
        break
      }
      default:
        break
    }
  }

  handleServerRequest(id: number | string, method: string, params: Params, channel?: RpcChannel): void {
    const requestId = `cx-${id}`
    let toolName = 'Bash'
    let input: unknown = params
    switch (method) {
      case 'item/commandExecution/requestApproval':
        toolName = 'Bash'
        input = { command: params.command ?? '', cwd: params.cwd, reason: params.reason }
        break
      case 'item/fileChange/requestApproval':
        toolName = 'Edit'
        input = {
          reason: params.reason,
          grantRoot: params.grantRoot,
          file_path: typeof params.grantRoot === 'string' ? params.grantRoot : undefined,
        }
        break
      case 'item/permissions/requestApproval':
        toolName = 'Permissions'
        input = { reason: params.reason, permissions: params.permissions }
        break
      default:
        warn(`[codex] 未处理的 server request: ${method}`)
        this.respondVia(channel, id, { decision: 'decline' })
        return
    }
    this.approvals.set(requestId, { rpcId: id, input, channel })
    this.setRunState('requires_action')
    this.cb.onApprovalRequest({ requestId, toolName, input, toolUseId: String(params.itemId ?? '') })
  }

  private enqueueInput(input: unknown[]): void {
    const threadId = this.threadId
    if (!threadId) return
    void this.rpcRequest('thread/queue/add', { threadId, input, clientUserMessageId: crypto.randomUUID() })
      .then(() => {
        if (this.exited || this.busy) return
        void this.rpcRequest('thread/queue/start', { threadId }, 5000).catch(() => {})
      })
      .catch((e) => this.emitError(`排队失败: ${errorMessage(e)}`))
  }

  sendUserText(text: string, sendMode?: 'steer' | 'queue', images?: Array<{ name: string; mediaType: string; dataBase64: string }>): void {
    if (!this.threadId) throw new Error('线程未启动')
    this.activityAt = Date.now()
    const imageInputs = (images ?? []).map((img) => ({ type: 'localImage', path: saveUpload(img) }))
    const input = [...imageInputs, ...(text.trim() ? [{ type: 'text', text }] : [])]
    if (input.length === 0) return
    if (sendMode === 'queue') {
      if (!this.busy) this.startTurn(input)
      else this.enqueueInput(input)
      return
    }
    if (sendMode === 'steer' && this.currentTurnId) {
      const turnId = this.currentTurnId
      void this.rpcRequest('turn/steer', { threadId: this.threadId, input, expectedTurnId: turnId })
        .catch(() => {
          if (this.exited) return
          if (this.busy) this.enqueueInput(input)
          else this.startTurn(input)
        })
      return
    }
    this.startTurn(input)
  }

  private startTurn(input: unknown[]): void {
    const threadId = this.threadId
    if (!threadId) return
    const startId = ++this.nextStartId
    this.pendingStartId = startId
    this.activityAt = Date.now()
    if (this.approvals.size === 0) this.setRunState('running')
    void this.rpcRequest('turn/start', {
      threadId,
      input,
      ...this.turnOverrides,
    })
      .then((res) => {
        if (this.exited || this.pendingStartId !== startId) return
        const turn = (res as { turn?: { id?: string } } | null)?.turn
        const id = typeof turn?.id === 'string' && turn.id ? turn.id : undefined
        if (id && !this.currentTurnId) {
          this.currentTurnId = id
          this.cb.onStatusChange?.()
        }
        if (this.interruptRequested && this.currentTurnId) this.requestTurnInterrupt(this.currentTurnId)
      })
      .catch((e) => {
        if (this.exited || this.pendingStartId !== startId) return
        this.pendingStartId = 0
        this.emitError(`发送失败: ${errorMessage(e)}`)
        if (!this.currentTurnId) this.setRunState('idle')
      })
  }

  private applyPermissionMode(mode?: string): void {
    const perm = mapPermissionMode(mode)
    this.turnOverrides.approvalPolicy = perm.approvalPolicy
    this.turnOverrides.sandboxPolicy = perm.sandbox ? sandboxPolicyOf(perm.sandbox) : undefined
  }

  private requestTurnInterrupt(turnId: string): void {
    const threadId = this.threadId
    if (!threadId || this.exited) return
    if (this.interruptSentForTurnId === turnId) return
    this.interruptSentForTurnId = turnId
    void this.rpcRequest('turn/interrupt', { threadId, turnId }, 5000).catch((e) => {
      if (this.exited) return
      if (this.interruptSentForTurnId === turnId) this.interruptSentForTurnId = undefined
      if (this.currentTurnId === turnId || !this.currentTurnId) {
        this.emit({ type: 'system', subtype: 'status', text: `⚠ 中断请求失败: ${errorMessage(e)}（等待强制停止）` })
      }
    })
  }

  private async resolveActiveTurnId(threadId: string): Promise<string | undefined> {
    const res = (await this.rpcRequest('thread/turns/list', { threadId, limit: 5 }, 4000)) as {
      data?: Array<{ id?: string; status?: string }>
    }
    const active = (res?.data ?? []).find((turn) => turn?.status === 'inProgress')
    return typeof active?.id === 'string' && active.id ? active.id : undefined
  }

  private interruptActiveTurn(): void {
    const threadId = this.threadId
    if (!threadId) return
    if (this.currentTurnId) {
      this.requestTurnInterrupt(this.currentTurnId)
      return
    }
    if (this.pendingStartId) return
    void this.resolveActiveTurnId(threadId)
      .then((turnId) => {
        if (this.exited) return
        if (turnId) {
          this.currentTurnId = turnId
          this.cb.onStatusChange?.()
          this.requestTurnInterrupt(turnId)
          return
        }
        this.pendingStartId = 0
        this.interruptRequested = false
        this.interruptSentForTurnId = undefined
        if (this.busy) {
          this.emit({
            type: 'result',
            subtype: 'error_during_execution',
            is_error: true,
            result: '已中断当前生成',
            session_id: threadId,
          })
          this.setRunState('idle')
        } else {
          this.cb.onStatusChange?.()
        }
      })
      .catch((e) => {
        if (this.exited) return
        this.emit({ type: 'system', subtype: 'status', text: `⚠ 无法确认当前回合: ${errorMessage(e)}（等待强制停止）` })
      })
  }

  sendControl(subtype: string, extra: Record<string, unknown> = {}): string {
    const reqId = `cx-ctl-${Date.now().toString(36)}`
    switch (subtype) {
      case 'interrupt': {
        if (!this.busy && !this.currentTurnId) break
        this.interruptRequested = true
        this.activityAt = Date.now()
        this.cb.onStatusChange?.()
        this.interruptActiveTurn()
        break
      }
      case 'set_model': {
        if (extra.model) this.turnOverrides.model = String(extra.model)
        break
      }
      case 'set_permission_mode': {
        this.applyPermissionMode(extra.mode as string | undefined)
        this.cb.onStatusChange?.()
        break
      }
      case 'compact': {
        if (this.threadId) {
          void this.rpcRequest('thread/compact/start', { threadId: this.threadId }).catch((e) => {
            this.emitError(`压缩失败: ${errorMessage(e)}`)
          })
        }
        break
      }
      case 'rename': {
        const name = String(extra.name ?? '').trim()
        if (!this.threadId || !name) break
        this.lastSelfRename = { name, at: Date.now() }
        void this.rpcRequest('thread/name/set', { threadId: this.threadId, name }).catch((e) => {
          if (this.lastSelfRename?.name === name) this.lastSelfRename = undefined
          this.emitError(`重命名失败: ${errorMessage(e)}`)
        })
        break
      }
      default:
        this.emitError(`codex 后端暂不支持控制请求 ${subtype}`)
    }
    return reqId
  }

  private respondVia(channel: RpcChannel | undefined, id: number | string, result: unknown): void {
    try {
      if (channel) channel.respond(id, result)
      else this.runtime.respondSafe(id, result)
    } catch {}
  }

  sendApproval(requestId: string, decision: ApprovalDecision): void {
    const pending = this.approvals.get(requestId)
    this.approvals.delete(requestId)
    if (!pending) return
    this.respondVia(pending.channel, pending.rpcId, { decision: mapApprovalDecision(decision) })
    if (this.approvals.size === 0 && this.runState === 'requires_action') {
      this.setRunState(this.currentTurnId ? 'running' : 'idle')
    }
  }

  write(msg: { type: string; variables?: Record<string, string> }): void {
    if (msg.type === 'update_environment_variables' && msg.variables?.CLAUDE_CODE_EFFORT_LEVEL) {
      this.turnOverrides.effort = msg.variables.CLAUDE_CODE_EFFORT_LEVEL
    }
  }

  noteSelfRename(name: string): void {
    this.lastSelfRename = { name, at: Date.now() }
  }
  clearSelfRename(name: string): void {
    if (this.lastSelfRename?.name === name) this.lastSelfRename = undefined
  }

  dispose(opts: { skipBackendCleanup?: boolean } = {}): void {
    if (this.exited) return
    const snapshot = {
      threadId: this.threadId,
      turnId: this.currentTurnId,
      wasBusy: this.busy,
      mode: this.mode,
    }
    this.discardAllowTools()
    this.resetOutputBufs()
    this.exited = true
    this.interruptRequested = false
    this.interruptSentForTurnId = undefined
    this.pendingStartId = 0
    this.busyStartedAt = undefined
    if (this.threadId) {
      this.runtime.unregisterThread(this.threadId, this)
    }
    if (snapshot.threadId && !opts.skipBackendCleanup) {
      this.runtime.cleanupDisposedThread(snapshot)
    }
    this.cb.onExit(-1)
  }

  handleProcessExit(): void {
    if (this.exited) return
    this.exited = true
    this.discardAllowTools()
    this.resetOutputBufs()
    this.interruptRequested = false
    this.interruptSentForTurnId = undefined
    this.pendingStartId = 0
    this.busyStartedAt = undefined
    this.setRunState('idle')
    this.cb.onExit(1)
  }

  private emit(msg: CliMessage): void {
    this.cb.onMessage(msg)
  }

  private emitError(text: string): void {
    this.emit({ type: 'result', subtype: 'error', is_error: true, result: text, session_id: this.threadId })
  }

  private noteOutputDelta(itemId: string, text: string, mode: OutputBuf['mode']): void {
    if (!itemId || !text || this.exited) return
    const b = this.outputBufs.get(itemId) ?? { text: '', mode, dirty: false }
    if (mode === 'latest') b.text = text
    else {
      b.text += text
      if (b.text.length > OUTPUT_PARTIAL_CAP) {
        b.text = b.text.slice(-OUTPUT_PARTIAL_CAP)
        b.truncated = true
      }
    }
    b.dirty = true
    this.outputBufs.set(itemId, b)
    if (!this.outputFlushTimer) {
      this.outputFlushTimer = setTimeout(() => {
        this.outputFlushTimer = undefined
        this.flushOutputPartials()
      }, OUTPUT_PARTIAL_MS)
    }
  }

  private flushOutputPartials(): void {
    if (this.exited) return
    for (const [itemId, b] of this.outputBufs) {
      if (!b.dirty) continue
      b.dirty = false
      const text = b.truncated ? `…（输出过快，中间有截断）\n${b.text}` : b.text
      this.emit(partialToolResultMsg(itemId, text, b.mode === 'accumulate'))
      b.text = ''
      b.truncated = false
    }
  }

  private resetOutputBufs(): void {
    if (this.outputFlushTimer) clearTimeout(this.outputFlushTimer)
    this.outputFlushTimer = undefined
    this.outputBufs.clear()
  }

  private setRunState(st: 'idle' | 'running' | 'requires_action'): void {
    if (this.runState === st) return
    this.runState = st
    if (st === 'idle') {
      this.busyStartedAt = undefined
      this.interruptRequested = false
    } else if (!this.busyStartedAt) {
      this.busyStartedAt = Date.now()
    }
    this.emit({ type: 'system', subtype: 'session_state_changed', state: st })
    this.cb.onStatusChange?.()
  }

}

export class CodexRuntime {
  private rpcByMode = new Map<ConnectionMode, RpcChannel>()
  private startingByMode = new Map<ConnectionMode, Promise<RpcChannel>>()
  private sessions = new Map<string, CodexSession>()
  private byThread = new Map<string, CodexSession>()
  private threadMetaCache = new Map<string, { historyMode?: string; cwd?: string }>()
  private reportedHome: string | undefined
  private plannedShutdown = false

  get home(): string {
    return this.reportedHome ?? process.env.CODEX_HOME ?? join(homedir(), '.codex')
  }

  peekRpc(mode: ConnectionMode = defaultMode()): RpcChannel | undefined {
    const rpc = this.rpcByMode.get(mode)
    return rpc && !rpc.exited ? rpc : undefined
  }

  async ensureRpc(mode: ConnectionMode = defaultMode()): Promise<RpcChannel> {
    const existing = this.rpcByMode.get(mode)
    if (existing && !existing.exited) return existing
    const starting = this.startingByMode.get(mode)
    if (starting) return starting
    const task = (async () => {
      const rpc = await connectCodexAppServer(mode)
      rpc.onNotification = (n) => this.demux(n.method, n.params as Params)
      rpc.onServerRequest = (r, channel) => this.demuxRequest(r.id, r.method, r.params as Params, channel)
      rpc.onExit = (code) => {
        if (this.rpcByMode.get(mode) === rpc) this.rpcByMode.delete(mode)
        if (this.plannedShutdown) log(`[codex] app-server(${mode}) 计划内退出 code=${code}`)
        else warn(`[codex] app-server(${mode}) 退出 code=${code}`)
        if (mode === 'agent') this.plannedShutdown = false
        for (const s of this.sessions.values()) {
          if (s.connectionMode === mode) s.handleProcessExit()
        }
      }
      const initRes = (await rpc.request(
        'initialize',
        {
          clientInfo: { name: 'agent-desktop', title: 'Agent-Desktop', version: '1.0.0' },
          capabilities: { experimentalApi: true },
        },
        { timeoutMs: 30_000 },
      )) as { codexHome?: string }
      rpc.notify('initialized', {})
      if (typeof initRes?.codexHome === 'string') this.reportedHome = initRes.codexHome
      this.rpcByMode.set(mode, rpc)
      log(`[codex] app-server(${mode}) 已就绪并完成握手`)
      return rpc
    })()
    this.startingByMode.set(mode, task)
    try {
      return await task
    } finally {
      this.startingByMode.delete(mode)
    }
  }

  async rpcRequest(method: string, params?: unknown, timeoutMs?: number, mode: ConnectionMode = defaultMode()): Promise<unknown> {
    const rpc = await this.ensureRpc(mode)
    return rpc.request(method, params, { timeoutMs })
  }

  respondSafe(id: number | string, result: unknown, channel?: RpcChannel): void {
    try {
      if (channel) {
        channel.respond(id, result)
        return
      }
      for (const rpc of this.rpcByMode.values()) {
        try {
          rpc.respond(id, result)
          return
        } catch {}
      }
    } catch {}
  }

  registerThread(threadId: string, s: CodexSession): void {
    this.byThread.set(threadId, s)
  }

  unregisterThread(threadId: string, s?: CodexSession): void {
    if (!s || this.byThread.get(threadId) === s) this.byThread.delete(threadId)
  }

  private demux(method: string, params: Params): void {
    const threadId = typeof params.threadId === 'string' ? params.threadId : undefined
    if (threadId) {
      const session = this.byThread.get(threadId)
      if (session) session.handleNotification(method, params)
    }
  }

  private demuxRequest(id: number | string, method: string, params: Params, channel?: RpcChannel): void {
    const threadId = typeof params.threadId === 'string' ? params.threadId : undefined
    const session = threadId ? this.byThread.get(threadId) : undefined
    if (session) session.handleServerRequest(id, method, params, channel)
    else this.respondSafe(id, { decision: 'decline' }, channel)
  }

  ensure(key: string, opts: CodexSpawnOpts, cb: CodexCallbacks): CodexSession {
    const existing = this.sessions.get(key)
    if (existing && !existing.exited) {
      existing.rebind(cb)
      return existing
    }
    if (existing) this.sessions.delete(key)
    const s = new CodexSession(key, opts, this, cb)
    this.sessions.set(key, s)
    return s
  }

  get(key: string): CodexSession | undefined {
    return this.sessions.get(key)
  }

  private async hardReset(mode: ConnectionMode): Promise<void> {
    const rpc = this.rpcByMode.get(mode)
    if (rpc) {
      try {
        rpc.kill()
      } catch {}
    }
    if (mode === 'desktop') {
      try {
        killCodexDesktopServer()
      } catch {}
    }
  }

  cleanupDisposedThread(snapshot: { threadId: string; turnId?: string; wasBusy: boolean; mode: ConnectionMode }): void {
    if (!this.peekRpc(snapshot.mode)) return
    void (async () => {
      let interruptOk = true
      if (snapshot.wasBusy) {
        try {
          let turnId = snapshot.turnId
          if (!turnId) {
            const res = (await this.rpcRequest('thread/turns/list', { threadId: snapshot.threadId, limit: 5 }, 3000, snapshot.mode)) as {
              data?: Array<{ id?: string; status?: string }>
            }
            const active = (res?.data ?? []).find((turn) => turn?.status === 'inProgress')
            turnId = typeof active?.id === 'string' && active.id ? active.id : undefined
          }
          if (turnId) {
            await this.rpcRequest('turn/interrupt', { threadId: snapshot.threadId, turnId }, 3000, snapshot.mode)
          }
        } catch (e) {
          if (e instanceof RpcError) {
            log(`[codex] 结束会话时回合已不在运行: ${e.message}`)
          } else {
            interruptOk = false
            warn('[codex] 结束会话时中断回合失败:', errorMessage(e))
          }
        }
      }
      if (!interruptOk) {
        await this.hardReset(snapshot.mode)
        return
      }
      try {
        await this.rpcRequest('thread/unsubscribe', { threadId: snapshot.threadId }, 3000, snapshot.mode)
      } catch {}
    })()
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
    this.plannedShutdown = true
    for (const s of [...this.sessions.values()]) s.dispose({ skipBackendCleanup: true })
    this.sessions.clear()
    try {
      for (const rpc of this.rpcByMode.values()) rpc.kill()
    } catch {}
    this.rpcByMode.clear()
  }

  private historyCtx() {
    return { cache: this.threadMetaCache, home: this.home }
  }

  private async paginate(method: string, baseParams: Params, limitPages = 3, client?: RpcChannel): Promise<Params[]> {
    const out: Params[] = []
    let cursor: string | null = null
    for (let page = 0; page < limitPages; page++) {
      const res = (client
        ? await client.request(method, { ...baseParams, cursor, limit: 100 })
        : await this.rpcRequest(method, { ...baseParams, cursor, limit: 100 })) as { data?: Params[]; nextCursor?: string | null }
      out.push(...(res.data ?? []))
      cursor = res.nextCursor ?? null
      if (!cursor) break
    }
    return out
  }

  async listModels(): Promise<CodexModelInfo[]> {
    const out = await this.paginate('model/list', {})
    return out
      .filter((m) => m.hidden !== true)
      .map((m) => ({
        id: String(m.model ?? m.id ?? ''),
        label: String(m.displayName ?? m.model ?? m.id ?? ''),
        description: String(m.description ?? ''),
        efforts: (Array.isArray(m.supportedReasoningEfforts) ? m.supportedReasoningEfforts : []).map((e) => ({
          value: String((e as { reasoningEffort?: unknown }).reasoningEffort ?? ''),
          description: String((e as { description?: unknown }).description ?? ''),
        })),
        defaultEffort: typeof m.defaultReasoningEffort === 'string' ? m.defaultReasoningEffort : undefined,
        isDefault: m.isDefault === true,
      }))
  }

  async listThreadsIfLive(archived = false): Promise<Params[] | undefined> {
    const rpc = this.peekRpc() ?? this.peekRpc('desktop') ?? this.peekRpc('agent')
    if (!rpc) return undefined
    return this.paginate(
      'thread/list',
      { sortKey: 'updated_at', archived, sourceKinds: ['cli', 'vscode', 'exec', 'appServer'], modelProviders: [] },
      3,
      rpc,
    )
  }

  async readHistory(threadId: string): Promise<HistoryMessage[]> {
    return readHistoryForThread((m, p, t) => this.rpcRequest(m, p, t), threadId, this.historyCtx())
  }

  async threadCwd(threadId: string): Promise<string | undefined> {
    return (await threadMeta((m, p, t) => this.rpcRequest(m, p, t), threadId, this.historyCtx())).cwd
  }

  listThreadsFromDisk(archived = false) {
    return listThreadsFromDisk(this.home, { archived })
  }
}

export const codexRuntime = new CodexRuntime()
