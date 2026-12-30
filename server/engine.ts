// Embedded Agent-Desktop engine: local HTTP routes + WebSocket hub + Claude/Codex orchestration.

import { appendFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import type { ServerWebSocket } from 'bun'
import {
  CAPABILITIES,
  type ApprovalDecision,
  type BackendName,
  type CliMessage,
  type ConnectionMode,
  type HistoryMessage,
  type PendingApproval,
  type SessionRow,
  type SessionState,
} from './types'
import {
  DATA_DIR,
  CLAUDE_DIR,
  ensureDir,
  errorMessage,
  log,
  sanitizePath,
  transcriptPathOf,
  warn,
  type FileAttachment,
  type ImageAttachment,
  isAllowedImageType,
  MAX_IMAGE_BASE64,
  MAX_IMAGES_PER_MESSAGE,
  MAX_FILES_PER_MESSAGE,
  MAX_DOCUMENT_TOTAL_BYTES,
} from './util'
import { buildAttachmentContext, saveDocumentAttachment, type SavedDocument } from './extract'
import { resolveUpload } from './uploads'
import {
  hydratedContextOf,
  listClaudeSessions,
  liveSessionCwd,
  liveSessionInfo,
  readClaudeHistory,
  sessionMetaOf,
  sessionModelOf,
} from './claude-transcript'
import { TranscriptTailer } from './claude-tailer'
import { claudeProcesses, type ClaudeSession, type ClaudeSpawnOpts } from './claude-session'
import { codexRuntime, type CodexSession } from './codex'
import { readHistoryForThread } from './codex-history'
import { listThreadsFromDisk } from './codex-discovery'
import { FsBrowseError, listDirectories, pickDirectory, readGitInfo } from './fsbrowse'
import { getSessionMode, normalizeMode } from './session-modes'

export interface WSData {
  key: string
  keepalive?: ReturnType<typeof setInterval>
}

export interface Hub {
  key: string
  clients: Set<ServerWebSocket<WSData>>
  pendingApprovals: Map<string, PendingApproval>
  cliSeq: number
  cliRing: Array<{ seq: number; payload: any }>
  spawnOpts: Record<string, any>
  pendingEnv?: Record<string, string>
  sessionId?: string
  tailer?: TranscriptTailer
  tailStatusAt?: number
  transition?: 'rekey'
  cleanupTimer?: ReturnType<typeof setTimeout>
  forceInterruptTimer?: ReturnType<typeof setTimeout>
}

const hubs = new Map<string, Hub>()
const tombstones = new Map<string, string>()

export function isCodexKey(key: string): boolean {
  return key.startsWith('x|') || key.startsWith('xn|')
}

function backendOf(key: string): BackendName {
  return isCodexKey(key) ? 'codex' : 'claude'
}

export function splitClaudeKey(key: string): { slug: string; sessionId: string } | null {
  const parts = key.split('|')
  if (parts[0] !== 's' || parts.length !== 3) return null
  const [, slug, sessionId] = parts
  if (!/^[a-zA-Z0-9-]+$/.test(slug) || !/^[a-zA-Z0-9-]+$/.test(sessionId)) return null
  return { slug, sessionId }
}

function splitCodexThreadId(key: string): string | undefined {
  const parts = key.split('|')
  return parts[0] === 'x' && parts.length === 2 ? parts[1] : undefined
}

function parseClaudeKey(key: string): { cwd: string; resumeSessionId?: string; forkFromSessionId?: string; slug?: string } | null {
  try {
    const parts = key.split('|')
    if (parts[0] === 's' && parts.length === 3) {
      const ek = splitClaudeKey(key)
      if (!ek) return null
      const cwd = sessionMetaOf(ek.slug, ek.sessionId)?.cwd ?? liveSessionCwd(ek.sessionId)
      if (!cwd) return null
      return { cwd, resumeSessionId: ek.sessionId, slug: ek.slug }
    }
    if (parts[0] === 'n' && parts.length === 2) return { cwd: decodeURIComponent(parts[1]) }
    if (parts[0] === 'b' && parts.length === 3) {
      return { cwd: decodeURIComponent(parts[1]), forkFromSessionId: parts[2] }
    }
    return null
  } catch {
    return null
  }
}

function parseCodexKey(key: string): { cwd?: string; resumeThreadId?: string } | null {
  try {
    const parts = key.split('|')
    if (parts[0] === 'x' && parts.length === 2) return { resumeThreadId: parts[1] }
    if (parts[0] === 'xn' && parts.length === 2) return { cwd: decodeURIComponent(parts[1]) }
    return null
  } catch {
    return null
  }
}

export function keyForClaudeExisting(sessionId: string, cwd: string): string {
  return `s|${sanitizePath(cwd)}|${sessionId}`
}

export function keyForCodexExisting(threadId: string): string {
  return `x|${threadId}`
}

// ---------------------------------------------------------------------------
// Connection mode (agent = 现有实现, desktop = 参考官方桌面版协议)
// ---------------------------------------------------------------------------

function sessionIdOfKey(key: string): string | undefined {
  return backendOf(key) === 'codex' ? splitCodexThreadId(key) : splitClaudeKey(key)?.sessionId
}

function modeOfKey(key: string, hub?: Hub): ConnectionMode {
  const opt = hub?.spawnOpts?.mode
  if (opt === 'desktop' || opt === 'agent') return opt
  const id = hub?.sessionId ?? sessionIdOfKey(key)
  return getSessionMode(backendOf(key), id)
}

function persistHubMode(hub: Hub): void {
  if (hub.spawnOpts?.mode === undefined) hub.spawnOpts = { ...hub.spawnOpts, mode: modeOfKey(hub.key, hub) }
}

function applyHubMode(hub: Hub, value: unknown): void {
  // 界面不再提供模式选择；只有显式设置 AGENT_DESKTOP_LEGACY_AGENT=1 才启用旧实现
  if (process.env.AGENT_DESKTOP_LEGACY_AGENT !== '1') return
  if (value !== 'desktop' && value !== 'agent') return
  hub.spawnOpts = { ...hub.spawnOpts, mode: value }
}

// ---------------------------------------------------------------------------
// Hub registry + broadcast
// ---------------------------------------------------------------------------

function createHub(key: string): Hub {
  return {
    key,
    clients: new Set(),
    pendingApprovals: new Map(),
    cliSeq: 0,
    cliRing: [],
    spawnOpts: {},
  }
}

export function getHub(key: string): Hub {
  let hub = hubs.get(key)
  if (!hub) {
    hub = createHub(key)
    hubs.set(key, hub)
  }
  return hub
}

function scheduleHubCleanup(hub: Hub): void {
  if (hub.cleanupTimer) clearTimeout(hub.cleanupTimer)
  hub.cleanupTimer = setTimeout(() => {
    hub.cleanupTimer = undefined
    if (hub.clients.size > 0) return
    const s = backendOf(hub.key) === 'claude' ? claudeProcesses.get(hub.key) : codexRuntime.get(hub.key)
    if (s && !s.exited && s.busy) {
      scheduleHubCleanup(hub)
      return
    }
    if (backendOf(hub.key) === 'claude') claudeProcesses.dispose(hub.key)
    else codexRuntime.dispose(hub.key)
    if (hub.clients.size === 0) hubs.delete(hub.key)
  }, 5 * 60 * 1000)
  hub.cleanupTimer.unref?.()
}

function shouldRingCli(payload: { msg?: CliMessage }): boolean {
  const msg = payload.msg
  if (msg?.type === 'stream_event') return false
  if (msg?.partial === true) return false
  return true
}

function pushCliRing(hub: Hub, payload: { msg?: CliMessage; [k: string]: unknown }): void {
  if (!shouldRingCli(payload)) return
  hub.cliSeq += 1
  const seq = hub.cliSeq
  ;(payload as { seq?: number }).seq = seq
  hub.cliRing.push({ seq, payload })
  if (hub.cliRing.length > 500) hub.cliRing.splice(0, hub.cliRing.length - 500)
}

function replayCliSince(hub: Hub, fromSeq: number, send: (payload: unknown) => void): boolean {
  const ring = hub.cliRing
  const epochMismatch = fromSeq > hub.cliSeq
  if (epochMismatch) {
    // 客户端持有的是旧 hub 实例的序号：重置基线而不是误报“断线较久”
    send({ kind: 'replay_reset', seq: hub.cliSeq })
    for (const e of ring) send({ ...e.payload, replay: true })
    return false
  }
  if (ring.length === 0) return false
  const gap = ring[0]!.seq > fromSeq + 1
  for (const e of ring) if (e.seq > fromSeq) send({ ...e.payload, replay: true })
  return gap
}

export function sendTo(ws: ServerWebSocket<WSData>, payload: unknown): void {
  try {
    ws.send(JSON.stringify(payload))
  } catch {}
}

export function broadcast(hub: Hub, payload: any): void {
  if (payload.kind === 'cli') pushCliRing(hub, payload)
  const text = JSON.stringify(payload)
  for (const ws of hub.clients) {
    try {
      ws.send(text)
    } catch {}
  }
}

export function broadcastError(hub: Hub, message: string): void {
  broadcast(hub, { kind: 'error', message })
}

function replayApprovals(hub: Hub, send: (payload: unknown) => void): void {
  for (const a of hub.pendingApprovals.values()) send({ kind: 'approval_request', ...a })
}

// ---------------------------------------------------------------------------
// Status
// ---------------------------------------------------------------------------

function baseStatusOf(
  s: ClaudeSession | CodexSession | undefined,
  hub: Hub | undefined,
  waiting: boolean,
): SessionState {
  const busy = (s?.busy ?? false) || waiting
  return {
    spawned: !!s && !s.exited,
    busy,
    waiting,
    sessionState: s?.sessionState ?? 'idle',
    busySince: busy ? (s?.busySince ?? null) : null,
    lastActivityAt: s?.lastActivityAt ?? null,
    interrupting: Boolean(s?.interrupting && busy),
    sessionId: s?.sessionId,
    clients: s?.connectedClients ?? hub?.clients.size ?? 0,
    usage: s?.tokenUsage,
    context: s?.contextUsage,
    permissionMode: hub?.spawnOpts?.permissionMode,
    effort: hub?.spawnOpts?.effort,
    pendingApprovalIds: [...(hub?.pendingApprovals.keys() ?? [])],
  }
}

export function statusOf(key: string, liveHint?: { status: string; pid: number } | null, hydrateContext = false): SessionState {
  const hub = hubs.get(key)
  const pending = hub?.pendingApprovals.size ?? 0
  if (backendOf(key) === 'codex') {
    const s = codexRuntime.get(key)
    const waiting = (s?.waiting ?? false) || pending > 0
    return {
      ...baseStatusOf(s, hub, waiting),
      model: hub?.spawnOpts?.model,
      tailing: false,
      goal: null,
      capabilities: CAPABILITIES.codex,
      mode: modeOfKey(key, hub),
    }
  }
  const s = claudeProcesses.get(key)
  let live: { status: string; pid: number } | undefined
  if (!s || s.exited) {
    const ek = splitClaudeKey(key)
    if (ek) live = liveHint === undefined ? liveSessionInfo(ek.sessionId) : (liveHint ?? undefined)
  }
  const waiting = (s?.waiting ?? false) || pending > 0 || live?.status === 'waiting'
  const st = baseStatusOf(s, hub, waiting)
  if (live?.status === 'busy') st.busy = true
  if (hydrateContext && st.context == null) {
    const ek = splitClaudeKey(key)
    if (ek) st.context = hydratedContextOf(ek.slug, ek.sessionId)
  }
  const ek = splitClaudeKey(key)
  return {
    ...st,
    activeTaskCount: s?.activeTaskCount ?? 0,
    activeTasks: s?.backgroundTasks ?? [],
    slashCommands: s && s.slashCommands.length ? s.slashCommands : undefined,
    model: hub?.spawnOpts?.model ?? s?.initModel ?? (ek ? sessionModelOf(ek.sessionId) : undefined),
    tailing: !!hub?.tailer,
    liveStatus: live?.status,
    goal: null,
    capabilities: CAPABILITIES.claude,
    mode: modeOfKey(key, hub),
  }
}

export function pushStatus(hub: Hub, extra?: Partial<SessionState>): void {
  broadcast(hub, { kind: 'status', state: { ...statusOf(hub.key, undefined, true), ...extra } })
}

const statusThrottle = new WeakMap<Hub, { timer: ReturnType<typeof setTimeout> | null; dirty: boolean }>()

function throttledPushStatus(hub: Hub): void {
  let st = statusThrottle.get(hub)
  if (!st) {
    st = { timer: null, dirty: false }
    statusThrottle.set(hub, st)
  }
  if (st.timer) {
    st.dirty = true
    return
  }
  pushStatus(hub)
  st.timer = setTimeout(() => {
    st.timer = null
    if (st.dirty && hubs.get(hub.key) === hub) {
      st.dirty = false
      pushStatus(hub)
    }
  }, 300)
  st.timer.unref?.()
}

// ---------------------------------------------------------------------------
// Approvals
// ---------------------------------------------------------------------------

function summarizeInput(toolName: string, input: unknown): string {
  const obj = (input ?? {}) as Record<string, unknown>
  if (toolName === 'Bash') return String(obj.command ?? '').slice(0, 400)
  if (toolName === 'Glob' || toolName === 'Grep') return String(obj.pattern ?? '')
  if (toolName === 'WebSearch') return String(obj.query ?? '')
  if (toolName === 'WebFetch') return String(obj.url ?? '')
  if (obj.file_path) return String(obj.file_path)
  if (obj.path) return String(obj.path)
  if (obj.grantRoot) return String(obj.grantRoot)
  const json = JSON.stringify(input ?? {})
  return json.length > 300 ? `${json.slice(0, 300)}…` : json
}

function normalizePath(p: string): string {
  let s = p.replace(/\\/g, '/')
  if (process.platform === 'win32') {
    const msys = /^\/([a-zA-Z])(?=\/|$)/.exec(s)
    if (msys) s = `${msys[1]}:${s.slice(2)}`
    s = s.toLowerCase()
  }
  return s.replace(/\/+$/, '')
}

function outsideCwdPath(input: unknown, cwd: string | undefined): string | undefined {
  if (!cwd || !input || typeof input !== 'object') return undefined
  const root = normalizePath(cwd)
  const paths: string[] = []
  const obj = input as Record<string, unknown>
  for (const key of ['file_path', 'path', 'notebook_path', 'grantRoot']) {
    const v = obj[key]
    if (typeof v === 'string' && /^([A-Za-z]:[\\/]|\\\\|\/)/.test(v)) paths.push(v)
  }
  if (Array.isArray(obj.paths)) {
    for (const p of obj.paths) if (typeof p === 'string' && /^([A-Za-z]:[\\/]|\\\\|\/)/.test(p)) paths.push(p)
  }
  for (const p of paths) {
    const norm = normalizePath(p)
    if (norm !== root && !norm.startsWith(`${root}/`)) return p
  }
  return undefined
}

function sessionHandle(hub: Hub): ClaudeSession | CodexSession | undefined {
  return backendOf(hub.key) === 'claude' ? claudeProcesses.get(hub.key) : codexRuntime.get(hub.key)
}

function clearPendingApprovals(hub: Hub): void {
  if (hub.pendingApprovals.size === 0) return
  for (const requestId of hub.pendingApprovals.keys()) {
    broadcast(hub, { kind: 'approval_resolved', requestId })
  }
  hub.pendingApprovals.clear()
}

function endManagedSession(key: string, reason?: string): boolean {
  const hub = hubs.get(key)
  const backend = backendOf(key)
  if (hub?.forceInterruptTimer) {
    clearTimeout(hub.forceInterruptTimer)
    hub.forceInterruptTimer = undefined
  }
  if (hub) clearPendingApprovals(hub)
  const s = backend === 'claude' ? claudeProcesses.get(key) : codexRuntime.get(key)
  const hadProcess = Boolean(s && !s.exited)
  if (!hadProcess) {
    if (hub) pushStatus(hub)
    return false
  }
  if (backend === 'claude') claudeProcesses.dispose(key)
  else codexRuntime.dispose(key)
  if (hub) {
    stopTailer(hub)
    broadcast(hub, reason ? { kind: 'session_ended', reason } : { kind: 'session_ended' })
    pushStatus(hub)
  }
  return true
}

const IDLE_DISPOSE_DEFAULT_MS = 30 * 60_000

function idleDisposeThresholdMs(): number {
  const raw = Number(process.env.AGENT_DESKTOP_IDLE_DISPOSE_MS)
  return Number.isFinite(raw) && raw > 0 ? raw : IDLE_DISPOSE_DEFAULT_MS
}

function shouldRecycleIdleSession(
  hub: Hub,
  session: { exited?: boolean; busy?: boolean; interrupting?: boolean; lastActivityAt?: number },
  now: number,
  thresholdMs: number,
): boolean {
  if (session.exited || session.busy || session.interrupting) return false
  if (hub.pendingApprovals.size > 0) return false
  const last = session.lastActivityAt
  return typeof last === 'number' && now - last >= thresholdMs
}

export function sweepIdleSessions(now = Date.now()): number {
  const threshold = idleDisposeThresholdMs()
  let ended = 0
  for (const hub of [...hubs.values()]) {
    const backend = backendOf(hub.key)
    const session = backend === 'claude' ? claudeProcesses.get(hub.key) : codexRuntime.get(hub.key)
    if (!session || !shouldRecycleIdleSession(hub, session, now, threshold)) continue
    if (!endManagedSession(hub.key, 'idle_timeout')) continue
    ended += 1
    if (hub.clients.size === 0) {
      if (hub.cleanupTimer) {
        clearTimeout(hub.cleanupTimer)
        hub.cleanupTimer = undefined
      }
      hubs.delete(hub.key)
    }
  }
  return ended
}

const idleSweepTimer = setInterval(
  () => {
    try {
      sweepIdleSessions()
    } catch (e) {
      warn('[engine] 空闲会话回收失败:', errorMessage(e))
    }
  },
  Math.max(1000, Math.min(60_000, Math.floor(idleDisposeThresholdMs() / 2))),
)
idleSweepTimer.unref?.()

const FORCE_INTERRUPT_MS = 10_000

function scheduleForceInterrupt(hub: Hub, session: ClaudeSession | CodexSession): void {
  if (hub.forceInterruptTimer) clearTimeout(hub.forceInterruptTimer)
  const backend = backendOf(hub.key)
  hub.forceInterruptTimer = setTimeout(() => {
    hub.forceInterruptTimer = undefined
    const current = backend === 'claude' ? claudeProcesses.get(hub.key) : codexRuntime.get(hub.key)
    if (current !== session || session.exited || !session.busy || !session.interrupting) return
    clearPendingApprovals(hub)
    const label = backend === 'codex' ? 'Codex' : 'Claude'
    broadcast(hub, { kind: 'cli', msg: { type: 'system', subtype: 'status', text: `⚠ ${label} 会话未响应中断请求，已强制停止` } })
    broadcast(hub, {
      kind: 'cli',
      msg: {
        type: 'result',
        subtype: 'error_during_execution',
        is_error: true,
        result: '会话未响应中断请求，已强制停止',
        session_id: session.sessionId,
      },
    })
    if (backend === 'claude') claudeProcesses.dispose(hub.key)
    else codexRuntime.dispose(hub.key)
    pushStatus(hub)
  }, FORCE_INTERRUPT_MS)
  hub.forceInterruptTimer.unref?.()
}

function deliverApproval(hub: Hub, requestId: string, decision: ApprovalDecision): void {
  const s = sessionHandle(hub)
  if (s && !s.exited) {
    try {
      const wire: ApprovalDecision =
        decision.behavior === 'allow'
          ? { behavior: 'allow', updatedInput: decision.updatedInput }
          : { behavior: 'deny', ...(decision.message ? { message: decision.message } : {}) }
      s.sendApproval(requestId, wire)
    } catch (e) {
      broadcastError(hub, `审批回复失败: ${errorMessage(e)}`)
    }
  } else {
    broadcastError(hub, '会话未在运行，审批未能送达（该请求会在上游自行超时）')
  }
}

function resolveApproval(hub: Hub, requestId: string, decision: ApprovalDecision): boolean {
  const pending = hub.pendingApprovals.get(requestId)
  if (pending && decision.behavior === 'allow' && (decision as { rememberTool?: boolean }).rememberTool === true) {
    try {
      sessionHandle(hub)?.rememberAllowTool(pending.toolName)
    } catch {}
  }
  const had = hub.pendingApprovals.delete(requestId)
  if (had) deliverApproval(hub, requestId, decision)
  broadcast(hub, { kind: 'approval_resolved', requestId })
  pushStatus(hub)
  return had
}

// ---------------------------------------------------------------------------
// Session callbacks
// ---------------------------------------------------------------------------

function rekeyHub(hub: Hub, oldKey: string, newKey: string, newSessionId: string): void {
  hubs.delete(oldKey)
  hub.key = newKey
  hubs.set(newKey, hub)
  tombstones.set(oldKey, newKey)
  if (backendOf(newKey) === 'claude') {
    claudeProcesses.rekey(oldKey, newKey)
  } else {
    codexRuntime.rekey(oldKey, newKey)
    if (hub.spawnOpts) hub.spawnOpts.resumeThreadId = newSessionId
  }
  persistHubMode(hub)
  for (const ws of hub.clients) ws.data.key = newKey
}

function sessionCallbacks(hub: Hub) {
  return {
    onMessage: (msg: CliMessage) => {
      if (msg.type === 'conversation_reset' && backendOf(hub.key) === 'claude') {
        hub.transition = 'rekey'
        return
      }
      if (hub.transition === 'rekey' && msg.type === 'system' && msg.subtype === 'init') {
        hub.transition = undefined
        const newSid = String(msg.session_id ?? '')
        const cwd = hub.spawnOpts.cwd ?? parseClaudeKey(hub.key)?.cwd
        if (newSid && cwd) {
          const oldKey = hub.key
          const newKey = keyForClaudeExisting(newSid, cwd)
          hub.goal = undefined
          hub.pendingApprovals.clear()
          hub.sessionId = newSid
          rekeyHub(hub, oldKey, newKey, newSid)
          broadcast(hub, { kind: 'moved', targetKey: newKey, targetSessionId: newSid, reason: 'clear' })
          pushStatus(hub)
        }
      }
      if (msg.type === 'system' && msg.subtype === 'init') {
        const sid = String(msg.session_id ?? '') || undefined
        if (sid && backendOf(hub.key) === 'claude') {
          const parts = hub.key.split('|')
          if (parts[0] !== 's') {
            const cwd = hub.spawnOpts.cwd ?? parseClaudeKey(hub.key)?.cwd
            if (cwd) {
              const newKey = keyForClaudeExisting(sid, cwd)
              if (newKey !== hub.key) {
                const oldKey = hub.key
                rekeyHub(hub, oldKey, newKey, sid)
                broadcast(hub, { kind: 'moved', targetKey: newKey, targetSessionId: sid, reason: 'spawned' })
                pushStatus(hub)
              }
            }
          }
        } else if (sid && backendOf(hub.key) === 'codex') {
          if (!hub.key.startsWith('x|')) {
            const newKey = keyForCodexExisting(sid)
            const oldKey = hub.key
            rekeyHub(hub, oldKey, newKey, sid)
            broadcast(hub, { kind: 'moved', targetKey: newKey, targetSessionId: sid, reason: 'spawned' })
            pushStatus(hub)
          }
        }
        hub.sessionId = sid
        persistHubMode(hub)
      }
      broadcast(hub, { kind: 'cli', msg })
      if (msg.type === 'result') {
        if (hub.forceInterruptTimer) {
          clearTimeout(hub.forceInterruptTimer)
          hub.forceInterruptTimer = undefined
        }
        if (hub.goal) {
          hub.goal = undefined
          pushStatus(hub)
        }
      }
    },
    onApprovalRequest: (req: { requestId: string; toolName: string; input: unknown }) => {
      const s = sessionHandle(hub)
      if (s?.allowsTool(req.toolName)) {
        broadcast(hub, {
          kind: 'approval_auto',
          requestId: req.requestId,
          toolName: req.toolName,
          input: req.input,
          detail: summarizeInput(req.toolName, req.input),
          action: 'allow',
          rule: '本会话允许',
        })
        deliverApproval(hub, req.requestId, { behavior: 'allow', updatedInput: req.input })
        return
      }
      const outsidePath = outsideCwdPath(req.input, hub.spawnOpts.cwd ?? parseClaudeKey(hub.key)?.cwd ?? parseCodexKey(hub.key)?.cwd)
      hub.pendingApprovals.set(req.requestId, { ...req, ...(outsidePath ? { outsidePath } : {}) })
      broadcast(hub, {
        kind: 'approval_request',
        requestId: req.requestId,
        toolName: req.toolName,
        input: req.input,
        ...(outsidePath ? { outsidePath } : {}),
      })
      pushStatus(hub)
    },
    onStatusChange: () => throttledPushStatus(hub),
    onTurnTearingDown: () => {
      clearPendingApprovals(hub)
      pushStatus(hub)
    },
    onApprovalResolved: (requestId: string) => {
      if (!hub.pendingApprovals.delete(requestId)) return
      broadcast(hub, { kind: 'approval_resolved', requestId })
      pushStatus(hub)
    },
    onExit: (code: number) => {
      clearPendingApprovals(hub)
      sessionHandle(hub)?.discardAllowTools()
      pushStatus(hub, { exited: true, exitCode: code, spawned: false, busy: false, waiting: false })
      if (hub.clients.size === 0) hubs.delete(hub.key)
    },
  }
}

function callbacksFor(hub: Hub) {
  return sessionCallbacks(hub) as any
}

// ---------------------------------------------------------------------------
// Ensure / spawn
// ---------------------------------------------------------------------------

function ensureClaude(hub: Hub, opts?: Record<string, unknown>): ClaudeSession | undefined {
  const parsed = parseClaudeKey(hub.key)
  if (!parsed) {
    broadcastError(hub, '无法解析会话（项目目录不存在？）')
    return undefined
  }
  const spawnOpts: ClaudeSpawnOpts = {
    cwd: parsed.cwd,
    resumeSessionId: parsed.resumeSessionId,
    forkFromSessionId: parsed.forkFromSessionId,
    mode: modeOfKey(hub.key, hub),
    ...hub.spawnOpts,
    ...opts,
  } as ClaudeSpawnOpts
  if (spawnOpts.forkFromSessionId && hub.sessionId) {
    delete spawnOpts.forkFromSessionId
    spawnOpts.resumeSessionId = hub.sessionId
  }
  if (hub.sessionId) spawnOpts.resumeSessionId = hub.sessionId
  hub.spawnOpts = spawnOpts as Record<string, any>
  persistHubMode(hub)
  try {
    const s = claudeProcesses.ensure(hub.key, spawnOpts, callbacksFor(hub))
    stopTailer(hub)
    s.syncClients(hub.clients.size)
    if (hub.pendingEnv && Object.keys(hub.pendingEnv).length > 0) {
      s.write({ type: 'update_environment_variables', variables: hub.pendingEnv })
      hub.pendingEnv = undefined
    }
    pushStatus(hub)
    return s
  } catch (e) {
    warn(`[session ${hub.key}] spawn 失败:`, e)
    broadcastError(hub, errorMessage(e))
    pushStatus(hub)
    return undefined
  }
}

function ensureClaudeForSend(hub: Hub): ClaudeSession | undefined {
  let s = claudeProcesses.get(hub.key)
  if (!s || s.exited) {
    ensureClaude(hub)
    s = claudeProcesses.get(hub.key)
  }
  return s && !s.exited ? s : undefined
}

async function ensureCodex(hub: Hub, opts?: Record<string, unknown>): Promise<CodexSession | undefined> {
  const parsed = parseCodexKey(hub.key)
  if (!parsed) {
    broadcastError(hub, '无法解析 codex 会话 key')
    return undefined
  }
  const spawnOpts = {
    cwd: parsed.cwd,
    resumeThreadId: parsed.resumeThreadId,
    mode: modeOfKey(hub.key, hub),
    ...hub.spawnOpts,
    ...opts,
  }
  hub.spawnOpts = spawnOpts
  persistHubMode(hub)
  const s = codexRuntime.ensure(hub.key, spawnOpts, callbacksFor(hub))
  s.syncClients(hub.clients.size)
  try {
    await s.start()
  } catch (e) {
    s.dispose()
    broadcastError(hub, errorMessage(e))
    pushStatus(hub)
    return undefined
  }
  pushStatus(hub)
  return s
}

async function ensureCodexForSend(hub: Hub): Promise<CodexSession | undefined> {
  let s = codexRuntime.get(hub.key)
  if (!s || s.exited || !s.sessionId) s = await ensureCodex(hub)
  return s && !s.exited ? s : undefined
}

// ---------------------------------------------------------------------------
// Tailer
// ---------------------------------------------------------------------------

function stopTailer(hub: Hub): void {
  hub.tailer?.stop()
  hub.tailer = undefined
}

function startTailer(hub: Hub, from?: number): void {
  if (hub.tailer) return
  const ek = splitClaudeKey(hub.key)
  if (!ek) return
  if (claudeProcesses.get(hub.key)) return
  const path = transcriptPathOf(ek.slug, ek.sessionId)
  hub.tailer = new TranscriptTailer(path, from, {
    onMessage: (msg) => {
      broadcast(hub, { kind: 'tail', msg })
      throttledTailStatus(hub)
    },
    onReset: () => {
      stopTailer(hub)
      broadcast(hub, { kind: 'tail_reset' })
      pushStatus(hub)
    },
    onTick: () => throttledTailStatus(hub),
  })
  hub.tailer.start()
  pushStatus(hub)
}

function throttledTailStatus(hub: Hub): void {
  const now = Date.now()
  if (now - (hub.tailStatusAt ?? 0) < 2000) return
  hub.tailStatusAt = now
  pushStatus(hub)
}

// ---------------------------------------------------------------------------
// WebSocket lifecycle + client messages
// ---------------------------------------------------------------------------

function resolveTombstone(key: string): string {
  let cur = key
  const seen = new Set<string>()
  while (tombstones.has(cur) && !seen.has(cur)) {
    seen.add(cur)
    cur = tombstones.get(cur)!
  }
  return cur
}

export function wsOpen(ws: ServerWebSocket<WSData>): void {
  ws.data.keepalive = setInterval(() => {
    try {
      ws.ping()
    } catch {}
  }, 30_000)
  ws.data.keepalive.unref?.()
  const initialKey = ws.data.key
  let resolved = resolveTombstone(initialKey)
  if (resolved !== initialKey) {
    const live = hubs.has(resolved)
      || (backendOf(resolved) === 'codex'
        ? Boolean(codexRuntime.get(resolved) && !codexRuntime.get(resolved)!.exited)
        : Boolean(claudeProcesses.get(resolved) && !claudeProcesses.get(resolved)!.exited))
    if (!live) {
      tombstones.delete(initialKey)
      resolved = initialKey
    }
  }
  if (resolved !== ws.data.key) {
    ws.data.key = resolved
    sendTo(ws, { kind: 'moved', targetKey: resolved, reason: 'tombstone' })
  }
  const hub = getHub(ws.data.key)
  if (hub.cleanupTimer) {
    clearTimeout(hub.cleanupTimer)
    hub.cleanupTimer = undefined
  }
  hub.clients.add(ws)
  sessionHandle(hub)?.attachClient()
  sendTo(ws, { kind: 'status', state: statusOf(ws.data.key, undefined, true) })
  replayApprovals(hub, (p) => sendTo(ws, p))
}

export function wsClose(ws: ServerWebSocket<WSData>): void {
  if (ws.data.keepalive) clearInterval(ws.data.keepalive)
  let hub = hubs.get(ws.data.key)
  if (!hub) {
    for (const h of hubs.values()) {
      if (h.clients.has(ws)) {
        hub = h
        break
      }
    }
  }
  if (!hub) return
  hub.clients.delete(ws)
  sessionHandle(hub)?.detachClient()
  if (hub.clients.size === 0) {
    stopTailer(hub)
    const backend = backendOf(hub.key)
    const live = backend === 'claude' ? claudeProcesses.get(hub.key) : codexRuntime.get(hub.key)
    if (!live || live.exited) hubs.delete(hub.key)
    else scheduleHubCleanup(hub)
  }
}

export function wsMessage(ws: ServerWebSocket<WSData>, raw: string | Buffer): void {
  const hub = getHub(ws.data.key)
  try {
    handleClientMessage(hub, typeof raw === 'string' ? raw : raw.toString(), ws)
  } catch (e) {
    warn(`[ws ${hub.key}] 处理消息异常:`, e)
    sendTo(ws, { kind: 'error', message: errorMessage(e) })
  }
}

function applyClientSelectionControls(hub: Hub, data: Record<string, any>): void {
  const live = sessionHandle(hub)
  const active = live && !live.exited ? live : undefined
  if (typeof data.permissionMode === 'string' && data.permissionMode && hub.spawnOpts.permissionMode !== data.permissionMode) {
    hub.spawnOpts = { ...hub.spawnOpts, permissionMode: data.permissionMode }
    if (active) {
      try {
        active.sendControl('set_permission_mode', { mode: data.permissionMode })
      } catch {}
    }
  }
  if (typeof data.model === 'string' && data.model && hub.spawnOpts.model !== data.model) {
    hub.spawnOpts = { ...hub.spawnOpts, model: data.model }
    if (active) {
      try {
        active.sendControl('set_model', { model: data.model })
      } catch {}
    }
  }
  if (typeof data.effort === 'string' && data.effort && hub.spawnOpts.effort !== data.effort) {
    hub.spawnOpts = { ...hub.spawnOpts, effort: data.effort }
    if (active) {
      try {
        active.write({ type: 'update_environment_variables', variables: { CLAUDE_CODE_EFFORT_LEVEL: data.effort } })
      } catch {}
    }
  }
}

function handleClientMessage(hub: Hub, raw: string, ws?: ServerWebSocket<WSData>): void {
  let data: Record<string, any>
  try {
    data = JSON.parse(raw)
  } catch {
    return
  }
  switch (data.kind) {
    case 'attach': {
      if (data.mode) applyHubMode(hub, data.mode)
      if (data.opts?.mode) applyHubMode(hub, data.opts.mode)
      applyClientSelectionControls(hub, data)
      if (backendOf(hub.key) === 'codex') {
        if (data.warm === true || data.opts || hub.key.startsWith('x|')) void ensureCodex(hub, data.opts)
        else pushStatus(hub)
      } else if (data.warm === true || data.opts) {
        ensureClaude(hub, data.opts)
      } else {
        pushStatus(hub)
      }
      if (ws) replayApprovals(hub, (p) => sendTo(ws, p))
      else replayApprovals(hub, (p) => broadcast(hub, p))
      const fromSeq = typeof data.fromSeq === 'number' ? data.fromSeq : undefined
      if (fromSeq !== undefined && ws) {
        const unicast = (p: unknown) => sendTo(ws, p)
        const gap = replayCliSince(hub, fromSeq, unicast)
        if (gap) unicast({ kind: 'replay_gap', fromSeq })
      }
      break
    }
    case 'tail_subscribe': {
      if (backendOf(hub.key) === 'claude') startTailer(hub, typeof data.from === 'number' ? data.from : undefined)
      break
    }
    case 'user': {
      applyClientSelectionControls(hub, data)
      const sendMode = data.sendMode === 'steer' || data.sendMode === 'queue' ? data.sendMode : undefined
      const rawAttachments = Array.isArray(data.attachments) ? data.attachments : []
      const images: ImageAttachment[] = []
      const documents: FileAttachment[] = []
      for (const a of rawAttachments as any[]) {
        const item = {
          name: String(a?.name ?? 'file'),
          mediaType: String(a?.mediaType ?? ''),
          dataBase64: String(a?.dataBase64 ?? ''),
        }
        if (a?.kind === 'file') documents.push(item)
        else images.push({ ...item, mediaType: item.mediaType || 'image/png' })
      }
      if (images.length > MAX_IMAGES_PER_MESSAGE) {
        broadcastError(hub, `最多添加 ${MAX_IMAGES_PER_MESSAGE} 张图片`)
        return
      }
      if (documents.length > MAX_FILES_PER_MESSAGE) {
        broadcastError(hub, `最多添加 ${MAX_FILES_PER_MESSAGE} 个文件`)
        return
      }
      for (const att of images) {
        if (!isAllowedImageType(att.mediaType)) {
          broadcastError(hub, `不支持的图片类型 ${att.mediaType}（支持 jpeg/png/gif/webp）`)
          return
        }
        if (att.dataBase64.length > MAX_IMAGE_BASE64) {
          broadcastError(hub, `图片超过 5MB 限制（${att.name}）`)
          return
        }
      }
      const text = String(data.text ?? '')
      void (async () => {
        try {
          let s: ClaudeSession | CodexSession | undefined
          if (backendOf(hub.key) === 'codex') s = await ensureCodexForSend(hub)
          else s = ensureClaudeForSend(hub)
          if (!s) return
          if (backendOf(hub.key) === 'claude' && !(s as ClaudeSession).opts.cwd) return
          let promptText = text
          if (documents.length) {
            const saved: SavedDocument[] = documents.map((doc) => saveDocumentAttachment(doc))
            const totalBytes = saved.reduce((sum, doc) => sum + doc.size, 0)
            if (totalBytes > MAX_DOCUMENT_TOTAL_BYTES) {
              throw new Error(`文档总大小超过 40MB 限制（当前 ${(totalBytes / 1024 / 1024).toFixed(1)}MB）`)
            }
            promptText = `${buildAttachmentContext(saved)}${text.trim() ? `\n\n${text}` : ''}`
          }
          s.sendUserText(promptText, sendMode, images)
          if (text.trim() && /^\/goal\s+/i.test(text)) {
            const arg = text.replace(/^\/goal\s+/i, '').trim()
            hub.goal = arg && !/^(clear|stop|off|reset|none|cancel)$/i.test(arg) ? { condition: arg, since: Date.now() } : undefined
          }
          pushStatus(hub)
        } catch (e) {
          broadcastError(hub, `发送失败: ${errorMessage(e)}`)
          pushStatus(hub)
        }
      })()
      break
    }
    case 'control': {
      const subtype = String(data.subtype)
      const extra = data.extra ?? {}
      if (subtype === 'set_model' && extra.model) {
        hub.spawnOpts = { ...hub.spawnOpts, model: String(extra.model) }
      }
      if (subtype === 'set_permission_mode' && extra.mode) {
        hub.spawnOpts = { ...hub.spawnOpts, permissionMode: String(extra.mode) }
      }
      if (backendOf(hub.key) === 'codex') {
        const s = codexRuntime.get(hub.key)
        if (s && !s.exited) {
          try {
            s.sendControl(subtype, extra)
          } catch (e) {
            broadcastError(hub, `控制请求失败: ${errorMessage(e)}`)
          }
          pushStatus(hub)
          if (subtype === 'interrupt') scheduleForceInterrupt(hub, s)
        } else if (subtype !== 'set_model' && subtype !== 'set_permission_mode') {
          broadcastError(hub, '会话未启动：发送一条消息启动 CLI 后再执行该操作')
          pushStatus(hub)
        } else {
          pushStatus(hub)
        }
        break
      }
      if (subtype === 'interrupt') {
        const s = claudeProcesses.get(hub.key)
        if (s && !s.exited) {
          try {
            s.sendControl(subtype, extra)
          } catch (e) {
            broadcastError(hub, `中断失败: ${errorMessage(e)}`)
          }
          pushStatus(hub)
          scheduleForceInterrupt(hub, s)
        }
        break
      }
      let s = claudeProcesses.get(hub.key)
      if (!s || s.exited) {
        if (subtype === 'set_model' || subtype === 'set_permission_mode') {
          pushStatus(hub)
          break
        }
        s = ensureClaude(hub)
      }
      if (!s || s.exited) break
      try {
        s.sendControl(subtype, extra)
        pushStatus(hub)
      } catch (e) {
        broadcastError(hub, `控制请求失败: ${errorMessage(e)}`)
        pushStatus(hub)
      }
      break
    }
    case 'update_env': {
      const variables: Record<string, string> = data.variables ?? {}
      if (variables.CLAUDE_CODE_EFFORT_LEVEL) {
        hub.spawnOpts = { ...hub.spawnOpts, effort: variables.CLAUDE_CODE_EFFORT_LEVEL }
      }
      if (backendOf(hub.key) === 'codex') {
        const s = codexRuntime.get(hub.key)
        if (s && !s.exited) s.write({ type: 'update_environment_variables', variables })
        pushStatus(hub)
        break
      }
      const otherVariables = Object.fromEntries(Object.entries(variables).filter(([k]) => k !== 'CLAUDE_CODE_EFFORT_LEVEL'))
      const effort = variables.CLAUDE_CODE_EFFORT_LEVEL
      const s = claudeProcesses.get(hub.key)
      if (!s || s.exited) {
        if (Object.keys(otherVariables).length > 0) hub.pendingEnv = { ...hub.pendingEnv, ...otherVariables }
        pushStatus(hub)
        break
      }
      try {
        // 与官方 SDK 一致：会话内调整思考强度走 apply_flag_settings，而不是环境变量消息
        if (effort) s.sendControl('apply_flag_settings', { settings: { effortLevel: effort } })
        if (Object.keys(otherVariables).length > 0) {
          s.write({ type: 'update_environment_variables', variables: otherVariables })
        }
        pushStatus(hub)
      } catch (e) {
        broadcastError(hub, `更新思考强度失败: ${errorMessage(e)}`)
        pushStatus(hub)
      }
      break
    }
    case 'approval': {
      const requestId = String(data.requestId)
      if (!resolveApproval(hub, requestId, data.decision as ApprovalDecision)) {
        if (ws) sendTo(ws, { kind: 'error', message: '该审批已处理或已失效' })
        else broadcastError(hub, '该审批已处理或已失效')
      }
      break
    }
    case 'query': {
      const id = String(data.id ?? '')
      const query = String(data.query ?? '')
      const extra = data.extra ?? {}
      const reply = (payload: Record<string, unknown>) => broadcast(hub, { kind: 'query_result', id, ...payload })
      if (!id || !query) break
      const caps = CAPABILITIES[backendOf(hub.key)]
      if (!caps.queries.includes(query)) {
        reply({ ok: false, error: `当前后端不支持 ${query} 查询` })
        break
      }
      if (backendOf(hub.key) === 'codex') {
        void codexRuntime
          .rpcRequest('mcpServerStatus/list', {})
          .then((d) => {
            const env = d as { data?: unknown[] }
            reply({ ok: true, data: Array.isArray(env?.data) && env.data.length === 0 ? { mcpServers: [] } : d })
          })
          .catch((e) => reply({ ok: false, error: errorMessage(e) }))
        break
      }
      const s = ensureClaudeForSend(hub) as ClaudeSession | undefined
      if (!s) {
        reply({ ok: false, error: '进程未运行' })
        break
      }
      const timeoutMs = query === 'mcp_reconnect' || query === 'mcp_toggle' ? 30_000 : 15_000
      s.sendControlAndWait(query, extra, timeoutMs)
        .then((d) => reply({ ok: true, data: d }))
        .catch((e) => reply({ ok: false, error: errorMessage(e) }))
      break
    }
    case 'branch': {
      if (backendOf(hub.key) !== 'claude') {
        broadcastError(hub, '当前后端不支持会话分叉')
        break
      }
      const parsed = parseClaudeKey(hub.key)
      const s = claudeProcesses.get(hub.key)
      const sourceSid = hub.sessionId ?? parsed?.resumeSessionId
      if (!parsed || !sourceSid) {
        broadcastError(hub, '当前会话尚未启动，无法分叉')
        break
      }
      const newKey = `b|${encodeURIComponent(parsed.cwd)}|${sourceSid}`
      const newHub = getHub(newKey)
      newHub.spawnOpts = {
        ...newHub.spawnOpts,
        cwd: parsed.cwd,
        forkFromSessionId: sourceSid,
        mode: modeOfKey(hub.key, hub),
      }
      if (hub.spawnOpts.model) newHub.spawnOpts.model = hub.spawnOpts.model
      if (hub.spawnOpts.permissionMode) newHub.spawnOpts.permissionMode = hub.spawnOpts.permissionMode
      if (hub.spawnOpts.effort) newHub.spawnOpts.effort = hub.spawnOpts.effort
      sendTo(ws ?? [...hub.clients][0]!, { kind: 'moved', targetKey: newKey, targetSessionId: sourceSid, reason: 'branch' })
      break
    }
    default:
      break
  }
}

// ---------------------------------------------------------------------------
// REST helpers: sessions list / management
// ---------------------------------------------------------------------------

const gitCache = new Map<string, { at: number; info: ReturnType<typeof readGitInfo> }>()
function gitInfoOfCached(cwd: string | undefined) {
  if (!cwd) return undefined
  const hit = gitCache.get(cwd)
  if (hit && Date.now() - hit.at < 30_000) return hit.info
  const info = readGitInfo(cwd)
  gitCache.set(cwd, { at: Date.now(), info })
  return info
}

function claudeRow(s: ReturnType<typeof listClaudeSessions>[number]): SessionRow {
  const key = `s|${s.slug}|${s.sessionId}`
  const git = gitInfoOfCached(s.cwd)
  return {
    key,
    sessionId: s.sessionId,
    slug: s.slug,
    cwd: s.cwd,
    title: s.title,
    lastPrompt: s.lastPrompt,
    mtime: s.mtime,
    sizeBytes: s.sizeBytes,
    status: s.status,
    live: s.live,
    backend: 'claude',
    mode: getSessionMode('claude', s.sessionId),
    gitBranch: git?.branch,
    ...(s.cwd && !existsSync(s.cwd) ? { dirExists: false } : {}),
    managed: statusOf(key, s.live ? { status: s.status, pid: s.live.pid } : null, false),
  }
}

let codexModelsCache: { at: number; models: any[] } | undefined

export async function getCodexModels(): Promise<any[]> {
  if (codexModelsCache && Date.now() - codexModelsCache.at < 60_000) return codexModelsCache.models
  try {
    const models = await codexRuntime.listModels()
    codexModelsCache = { at: Date.now(), models }
    return models
  } catch (e) {
    warn('[codex] model/list 失败:', errorMessage(e))
    return []
  }
}

async function listCodexRows(): Promise<SessionRow[]> {
  let threads: Array<Record<string, any>> = []
  try {
    const live = await codexRuntime.listThreadsIfLive(false)
    if (live) threads = live
    else threads = await listThreadsFromDisk(codexRuntime.home, { archived: false })
  } catch (e) {
    warn('[codex] 读取会话列表失败:', errorMessage(e))
  }
  const rows: SessionRow[] = []
  for (const t of threads) {
    const id = String(t.id ?? '')
    if (!id) continue
    const key = keyForCodexExisting(id)
    const git = gitInfoOfCached(typeof t.cwd === 'string' ? t.cwd : undefined)
    const liveSession = codexRuntime.get(key)
    const status = liveSession && !liveSession.exited
      ? (liveSession.busy ? 'busy' : liveSession.waiting ? 'waiting' : 'idle')
      : t.status?.type === 'active' ? 'busy' : t.status?.type === 'idle' ? 'idle' : 'offline'
    const mtimeMs = typeof t.updatedAt === 'number' && t.updatedAt > 0
      ? (t.updatedAt > 1e11 ? t.updatedAt : t.updatedAt * 1000)
      : (t.mtime ?? 0)
    rows.push({
      key,
      sessionId: id,
      slug: 'codex',
      cwd: typeof t.cwd === 'string' ? t.cwd : undefined,
      title: typeof t.name === 'string' ? t.name : undefined,
      lastPrompt: typeof t.preview === 'string' ? t.preview : t.lastPrompt,
      mtime: mtimeMs,
      sizeBytes: 0,
      status,
      backend: 'codex',
      mode: getSessionMode('codex', id),
      gitBranch: git?.branch,
      managed: statusOf(key, null, false),
    })
  }
  return rows
}

function withDeadline<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    let settled = false
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      resolve(fallback)
    }, ms)
    timer.unref?.()
    promise.then(
      (value) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        resolve(value)
      },
      () => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        resolve(fallback)
      },
    )
  })
}

