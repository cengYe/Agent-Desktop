// Codex disk discovery via rollout files (adapted from Anyplane, MIT).

import { readFileSync, readdirSync, statSync, type Dirent } from 'node:fs'
import { join } from 'node:path'

export interface DiskThreadRow {
  id: string
  preview?: string
  cwd?: string
  updatedAt: number
  createdAt?: number
  name?: string
}

const SESSIONS_DIR = 'sessions'
const ARCHIVED_DIR = 'archived_sessions'
const SESSION_INDEX = 'session_index.jsonl'
const ROLLOUT_PREFIX = 'rollout-'
const ROLLOUT_SUFFIX = '.jsonl'
const INCLUDED_SOURCES = new Set(['cli', 'vscode', 'exec', 'mcp'])
const HEAD_LINES = 210
const HEAD_BYTES = 1024 * 1024
const PREVIEW_MAX = 200
const SCAN_LIMIT = 300

function stripUserMessagePrefix(text: string): string {
  const MARKER = '## My request for Codex:'
  const idx = text.indexOf(MARKER)
  return (idx >= 0 ? text.slice(MARKER.length + idx) : text).trim()
}

interface HeadParse {
  id?: string
  cwd?: string
  createdAt?: number
  source?: string
  preview?: string
  sawSessionMeta: boolean
}

export function parseRolloutHead(text: string): HeadParse {
  const out: HeadParse = { sawSessionMeta: false }
  const lines = text.split('\n', HEAD_LINES)
  for (const line of lines) {
    if (!line) continue
    let msg: { type?: string; payload?: Record<string, unknown> }
    try {
      msg = JSON.parse(line)
    } catch {
      continue
    }
    if (msg.type === 'session_meta') {
      if (out.sawSessionMeta) continue
      const p = msg.payload ?? {}
      if (typeof p.id === 'string') {
        out.id = p.id
        out.sawSessionMeta = true
      }
      if (typeof p.cwd === 'string') out.cwd = p.cwd
      const ts = typeof p.timestamp === 'string' ? Date.parse(p.timestamp) : NaN
      if (Number.isFinite(ts)) out.createdAt = ts / 1000
      if (typeof p.source === 'string') out.source = p.source
      continue
    }
    if (msg.type !== 'event_msg' || out.preview) continue
    const p = msg.payload ?? {}
    if (p.type === 'item_completed') {
      const item = p.item as { type?: string; content?: Array<{ type?: string; text?: string }> } | undefined
      if (item?.type === 'UserMessage' && Array.isArray(item.content)) {
        const text = stripUserMessagePrefix(item.content.map((c) => c?.text ?? '').join(''))
        if (text) out.preview = text.slice(0, PREVIEW_MAX)
        else if (item.content.some((c) => c && c.type !== 'text')) out.preview = '[Image]'
      }
    } else if (p.type === 'user_message') {
      const text = typeof p.message === 'string' ? stripUserMessagePrefix(p.message) : ''
      if (text) out.preview = text.slice(0, PREVIEW_MAX)
      else if (Array.isArray(p.images) && p.images.length > 0) out.preview = '[Image]'
      else if (Array.isArray(p.audio) && p.audio.length > 0) out.preview = '[Audio]'
    } else if (p.type === 'thread_goal_updated') {
      const objective = (p.goal as { objective?: unknown } | undefined)?.objective
      if (typeof objective === 'string' && objective.trim()) out.preview = objective.trim().slice(0, PREVIEW_MAX)
    }
  }
  return out
}

function parseSessionIndex(text: string): Map<string, string> {
  const names = new Map<string, string>()
  for (const line of text.split('\n')) {
    if (!line) continue
    try {
      const j = JSON.parse(line) as { id?: unknown; thread_name?: unknown }
      if (typeof j.id === 'string' && typeof j.thread_name === 'string' && j.thread_name.trim()) {
        names.set(j.id, j.thread_name)
      }
    } catch {}
  }
  return names
}

interface CacheEntry {
  mtimeMs: number
  size: number
  row: DiskThreadRow | null
  sawSessionMeta: boolean
}

