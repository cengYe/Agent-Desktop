// Claude Code transcript discovery / history parsing (adapted from Anyplane's MIT-licensed
// server/src/backends/claude/discovery.ts, trimmed for the embedded Agent-Desktop engine).

import { closeSync, existsSync, fstatSync, openSync, readdirSync, readFileSync, readSync, statSync } from 'node:fs'
import { basename, join } from 'node:path'
import { CLAUDE_DIR, DATA_DIR, ensureDir, readJsonFile, sanitizePath, transcriptPathOf, writeJsonFile } from './util'
import { saveUpload } from './uploads'
import type { HistoryBlock, HistoryMessage, HistoryPage, HistoryUsage } from './types'

export interface DiscoveredSession {
  sessionId: string
  cwd?: string
  slug: string
  title?: string
  lastPrompt?: string
  mtime: number
  sizeBytes: number
  status: 'busy' | 'idle' | 'waiting' | 'offline'
  live?: { pid: number; startedAt?: string; kind?: string }
}

interface PidFile {
  pid: number
  sessionId: string
  cwd?: string
  status?: string
  startedAt?: string
  updatedAt?: string
  kind?: string
  name?: string
}

const KNOWN_STATUS = ['busy', 'idle', 'waiting', 'offline']

function normalizeStatus(raw: string | undefined): DiscoveredSession['status'] {
  return raw && KNOWN_STATUS.includes(raw) ? (raw as DiscoveredSession['status']) : 'idle'
}

function isProcessRunning(pid: number): boolean {
  try {
    process.kill(pid, 0)
  } catch (e: unknown) {
    return (e as NodeJS.ErrnoException).code === 'EPERM'
  }
  return true
}

let pidFilesCache: { at: number; map: Map<string, PidFile> } | undefined

function readPidFiles(): Map<string, PidFile> {
  const now = Date.now()
  if (pidFilesCache && now - pidFilesCache.at < 2000) return pidFilesCache.map
  const dir = join(CLAUDE_DIR, 'sessions')
  const map = new Map<string, PidFile>()
  if (existsSync(dir)) {
    for (const f of readdirSync(dir)) {
      if (!f.endsWith('.json')) continue
      try {
        const data = JSON.parse(readFileSync(join(dir, f), 'utf8')) as PidFile
        if (data.sessionId && isProcessRunning(data.pid)) map.set(data.sessionId, data)
      } catch {}
    }
  }
  pidFilesCache = { at: now, map }
  return map
}

export function liveSessionInfo(sessionId: string): { status: DiscoveredSession['status']; pid: number } | undefined {
  const p = readPidFiles().get(sessionId)
  return p ? { status: normalizeStatus(p.status), pid: p.pid } : undefined
}

function textOfContent(content: unknown, sep: string): string {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content
      .filter((c): c is { type: string; text?: string } => c?.type === 'text')
      .map((c) => c.text ?? '')
      .join(sep)
  }
  return ''
}

const NON_PREVIEW_PREFIXES = [
  '<command-name',
  '<command-message',
  '<command-args',
  '<local-command',
  '<bash-stdout>',
  '<bash-stderr>',
  '<task-notification>',
  '<tick>',
  '<teammate-message>',
]

