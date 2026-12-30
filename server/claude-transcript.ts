// Claude Code transcript discovery / history parsing (adapted from Anyplane's MIT-licensed
// server/src/backends/claude/discovery.ts, trimmed for the embedded Agent-Desktop engine).

import { closeSync, existsSync, fstatSync, openSync, readdirSync, readFileSync, readSync, statSync } from 'node:fs'
import { open, readdir, stat, type FileHandle } from 'node:fs/promises'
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

export function liveSessionCwd(sessionId: string): string | undefined {
  return readPidFiles().get(sessionId)?.cwd
}

export function isInternalObserverSession(session: { cwd?: string; title?: string }): boolean {
  const cwd = String(session.cwd || '').replace(/\\/g, '/')
  const title = String(session.title || '').toLowerCase()
  return cwd.includes('/.claude-mem/observer-sessions') || title === 'claude-mem observer'
}

function isInternalObserverSlug(slug: string): boolean {
  return slug.toLowerCase().includes('claude-mem-observer-sessions')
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

const META_CHUNK = 64 * 1024

function parseMetaText(head: string, tail: string): { title?: string; lastPrompt?: string; cwd?: string } {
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

export function extractMeta(path: string): { title?: string; lastPrompt?: string; cwd?: string } {
  let head: string
  let tail = ''
  try {
    const fd = openSync(path, 'r')
    try {
      const size = fstatSync(fd).size
      const headBuf = Buffer.alloc(Math.min(META_CHUNK, size))
      readSync(fd, headBuf, 0, headBuf.length, 0)
      head = headBuf.toString('utf8')
      if (size > META_CHUNK) {
        const tailBuf = Buffer.alloc(META_CHUNK)
        readSync(fd, tailBuf, 0, META_CHUNK, size - META_CHUNK)
        tail = tailBuf.toString('utf8')
      }
    } finally {
      closeSync(fd)
    }
  } catch {
    return {}
  }
  return parseMetaText(head, tail)
}

async function extractMetaAsync(path: string): Promise<ReturnType<typeof extractMeta>> {
  let head: string
  let tail = ''
  try {
    const handle = await open(path, 'r')
    try {
      const { size } = await handle.stat()
      const headLen = Math.min(META_CHUNK, size)
      const headBuf = Buffer.alloc(headLen)
      const headRead = await handle.read(headBuf, 0, headLen, 0)
      head = headBuf.toString('utf8', 0, headRead.bytesRead)
      if (size > META_CHUNK) {
        const tailBuf = Buffer.alloc(META_CHUNK)
        const tailRead = await handle.read(tailBuf, 0, META_CHUNK, size - META_CHUNK)
        tail = tailBuf.toString('utf8', 0, tailRead.bytesRead)
      }
    } finally {
      await handle.close()
    }
  } catch {
    return {}
  }
  return parseMetaText(head, tail)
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

const metaCache = createMtimeLru<ReturnType<typeof extractMeta>>(4096)

function extractMetaCached(path: string, mtimeMs: number, size: number): ReturnType<typeof extractMeta> {
  const hit = metaCache.get(path, mtimeMs, size)
  if (hit) return hit
  const meta = extractMeta(path)
  metaCache.set(path, mtimeMs, size, meta)
  return meta
}

async function extractMetaCachedAsync(path: string, mtimeMs: number, size: number): Promise<ReturnType<typeof extractMeta>> {
  const hit = metaCache.get(path, mtimeMs, size)
  if (hit) return hit
  const meta = await extractMetaAsync(path)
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

interface TranscriptFile {
  slug: string
  sessionId: string
  path: string
}

const SCAN_CONCURRENCY = 12
let listInflight: Promise<DiscoveredSession[]> | undefined

export function listClaudeSessions(): Promise<DiscoveredSession[]> {
  if (!listInflight) {
    listInflight = collectClaudeSessions().finally(() => {
      listInflight = undefined
    })
  }
  return listInflight
}

async function collectClaudeSessions(): Promise<DiscoveredSession[]> {
  const projectsDir = join(CLAUDE_DIR, 'projects')
  const out: DiscoveredSession[] = []
  let slugs: string[]
  try {
    slugs = await readdir(projectsDir)
  } catch {
    return out
  }

  const files: TranscriptFile[] = []
  for (const slug of slugs) {
    if (isInternalObserverSlug(slug)) continue
    const dir = join(projectsDir, slug)
    let entries: string[]
    try {
      const dirStat = await stat(dir)
      if (!dirStat.isDirectory()) continue
      entries = await readdir(dir)
    } catch {
      continue
    }
    for (const f of entries) {
      if (!f.endsWith('.jsonl')) continue
      files.push({ slug, sessionId: f.slice(0, -'.jsonl'.length), path: join(dir, f) })
    }
  }

  const metaResults: Array<{ file: TranscriptFile; meta: ReturnType<typeof extractMeta>; mtimeMs: number; size: number } | undefined> = new Array(files.length)
  let cursor = 0
  const worker = async () => {
    for (;;) {
      const idx = cursor++
      if (idx >= files.length) return
      const file = files[idx]!
      try {
        const fst = await stat(file.path)
        if (!fst.isFile()) continue
        const meta = await extractMetaCachedAsync(file.path, fst.mtimeMs, fst.size)
        if (isInternalObserverSession({ cwd: meta.cwd, title: meta.title })) continue
        metaResults[idx] = { file, meta, mtimeMs: fst.mtimeMs, size: fst.size }
      } catch {}
    }
  }
  await Promise.all(Array.from({ length: Math.min(SCAN_CONCURRENCY, files.length) }, () => worker()))

  const live = readPidFiles()
  for (const entry of metaResults) {
    if (!entry) continue
    const { file, meta, mtimeMs, size } = entry
    const pid = live.get(file.sessionId)
    out.push({
      sessionId: file.sessionId,
      cwd: meta.cwd ?? pid?.cwd,
      slug: file.slug,
      title: meta.title,
      lastPrompt: meta.lastPrompt,
      mtime: mtimeMs,
      sizeBytes: size,
      status: pid ? normalizeStatus(pid.status) : 'offline',
      live: pid ? { pid: pid.pid, startedAt: pid.startedAt, kind: pid.kind } : undefined,
    })
  }
  const seen = new Set(out.map((s) => s.sessionId))
  for (const [sessionId, pid] of live) {
    if (seen.has(sessionId)) continue
    if (isInternalObserverSession({ cwd: pid.cwd, title: pid.name })) continue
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

const HISTORY_CHUNK_BYTES = 4 * 1024 * 1024

interface BoundaryInfo {
  lastBoundaryOffset?: number
  cleanAboveOffset?: number
}

const boundaryCache = createMtimeLru<BoundaryInfo>(32)

function isCompactBoundaryEntry(obj: Record<string, unknown>): boolean {
  return (obj.type === 'system' && obj.subtype === 'compact_boundary') || obj.isCompactSummary === true
}

async function* iterateLinesBackward(
  handle: FileHandle,
  endOffset: number,
): AsyncGenerator<{ offset: number; line: Buffer }> {
  let pos = Math.max(0, Math.floor(endOffset))
  let carry: Buffer = Buffer.alloc(0)
  while (pos > 0) {
    const start = Math.max(0, pos - HISTORY_CHUNK_BYTES)
    const len = pos - start
    const buf = Buffer.allocUnsafe(len)
    let filled = 0
    while (filled < len) {
      const { bytesRead } = await handle.read(buf, filled, len - filled, start + filled)
      if (bytesRead <= 0) break
      filled += bytesRead
    }
    if (filled === 0) break
    const chunk = filled === len ? buf : buf.subarray(0, filled)
    const combined = carry.length > 0 ? Buffer.concat([chunk, carry]) : chunk
    const firstNl = combined.indexOf(0x0a)
    let segEnd = combined.length
    if (segEnd > 0 && combined[segEnd - 1] === 0x0a) segEnd -= 1
    while (segEnd > 0) {
      const nl = combined.lastIndexOf(0x0a, segEnd - 1)
      const segStart = nl + 1
      if (start > 0 && segStart === 0) break
      if (segEnd > segStart) yield { offset: start + segStart, line: combined.subarray(segStart, segEnd) }
      if (nl < 0) {
        segEnd = 0
        break
      }
      segEnd = nl
    }
    if (start > 0) {
      carry = firstNl < 0 ? combined : combined.subarray(0, firstNl + 1)
    } else {
      carry = Buffer.alloc(0)
    }
    pos = start
  }
}

async function findBoundaryInRange(handle: FileHandle, fromOffset: number, floorOffset: number): Promise<number | undefined> {
  for await (const { offset, line } of iterateLinesBackward(handle, fromOffset)) {
    if (offset < floorOffset) break
    const text = line.toString('utf8')
    if (!text.includes('compact') && !text.includes('Compact')) continue
    const trimmed = text.trim()
    if (!trimmed.startsWith('{')) continue
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown>
      if (isCompactBoundaryEntry(obj)) return offset
    } catch {}
  }
  return undefined
}

export async function readClaudeHistory(
  slug: string,
  sessionId: string,
  opts?: { limit?: number; before?: number },
): Promise<HistoryPage> {
  const rawLimit = opts?.limit ?? 300
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.floor(rawLimit) : 300
  const path = transcriptPathOf(slug, sessionId)
  let handle: FileHandle
  try {
    handle = await open(path, 'r')
  } catch {
    return { messages: [], fileBytes: 0, hasMore: false }
  }
  try {
    const st = await handle.stat()
    const fileBytes = st.size
    const before = opts?.before
    const endOffset =
      before != null && Number.isFinite(before)
        ? Math.max(0, Math.min(Math.floor(before), fileBytes))
        : fileBytes
    if (fileBytes === 0 || endOffset === 0) return { messages: [], fileBytes, hasMore: false }

    const cached = boundaryCache.get(path, st.mtimeMs, st.size)
    let lastBoundaryOffset = cached?.lastBoundaryOffset
    let cleanAboveOffset = cached?.cleanAboveOffset
    let boundarySeenAfter = false
    let noBoundaryAbove = before == null
    if (!noBoundaryAbove) {
      if (lastBoundaryOffset != null) {
        boundarySeenAfter = lastBoundaryOffset >= endOffset
        noBoundaryAbove = true
      } else if (cleanAboveOffset != null && cleanAboveOffset <= endOffset) {
        noBoundaryAbove = true
      } else {
        const above = await findBoundaryInRange(handle, fileBytes, endOffset)
        if (above != null) {
          lastBoundaryOffset = above
          boundarySeenAfter = true
        } else {
          noBoundaryAbove = true
        }
      }
    }

    const picked: Array<{ msg: HistoryMessage; offset: number }> = []
    let lastProcessedOffset: number | undefined
    let stoppedEarly = false
    for await (const { offset, line } of iterateLinesBackward(handle, endOffset)) {
      lastProcessedOffset = offset
      const raw = line.toString('utf8').trim()
      if (!raw.startsWith('{')) continue
      let obj: Record<string, unknown>
      try {
        obj = JSON.parse(raw) as Record<string, unknown>
      } catch {
        continue
      }
      if (isCompactBoundaryEntry(obj)) {
        boundarySeenAfter = true
        if (lastBoundaryOffset == null || offset > lastBoundaryOffset) lastBoundaryOffset = offset
      }
      if (obj.isSidechain) continue
      const msg = entryToHistoryMessage(obj)
      if (!msg) continue
      const selectable = msg.role !== 'user' || isSelectableRewindTarget(obj)
      msg.rewindable = !boundarySeenAfter && selectable
      picked.push({ msg, offset })
      if (picked.length >= limit + 1) {
        stoppedEarly = true
        break
      }
    }

    if (lastBoundaryOffset != null) {
      boundaryCache.set(path, st.mtimeMs, st.size, { lastBoundaryOffset })
    } else if (noBoundaryAbove) {
      const low = stoppedEarly ? (lastProcessedOffset ?? endOffset) : 0
      const nextClean = cleanAboveOffset != null ? Math.min(cleanAboveOffset, low) : low
      boundaryCache.set(path, st.mtimeMs, st.size, { cleanAboveOffset: nextClean })
    } else if (cleanAboveOffset != null) {
      boundaryCache.set(path, st.mtimeMs, st.size, { cleanAboveOffset })
    }

    const hasMore = picked.length > limit
    const windowRev = picked.slice(0, limit)
    const messages = windowRev.map((item) => item.msg).reverse()
    const nextBefore = hasMore && windowRev.length > 0 ? windowRev[windowRev.length - 1]!.offset : undefined
    return nextBefore == null
      ? { messages, fileBytes, hasMore }
      : { messages, fileBytes, hasMore, nextBefore }
  } finally {
    await handle.close().catch(() => {})
  }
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