export async function listAllSessions(): Promise<SessionRow[]> {
  const [claudeResult, codexRows] = await Promise.all([
    listClaudeSessions().then((sessions) => sessions.map(claudeRow)),
    withDeadline(listCodexRows().catch(() => [] as SessionRow[]), 8_000, [] as SessionRow[]),
  ])
  return [...codexRows, ...claudeResult].sort((a, b) => b.mtime - a.mtime)
}

export function createSessionKey(
  cwd: string,
  backend: string,
  mode?: unknown,
): { key: string; slug: string; backend: BackendName; mode: ConnectionMode } {
  const resolvedMode = normalizeMode(mode)
  if (backend === 'codex') {
    return { key: `xn|${encodeURIComponent(cwd)}`, slug: 'codex', backend: 'codex', mode: resolvedMode }
  }
  return { key: `n|${encodeURIComponent(cwd)}`, slug: sanitizePath(cwd), backend: 'claude', mode: resolvedMode }
}

// ---------- archive / restore / rename ----------

function trashRoot(): string {
  return ensureDir(join(DATA_DIR, 'trash', 'claude'))
}

function movePath(src: string, dest: string): void {
  try {
    renameSync(src, dest)
  } catch (e) {
    if ((e as NodeJS.ErrnoException)?.code !== 'EXDEV') throw e
    cpSync(src, dest, { recursive: true })
    rmSync(src, { recursive: true, force: true })
  }
}