export function extractMeta(path: string): { title?: string; lastPrompt?: string; cwd?: string } {
  let head: string
  let tail = ''
  try {
    const fd = openSync(path, 'r')
    const size = fstatSync(fd).size
    const CHUNK = 64 * 1024
    const headBuf = Buffer.alloc(Math.min(CHUNK, size))
    readSync(fd, headBuf, 0, headBuf.length, 0)
    head = headBuf.toString('utf8')
    if (size > CHUNK) {
      const tailBuf = Buffer.alloc(CHUNK)
      readSync(fd, tailBuf, 0, CHUNK, size - CHUNK)
      tail = tailBuf.toString('utf8')
    }
    closeSync(fd)
  } catch {
    return {}
  }

  let title: string | undefined
  let cwd: string | undefined
  let firstPrompt: string | undefined
  let lastPrompt: string | undefined

  const scan = (text: string, isTail: boolean) => {
    for (const line of text.split('\n')) {
      const t = line.trim()
      if (!t || !t.startsWith('{')) continue
      let obj: Record<string, unknown>
      try {
        obj = JSON.parse(t)
      } catch {
        continue
      }
      if (!cwd && typeof obj.cwd === 'string') cwd = obj.cwd
      const type = obj.type as string
      if (type === 'custom-title' && typeof obj.customTitle === 'string') {
        title = obj.customTitle
      } else if (!title && type === 'ai-title' && typeof obj.aiTitle === 'string') {
        title = obj.aiTitle
      } else if (!title && type === 'summary' && typeof obj.summary === 'string') {
        title = obj.summary
      } else if (type === 'user') {
        const content = (obj.message as { content?: unknown } | undefined)?.content
        const raw = textOfContent(content, '\n').trim()
        const attachmentNames: string[] = []
        let clean = raw.replace(/<agent-desktop-attachments>([\s\S]*?)<\/agent-desktop-attachments>/g, (_, inside: string) => {
          const pattern = /^\[附件 \d+\]\s+(.+?)\s+\(([^()]+)\)\s*$/gm
          let match: RegExpExecArray | null
          while ((match = pattern.exec(inside))) attachmentNames.push(match[1].trim())
          return ''
        }).trim()
        if (!clean && attachmentNames.length) clean = `附件：${attachmentNames.join('、')}`
        if (clean && !obj.isMeta && obj.isCompactSummary !== true && !NON_PREVIEW_PREFIXES.some((p) => clean.startsWith(p))) {
          if (!firstPrompt && !isTail) firstPrompt = clean.slice(0, 120)
          if (isTail) lastPrompt = clean.slice(0, 120)
        }
      }
    }
  }
  scan(head, false)
  scan(tail, true)
  return { title: title ?? firstPrompt, lastPrompt, cwd }
}

function createMtimeLru<V>(cap: number) {
  const cache = new Map<string, { mtimeMs: number; size: number; value: V }>()
  return {
    get(path: string, mtimeMs: number, size: number): V | undefined {
      const hit = cache.get(path)
      if (!hit || hit.mtimeMs !== mtimeMs || hit.size !== size) return undefined
      cache.delete(path)
      cache.set(path, hit)
      return hit.value
    },
    set(path: string, mtimeMs: number, size: number, value: V): void {
      cache.set(path, { mtimeMs, size, value })
      while (cache.size > cap) {
        const oldest = cache.keys().next().value
        if (oldest === undefined) break
        cache.delete(oldest)
      }
    },
  }
}

const metaCache = createMtimeLru<ReturnType<typeof extractMeta>>(64)

function extractMetaCached(path: string, mtimeMs: number, size: number): ReturnType<typeof extractMeta> {
  const hit = metaCache.get(path, mtimeMs, size)
  if (hit) return hit
  const meta = extractMeta(path)
  metaCache.set(path, mtimeMs, size, meta)
  return meta
}

export function sessionMetaOf(slug: string, sessionId: string): ReturnType<typeof extractMeta> | undefined {
  const path = transcriptPathOf(slug, sessionId)
  try {
    const st = statSync(path)
    return extractMetaCached(path, st.mtimeMs, st.size)
  } catch {
    return undefined
  }
}

export function listClaudeSessions(): DiscoveredSession[] {
  const projectsDir = join(CLAUDE_DIR, 'projects')
  const live = readPidFiles()
  const out: DiscoveredSession[] = []
  if (!existsSync(projectsDir)) return out
  for (const slug of readdirSync(projectsDir)) {
    const dir = join(projectsDir, slug)
    let isDir = false
    try {
      isDir = statSync(dir).isDirectory()
    } catch {}
    if (!isDir) continue
    for (const f of readdirSync(dir)) {
      if (!f.endsWith('.jsonl')) continue
      const sessionId = f.slice(0, -'.jsonl'.length)
      const full = join(dir, f)
      try {
        const fst = statSync(full)
        const meta = extractMetaCached(full, fst.mtimeMs, fst.size)
        const pid = live.get(sessionId)
        out.push({
          sessionId,
          cwd: meta.cwd ?? pid?.cwd,
          slug,
          title: meta.title,
          lastPrompt: meta.lastPrompt,
          mtime: fst.mtimeMs,
          sizeBytes: fst.size,
          status: pid ? normalizeStatus(pid.status) : 'offline',
          live: pid ? { pid: pid.pid, startedAt: pid.startedAt, kind: pid.kind } : undefined,
        })
      } catch {}
    }
  }
  const seen = new Set(out.map((s) => s.sessionId))
  for (const [sessionId, pid] of live) {
    if (seen.has(sessionId)) continue
    out.push({
      sessionId,
      cwd: pid.cwd,
      slug: pid.cwd ? sanitizePath(pid.cwd) : '',
      title: pid.name,
      mtime: pid.updatedAt ? Date.parse(pid.updatedAt) : Date.now(),
      sizeBytes: 0,
      status: normalizeStatus(pid.status),
      live: { pid: pid.pid, startedAt: pid.startedAt, kind: pid.kind },
    })
  }
  out.sort((a, b) => b.mtime - a.mtime)
  return out
}