const fileCache = new Map<string, CacheEntry>()
let indexCache: { mtimeMs: number; size: number; names: Map<string, string> } | undefined

function loadNames(home: string): Map<string, string> {
  const path = join(home, SESSION_INDEX)
  try {
    const st = statSync(path)
    if (indexCache && indexCache.mtimeMs === st.mtimeMs && indexCache.size === st.size) return indexCache.names
    const names = parseSessionIndex(readFileSync(path, 'utf8'))
    indexCache = { mtimeMs: st.mtimeMs, size: st.size, names }
    return names
  } catch {
    return new Map()
  }
}

function collectRolloutFiles(root: string): Array<{ path: string; mtimeMs: number }> {
  const files: Array<{ path: string; mtimeMs: number }> = []
  const walk = (dir: string, depth: number): void => {
    if (depth > 4) return
    let entries: Dirent[]
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const e of entries) {
      const p = join(dir, e.name)
      if (e.isDirectory()) walk(p, depth + 1)
      else if (e.isFile() && e.name.startsWith(ROLLOUT_PREFIX) && e.name.endsWith(ROLLOUT_SUFFIX)) {
        try {
          files.push({ path: p, mtimeMs: statSync(p).mtimeMs })
        } catch {}
      }
    }
  }
  walk(root, 0)
  files.sort((a, b) => b.mtimeMs - a.mtimeMs)
  return files
}

function mergeRowInto(byId: Map<string, DiskThreadRow>, row: DiskThreadRow): void {
  const existing = byId.get(row.id)
  if (!existing) {
    byId.set(row.id, { ...row })
    return
  }
  if (!existing.preview && row.preview) existing.preview = row.preview
  if (row.createdAt && (!existing.createdAt || row.createdAt < existing.createdAt)) existing.createdAt = row.createdAt
}

export async function listThreadsFromDisk(home: string, opts: { archived?: boolean; limit?: number } = {}): Promise<DiskThreadRow[]> {
  const limit = opts.limit ?? SCAN_LIMIT
  const root = join(home, opts.archived ? ARCHIVED_DIR : SESSIONS_DIR)
  const files = collectRolloutFiles(root)
  if (files.length === 0) return []
  const names = loadNames(home)
  const byId = new Map<string, DiskThreadRow>()
  for (let i = 0; i < files.length; i += 8) {
    const chunk = files.slice(i, i + 8)
    await Promise.all(
      chunk.map(async (f) => {
        let st
        try {
          st = statSync(f.path)
        } catch {
          fileCache.delete(f.path)
          return
        }
        let hit = fileCache.get(f.path)
        if (hit && hit.mtimeMs === st.mtimeMs && hit.size === st.size) {
          if (hit.row) {
            const name = names.get(hit.row.id)
            if (name !== hit.row.name) hit.row = { ...hit.row, name }
            mergeRowInto(byId, hit.row)
          }
          return
        }
        try {
          const raw = await Bun.file(f.path).slice(0, HEAD_BYTES).text()
          const lastNl = raw.lastIndexOf('\n')
          const parsed = parseRolloutHead(lastNl > 0 ? raw.slice(0, lastNl) : raw)
          if (!parsed.sawSessionMeta || !parsed.id || !parsed.preview || !INCLUDED_SOURCES.has(parsed.source ?? '')) {
            hit = { mtimeMs: st.mtimeMs, size: st.size, row: null, sawSessionMeta: parsed.sawSessionMeta }
            fileCache.set(f.path, hit)
            return
          }
          const row: DiskThreadRow = {
            id: parsed.id,
            cwd: parsed.cwd,
            createdAt: parsed.createdAt,
            updatedAt: st.mtimeMs / 1000,
            preview: parsed.preview,
            name: names.get(parsed.id),
          }
          hit = { mtimeMs: st.mtimeMs, size: st.size, row, sawSessionMeta: true }
          fileCache.set(f.path, hit)
          mergeRowInto(byId, row)
        } catch {}
      }),
    )
    if (byId.size >= limit) break
  }
  return [...byId.values()].slice(0, limit)
}