function archiveClaudeSession(slug: string, sessionId: string): void {
  const src = transcriptPathOf(slug, sessionId)
  if (!existsSync(src)) throw new Error('transcript 不存在')
  const destDir = join(trashRoot(), slug)
  mkdirSync(destDir, { recursive: true })
  const dest = join(destDir, `${sessionId}.jsonl`)
  if (existsSync(dest)) throw new Error('回收站已有同名会话（先恢复或手动清理）')
  movePath(src, dest)
  const sideDir = join(CLAUDE_DIR, 'projects', slug, sessionId)
  if (existsSync(sideDir)) movePath(sideDir, join(destDir, sessionId))
  writeFileSync(join(destDir, `${sessionId}.meta.json`), JSON.stringify({ trashedAt: new Date().toISOString() }))
}

function restoreClaudeSession(slug: string, sessionId: string): void {
  const destDir = join(trashRoot(), slug)
  const src = join(destDir, `${sessionId}.jsonl`)
  if (!existsSync(src)) throw new Error('回收站中没有该会话')
  const dest = transcriptPathOf(slug, sessionId)
  if (existsSync(dest)) throw new Error('原位置已有同名 transcript')
  const projectDir = join(CLAUDE_DIR, 'projects', slug)
  mkdirSync(projectDir, { recursive: true })
  movePath(src, dest)
  const sideDir = join(destDir, sessionId)
  if (existsSync(sideDir)) movePath(sideDir, join(projectDir, sessionId))
  const meta = join(destDir, `${sessionId}.meta.json`)
  if (existsSync(meta)) movePath(meta, join(destDir, `${sessionId}.meta.json.bak`))
}