function toolResultText(rc: unknown): string {
  return textOfContent(rc, '')
}

const INTERNAL_TEXT_TAGS = [
  '<local-command-stdout>',
  '<local-command-stderr>',
  '<bash-stdout>',
  '<bash-stderr>',
  '<task-notification>',
  '<tick>',
  '<teammate-message>',
]

export function isSelectableRewindTarget(obj: Record<string, unknown>): boolean {
  if (obj.isMeta === true || obj.isSynthetic === true) return false
  const content = (obj.message as { content?: unknown } | undefined)?.content
  if (Array.isArray(content)) {
    if ((content[0] as { type?: unknown } | undefined)?.type === 'tool_result') return false
  }
  const text = textOfContent(content, ' ')
  return !INTERNAL_TEXT_TAGS.some((tag) => text.includes(tag))
}

function cliContentToHistoryBlocks(content: unknown): HistoryBlock[] {
  const blocks: HistoryBlock[] = []
  if (typeof content === 'string') {
    if (content.trim()) blocks.push({ kind: 'text', text: content })
    return blocks
  }
  if (!Array.isArray(content)) return blocks
  for (const raw of content as Record<string, unknown>[]) {
    if (raw?.type === 'text' && typeof raw.text === 'string' && raw.text.trim()) {
      blocks.push({ kind: 'text', text: raw.text })
    } else if (raw?.type === 'thinking' && typeof raw.thinking === 'string' && raw.thinking.trim()) {
      blocks.push({ kind: 'thinking', text: raw.thinking })
    } else if (raw?.type === 'tool_use') {
      blocks.push({ kind: 'tool_use', name: raw.name as string, id: raw.id as string, input: raw.input })
    } else if (raw?.type === 'image') {
      const source = raw.source as { type?: string; data?: string; media_type?: string } | undefined
      if (source?.type === 'base64' && typeof source.data === 'string') {
        try {
          const path = saveUpload({
            name: 'history',
            mediaType: String(source.media_type ?? 'image/png'),
            dataBase64: source.data,
          })
          blocks.push({ kind: 'image', src: `/api/uploads/${basename(path)}` })
        } catch {
          blocks.push({ kind: 'text', text: '[图片]' })
        }
      }
    } else if (raw?.type === 'tool_result') {
      blocks.push({
        kind: 'tool_result',
        id: raw.tool_use_id as string,
        text: toolResultText(raw.content),
        isError: raw.is_error === true,
      })
    }
  }
  return blocks
}

function isInternalUserMessage(m: Record<string, unknown>): boolean {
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

export function entryToHistoryMessage(
  obj: Record<string, unknown>,
  opts?: { allowSidechain?: boolean },
): HistoryMessage | null {  const type = obj.type as string
  if (type === 'system' && obj.subtype === 'compact_boundary') {
    const meta = (obj.compactMetadata ?? obj.compact_metadata ?? {}) as Record<string, unknown>
    return {
      uuid: obj.uuid as string | undefined,
      role: 'system',
      subtype: 'compact_boundary',
      blocks: [],
      compactMeta: {
        trigger: meta.trigger as string | undefined,
        preTokens: (meta.preTokens ?? meta.pre_tokens) as number | undefined,
        postTokens: (meta.postTokens ?? meta.post_tokens) as number | undefined,
      },
      timestamp: obj.timestamp as string | undefined,
    }
  }
  if (type === 'user' && obj.isCompactSummary === true) {
    const text = textOfContent((obj.message as { content?: unknown } | undefined)?.content, '\n').trim()
    return {
      uuid: obj.uuid as string | undefined,
      role: 'system',
      subtype: 'compact_summary',
      blocks: [{ kind: 'text', text }],
      timestamp: obj.timestamp as string | undefined,
    }
  }
  if (type !== 'user' && type !== 'assistant') return null
  if (isInternalUserMessage(obj)) return null
  if (obj.isSidechain && !opts?.allowSidechain) return null
  const message = obj.message as { id?: unknown; content?: unknown; usage?: unknown } | undefined
  const blocks = cliContentToHistoryBlocks(message?.content)
  if (blocks.length === 0) return null
  return {
    uuid: obj.uuid as string | undefined,
    messageId: typeof message?.id === 'string' ? message.id : undefined,
    usage: normalizeHistoryUsage(message?.usage),
    role: type,
    blocks,
    timestamp: obj.timestamp as string | undefined,
    isMeta: obj.isMeta as boolean | undefined,
  }
}

function normalizeHistoryUsage(raw: unknown): HistoryUsage | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const r = raw as Record<string, unknown>
  const details = r.output_tokens_details as { thinking_tokens?: unknown } | undefined
  const usage: HistoryUsage = {
    inputTokens: Number(r.input_tokens ?? 0) || 0,
    outputTokens: Number(r.output_tokens ?? 0) || 0,
    cacheReadTokens: Number(r.cache_read_input_tokens ?? 0) || 0,
    cacheCreationTokens: Number(r.cache_creation_input_tokens ?? 0) || 0,
    reasoningTokens: Number(details?.thinking_tokens ?? 0) || 0,
  }
  return Object.values(usage).some((value) => value > 0) ? usage : undefined
}

interface ParsedTranscript {
  fileBytes: number
  msgs: HistoryMessage[]
  msgLineIdx: number[]
  selectable: boolean[]
  lastBoundaryLine: number
}

const parseCache = createMtimeLru<ParsedTranscript>(8)

function parseTranscript(raw: Buffer): ParsedTranscript {
  const lines = raw.toString('utf8').split('\n')
  const msgs: HistoryMessage[] = []
  const msgLineIdx: number[] = []
  const selectable: boolean[] = []
  let lastBoundaryLine = -1
  for (let li = 0; li < lines.length; li++) {
    const t = lines[li].trim()
    if (!t.startsWith('{')) continue
    let obj: Record<string, unknown>
    try {
      obj = JSON.parse(t)
    } catch {
      continue
    }
    if (obj.type === 'system' && obj.subtype === 'compact_boundary') lastBoundaryLine = li
    if (obj.isCompactSummary === true) lastBoundaryLine = li
    if (obj.isSidechain) continue
    const msg = entryToHistoryMessage(obj)
    if (!msg) continue
    msgs.push(msg)
    msgLineIdx.push(li)
    selectable.push(msg.role !== 'user' || isSelectableRewindTarget(obj))
  }
  return { fileBytes: raw.length, msgs, msgLineIdx, selectable, lastBoundaryLine }
}

export function readClaudeHistory(
  slug: string,
  sessionId: string,
  opts?: { limit?: number; before?: number },
): HistoryPage {
  const limit = opts?.limit ?? 300
  const before = opts?.before
  const path = transcriptPathOf(slug, sessionId)
  if (!existsSync(path)) return { messages: [], fileBytes: 0, hasMore: false }
  const st = statSync(path)
  let parsed = parseCache.get(path, st.mtimeMs, st.size)
  if (!parsed) {
    parsed = parseTranscript(readFileSync(path))
    parseCache.set(path, st.mtimeMs, st.size, parsed)
  }
  const { fileBytes, msgs, msgLineIdx, selectable, lastBoundaryLine } = parsed
  for (let i = 0; i < msgs.length; i++) {
    msgs[i].rewindable = msgLineIdx[i] > lastBoundaryLine && selectable[i]
  }
  const eligible: number[] = []
  for (let i = 0; i < msgs.length; i++) {
    if (before == null || msgLineIdx[i]! < before) eligible.push(i)
  }
  const windowIdx = eligible.slice(-limit)
  const hasMore = eligible.length > windowIdx.length
  const nextBefore = hasMore && windowIdx.length > 0 ? msgLineIdx[windowIdx[0]!] : undefined
  return { messages: windowIdx.map((i) => msgs[i]!), fileBytes, hasMore, nextBefore }
}