function listClaudeTrash() {
  const root = trashRoot()
  const out: Array<Record<string, unknown>> = []
  for (const slug of readdirSync(root)) {
    const dir = join(root, slug)
    let files: string[] = []
    try {
      files = readdirSync(dir)
    } catch {
      continue
    }
    for (const file of files) {
      if (!file.endsWith('.jsonl')) continue
      const sessionId = basename(file, '.jsonl')
      const p = join(dir, file)
      let trashedAt: string | undefined
      try {
        trashedAt = JSON.parse(readFileSync(join(dir, `${sessionId}.meta.json`), 'utf8')).trashedAt
      } catch {}
      let sizeBytes = 0
      try {
        sizeBytes = statSync(p).size
      } catch {}
      out.push({
        key: `s|${slug}|${sessionId}`,
        sessionId,
        slug,
        backend: 'claude',
        trashedAt,
        sizeBytes,
      })
    }
  }
  return out.sort((a: any, b: any) => String(b.trashedAt ?? '').localeCompare(String(a.trashedAt ?? '')))
}

export type RouteResult = { ok: true } | { ok: false; error: string; status: number }

function json(data: unknown, init?: ResponseInit): Response {
  const headers = new Headers(init?.headers)
  headers.set('content-type', 'application/json; charset=utf-8')
  headers.set('cache-control', 'no-store')
  return new Response(JSON.stringify(data), { ...init, headers })
}

async function readJsonBody<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T
  } catch {
    return {} as T
  }
}

const SERVER_STARTED_AT = Date.now()

interface AuthProbe {
  at: number
  state: string
}

let claudeAuthProbe: AuthProbe | undefined

async function probeClaudeAuth(): Promise<string> {
  if (claudeAuthProbe && Date.now() - claudeAuthProbe.at < 300_000) return claudeAuthProbe.state
  let state = 'unknown'
  try {
    const { childEnv, claudeSpawnArgv } = await import('./util')
    const proc = Bun.spawn(claudeSpawnArgv(['auth', 'status', '--json']), {
      stdout: 'pipe',
      stderr: 'ignore',
      stdin: 'ignore',
      env: childEnv(),
    })
    const timer = setTimeout(() => {
      try {
        proc.kill()
      } catch {}
    }, 4000)
    const [out, code] = await Promise.all([new Response(proc.stdout as ReadableStream<Uint8Array>).text(), proc.exited])
    clearTimeout(timer)
    if (code === 0 && out.trim()) {
      const j = JSON.parse(out) as { loggedIn?: boolean; authMethod?: string }
      if (j.loggedIn !== true) state = 'not-logged-in'
      else if (j.authMethod === 'claude.ai') state = 'subscription'
      else if (j.authMethod === 'api_key' || j.authMethod === 'api_key_helper') state = 'api-key'
      else if (j.authMethod === 'third_party') state = 'third-party'
      else state = 'token'
    }
  } catch {}
  claudeAuthProbe = { at: Date.now(), state }
  return state
}