// ---------- 离线上下文水合（transcript 尾部最后一条主线 assistant 的 usage） ----------

export function coerceCallUsage(u: unknown): { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number } | undefined {
  if (!u || typeof u !== 'object') return undefined
  const r = u as Record<string, unknown>
  return {
    inputTokens: Number(r.input_tokens ?? 0) || 0,
    outputTokens: Number(r.output_tokens ?? 0) || 0,
    cacheReadTokens: Number(r.cache_read_input_tokens ?? 0) || 0,
    cacheWriteTokens: Number(r.cache_creation_input_tokens ?? 0) || 0,
  }
}

export function extractUsageFromTranscriptTail(text: string) {
  const lines = text.split('\n')
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i].trim()
    if (!line || !line.includes('"assistant"')) continue
    let msg: Record<string, unknown>
    try {
      msg = JSON.parse(line) as Record<string, unknown>
    } catch {
      continue
    }
    if (msg.type !== 'assistant' || msg.isSidechain === true) continue
    const u = coerceCallUsage((msg.message as { usage?: unknown } | undefined)?.usage)
    if (u && u.inputTokens + u.outputTokens + u.cacheReadTokens + u.cacheWriteTokens > 0) return u
  }
  return undefined
}

export function contextWindowOf(model: string | undefined): number {
  const disabled = /^(1|true|yes)$/i.test(process.env.CLAUDE_CODE_DISABLE_1M_CONTEXT ?? '')
  if (!disabled && model && /\[1m\]/i.test(model)) return 1_000_000
  return 200_000
}

export function contextUsageOf(
  u: { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number },
  windowSize: number,
) {
  return {
    usedTokens: u.inputTokens + u.cacheReadTokens + u.cacheWriteTokens,
    windowSize,
    outputTokens: u.outputTokens,
    inputTokens: u.inputTokens,
    cacheReadTokens: u.cacheReadTokens,
    cacheWriteTokens: u.cacheWriteTokens,
  }
}

interface SessionModelTable {
  [sessionId: string]: string
}
let sessionModelTable: SessionModelTable | undefined
function sessionModelsPath(): string {
  return join(ensureDir(join(DATA_DIR, 'state')), 'session-models.json')
}
export function rememberSessionModel(sessionId: string, model: string): void {
  if (!sessionId || !model) return
  sessionModelTable ??= readJsonFile<SessionModelTable>(sessionModelsPath()) ?? {}
  if (sessionModelTable[sessionId] === model) return
  sessionModelTable[sessionId] = model
  try {
    writeJsonFile(sessionModelsPath(), sessionModelTable)
  } catch {}
}
export function sessionModelOf(sessionId: string): string | undefined {
  sessionModelTable ??= readJsonFile<SessionModelTable>(sessionModelsPath()) ?? {}
  return sessionModelTable[sessionId]
}

const HYDRATE_TAIL = 768 * 1024
const hydrationCache = new Map<string, { mtimeMs: number; context: ReturnType<typeof contextUsageOf> | undefined }>()

export function hydratedContextOf(slug: string, sessionId: string) {
  const key = `${slug}|${sessionId}`
  const path = transcriptPathOf(slug, sessionId)
  let size: number
  let mtimeMs: number
  try {
    const st = statSync(path)
    size = st.size
    mtimeMs = st.mtimeMs
  } catch {
    return undefined
  }
  const hit = hydrationCache.get(key)
  if (hit && hit.mtimeMs === mtimeMs) return hit.context
  let text: string
  try {
    const fd = openSync(path, 'r')
    try {
      const buf = Buffer.alloc(Math.min(size, HYDRATE_TAIL))
      readSync(fd, buf, 0, buf.length, Math.max(0, size - buf.length))
      text = buf.toString('utf8')
    } finally {
      closeSync(fd)
    }
  } catch {
    return undefined
  }
  const u = extractUsageFromTranscriptTail(text)
  const context = u ? contextUsageOf(u, contextWindowOf(sessionModelOf(sessionId))) : undefined
  if (hydrationCache.size > 300) hydrationCache.delete(hydrationCache.keys().next().value!)
  hydrationCache.set(key, { mtimeMs, context })
  return context
}