// ---------------------------------------------------------------------------
// REST router
// ---------------------------------------------------------------------------

export async function handleApi(req: Request, url: URL): Promise<Response | undefined> {
  const { pathname } = url

  if (pathname === '/api/config' && req.method === 'GET') {
    return json({
      permissionPolicy: 'ask',
      permissionModes: ['default', 'acceptEdits', 'auto', 'plan', 'bypassPermissions'],
      effortLevels: ['low', 'medium', 'high', 'xhigh', 'max'],
      models: ['haiku', 'sonnet', 'opus', 'fable'],
      authRequired: false,
    })
  }

  if (pathname === '/api/claude/model-names' && req.method === 'GET') {
    return json({ models: {} })
  }

  if (pathname === '/api/backends/status' && req.method === 'GET') {
    const claudeState = await probeClaudeAuth()
    const codexInstalled = Boolean(Bun.which('codex') || Bun.which('codex.cmd') || Bun.which('codex.exe'))
    return json({
      checkedAt: Date.now(),
      serverStartedAt: SERVER_STARTED_AT,
      claude: { state: claudeState },
      codex: { state: codexInstalled ? 'token' : 'not-installed' },
    })
  }

  if (pathname === '/api/codex/models' && req.method === 'GET') {
    return json({ models: await getCodexModels() })
  }

  if (pathname === '/api/sessions' && req.method === 'GET') {
    return json(await listAllSessions())
  }

  if (pathname === '/api/sessions' && req.method === 'POST') {
    const body = await readJsonBody<{ cwd?: string; backend?: string; mode?: string }>(req)
    if (!body.cwd) return json({ error: '缺少 cwd' }, { status: 400 })
    const cwd = resolve(body.cwd)
    if (!existsSync(cwd) || !statSync(cwd).isDirectory()) return json({ error: `目录不存在: ${cwd}` }, { status: 400 })
    const created = createSessionKey(cwd, body.backend === 'codex' ? 'codex' : 'claude', body.mode)
    tombstones.delete(created.key)
    return json(created)
  }

  if (pathname === '/api/sessions/end' && req.method === 'POST') {
    const body = await readJsonBody<{ key?: string }>(req)
    if (!body.key) return json({ error: '缺少 key' }, { status: 400 })
    const key = resolveTombstone(body.key)
    return json({ ok: true, ended: endManagedSession(key) })
  }

  if (pathname === '/api/sessions/rename' && req.method === 'POST') {
    const body = await readJsonBody<{ key?: string; title?: string }>(req)
    const title = body.title?.trim()
    if (!body.key || !title) return json({ error: '缺少 key 或 title' }, { status: 400 })
    if (backendOf(body.key) === 'codex') {
      const threadId = splitCodexThreadId(body.key)
      if (!threadId) return json({ error: '无法解析 threadId' }, { status: 400 })
      const s = codexRuntime.get(body.key)
      s?.noteSelfRename(title)
      try {
        await codexRuntime.rpcRequest('thread/name/set', { threadId, name: title })
        return json({ ok: true })
      } catch (e) {
        s?.clearSelfRename(title)
        return json({ error: errorMessage(e) }, { status: 500 })
      }
    }
    const ek = splitClaudeKey(body.key)
    if (!ek) return json({ error: '仅支持已有 claude 会话' }, { status: 400 })
    if (claudeProcesses.get(body.key) || liveSessionInfo(ek.sessionId)) {
      return json({ error: '会话正在运行，请在 CLI 退出后改名' }, { status: 409 })
    }
    const file = transcriptPathOf(ek.slug, ek.sessionId)
    if (!existsSync(file)) return json({ error: 'transcript 不存在' }, { status: 404 })
    try {
      appendFileSync(file, JSON.stringify({ type: 'custom-title', sessionId: ek.sessionId, customTitle: title }) + '\n')
      return json({ ok: true })
    } catch (e) {
      return json({ error: errorMessage(e) }, { status: 500 })
    }
  }

  if (pathname === '/api/sessions/archive' && req.method === 'POST') {
    const body = await readJsonBody<{ key?: string }>(req)
    if (!body.key) return json({ error: '缺少 key' }, { status: 400 })
    if (backendOf(body.key) === 'codex') {
      const threadId = splitCodexThreadId(body.key)
      if (!threadId) return json({ error: '无法解析 threadId' }, { status: 400 })
      try {
        await codexRuntime.rpcRequest('thread/archive', { threadId })
        return json({ ok: true })
      } catch (e) {
        return json({ error: errorMessage(e) }, { status: 500 })
      }
    }
    const ek = splitClaudeKey(body.key)
    if (!ek) return json({ error: '仅支持已有会话' }, { status: 400 })
    if (claudeProcesses.get(body.key) || liveSessionInfo(ek.sessionId)) {
      return json({ error: '会话正在运行，无法归档' }, { status: 409 })
    }
    try {
      archiveClaudeSession(ek.slug, ek.sessionId)
      return json({ ok: true })
    } catch (e) {
      return json({ error: errorMessage(e) }, { status: 500 })
    }
  }

  if (pathname === '/api/sessions/restore' && req.method === 'POST') {
    const body = await readJsonBody<{ key?: string }>(req)
    if (!body.key) return json({ error: '缺少 key' }, { status: 400 })
    if (backendOf(body.key) === 'codex') {
      const threadId = splitCodexThreadId(body.key)
      if (!threadId) return json({ error: '无法解析 threadId' }, { status: 400 })
      try {
        await codexRuntime.rpcRequest('thread/unarchive', { threadId })
        return json({ ok: true })
      } catch (e) {
        return json({ error: errorMessage(e) }, { status: 500 })
      }
    }
    const ek = splitClaudeKey(body.key)
    if (!ek) return json({ error: '仅支持 claude 会话恢复' }, { status: 400 })
    try {
      restoreClaudeSession(ek.slug, ek.sessionId)
      return json({ ok: true })
    } catch (e) {
      return json({ error: errorMessage(e) }, { status: 500 })
    }
  }

  if (pathname === '/api/sessions/archived' && req.method === 'GET') {
    const entries = listClaudeTrash()
    try {
      const live = await codexRuntime.listThreadsIfLive(true)
      const rows = live ?? await listThreadsFromDisk(codexRuntime.home, { archived: true })
      for (const t of rows) {
        const id = String(t.id ?? '')
        if (!id) continue
        const updatedAt = typeof t.updatedAt === 'number' ? t.updatedAt : 0
        entries.push({
          key: `x|${id}`,
          sessionId: id,
          slug: 'codex',
          backend: 'codex',
          title: typeof t.name === 'string' ? t.name : undefined,
          lastPrompt: typeof t.preview === 'string' ? t.preview : undefined,
          cwd: typeof t.cwd === 'string' ? t.cwd : undefined,
          mtime: updatedAt > 1e11 ? updatedAt : updatedAt * 1000,
        })
      }
    } catch {}
    return json({ entries })
  }

  const histMatch = pathname.match(/^\/api\/history\/([a-zA-Z0-9-]+)\/([a-zA-Z0-9-]+)$/)
  if (histMatch && req.method === 'GET') {
    const [, slug, sessionId] = histMatch
    const num = (k: string, allowZero = false) => {
      const v = url.searchParams.get(k)
      if (v == null) return undefined
      const n = Number(v)
      return Number.isFinite(n) && (allowZero ? n >= 0 : n > 0) ? Math.floor(n) : undefined
    }
    const limit = num('limit')
    return json(await readClaudeHistory(slug, sessionId, { before: num('before', true), limit: limit == null ? undefined : Math.min(limit, 10_000) }))
  }

  const codexHistMatch = pathname.match(/^\/api\/codex\/history\/([a-zA-Z0-9-]+)$/)
  if (codexHistMatch && req.method === 'GET') {
    try {
      const messages = await readHistoryForThread((m, p, t) => codexRuntime.rpcRequest(m, p, t), codexHistMatch[1], {
        cache: new Map(),
        home: codexRuntime.home,
      })
      return json({ messages, fileBytes: 0 })
    } catch (e) {
      return json({ error: errorMessage(e) }, { status: 500 })
    }
  }

  if (pathname === '/api/fs/list' && req.method === 'GET') {
    const target = url.searchParams.get('path') ?? ''
    try {
      return json(listDirectories(target))
    } catch (e) {
      if (e instanceof FsBrowseError) return json({ error: e.message }, { status: e.status })
      return json({ error: errorMessage(e) }, { status: 500 })
    }
  }

  if (pathname === '/api/fs/pick-directory' && req.method === 'POST') {
    try {
      const body = (await req.json().catch(() => ({}))) as { initial?: unknown }
      const initial = typeof body?.initial === 'string' ? body.initial : ''
      const picked = await pickDirectory(initial)
      return json({ canceled: picked == null, path: picked })
    } catch (e) {
      if (e instanceof FsBrowseError) return json({ error: e.message }, { status: e.status })
      return json({ error: errorMessage(e) }, { status: 500 })
    }
  }

  const uploadMatch = pathname.match(/^\/api\/uploads\/([^/]+)$/)
  if (uploadMatch && req.method === 'GET') {
    const path = resolveUpload(uploadMatch[1]!)
    if (!path) return json({ error: 'not found' }, { status: 404 })
    const ext = path.split('.').pop() ?? ''
    const mime = ({ jpg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp' } as Record<string, string>)[ext] ?? 'application/octet-stream'
    return new Response(Bun.file(path), { headers: { 'content-type': mime, 'cache-control': 'public, max-age=31536000, immutable' } })
  }

  return undefined
}

export function disposeEngine(): void {
  if (idleSweepTimer) clearInterval(idleSweepTimer)
  stopAllTailers()
  try {
    claudeProcesses.disposeAll()
  } catch {}
  try {
    codexRuntime.disposeAll()
  } catch {}
}

function stopAllTailers(): void {
  for (const hub of hubs.values()) {
    try {
      hub.tailer?.stop()
    } catch {}
    if (hub.forceInterruptTimer) {
      clearTimeout(hub.forceInterruptTimer)
      hub.forceInterruptTimer = undefined
    }
  }
}

export { hubs }
