// Codex history: paginated turns/items or legacy thread/read (adapted from Anyplane, MIT).

import { Glob } from 'bun'
import { join } from 'node:path'
import { RpcError } from './codex-rpc'
import { itemsToHistory, type ThreadItem } from './codex-translate'
import type { HistoryMessage } from './types'

export type RpcRequestFn = (method: string, params?: unknown, timeoutMs?: number) => Promise<unknown>

interface HistoryTurn {
  id?: string
  startedAt?: number | null
  completedAt?: number | null
  durationMs?: number | null
  duration_ms?: number | null
  items?: ThreadItem[]
}

interface RolloutTimeline {
  itemTimes: Map<string, number>
  turnStarts: Map<string, number>
  turnEnds: Map<string, number>
  turnUsage: Map<string, number>
}

export interface ThreadMetaCache {
  cache: Map<string, { historyMode?: string; cwd?: string }>
  home: string
}

export async function threadMeta(rpcRequest: RpcRequestFn, threadId: string, ctx: ThreadMetaCache) {
  const cached = ctx.cache.get(threadId)
  if (cached) return cached
  const res = (await rpcRequest('thread/read', { threadId, includeTurns: false }, 30_000)) as {
    thread?: { historyMode?: string; cwd?: string }
  }
  const meta = { historyMode: res.thread?.historyMode, cwd: res.thread?.cwd }
  ctx.cache.set(threadId, meta)
  return meta
}

async function readLegacyTurns(rpcRequest: RpcRequestFn, threadId: string): Promise<HistoryTurn[]> {
  const res = (await rpcRequest('thread/read', { threadId, includeTurns: true }, 60_000)) as {
    thread?: { turns?: HistoryTurn[] }
  }
  return res.thread?.turns ?? []
}

async function listTurnsMeta(rpcRequest: RpcRequestFn, threadId: string) {
  const turnsMeta: Array<{ id?: string; startedAt?: number | null; completedAt?: number | null }> = []
  let cursor: string | null | undefined
  do {
    const page = (await rpcRequest(
      'thread/turns/list',
      { threadId, limit: 100, sortDirection: 'asc', ...(cursor ? { cursor } : {}) },
      60_000,
    )) as {
      data?: Array<{ id?: string; startedAt?: number | null; completedAt?: number | null }>
      nextCursor?: string | null
    }
    turnsMeta.push(...(page.data ?? []))
    cursor = page.nextCursor ?? null
  } while (cursor)
  return turnsMeta
}

async function listItemsByTurn(rpcRequest: RpcRequestFn, threadId: string): Promise<Map<string, ThreadItem[]>> {
  const itemsByTurn = new Map<string, ThreadItem[]>()
  let cursor: string | null | undefined
  do {
    const page = (await rpcRequest(
      'thread/items/list',
      { threadId, limit: 500, ...(cursor ? { cursor } : {}) },
      60_000,
    )) as { data?: Array<{ turnId?: string; item?: ThreadItem }>; nextCursor?: string | null }
    for (const e of page.data ?? []) {
      if (!e.turnId || !e.item) continue
      const arr = itemsByTurn.get(e.turnId) ?? []
      arr.push(e.item)
      itemsByTurn.set(e.turnId, arr)
    }
    cursor = page.nextCursor ?? null
  } while (cursor)
  return itemsByTurn
}

async function readPaginatedTurns(rpcRequest: RpcRequestFn, threadId: string): Promise<HistoryTurn[]> {
  const [turnsMeta, itemsByTurn] = await Promise.all([listTurnsMeta(rpcRequest, threadId), listItemsByTurn(rpcRequest, threadId)])
  const seen = new Set<string>()
  const turns = turnsMeta.map((t) => {
    if (t.id) seen.add(t.id)
    return { ...t, items: t.id ? (itemsByTurn.get(t.id) ?? []) : [] }
  })
  for (const [turnId, items] of itemsByTurn) {
    if (!seen.has(turnId)) turns.push({ id: turnId, startedAt: null, completedAt: null, items })
  }
  return turns
}

function epochMs(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return undefined
  return value >= 1e12 ? value : value * 1000
}

function turnsToHistory(turns: HistoryTurn[], timeline: RolloutTimeline): HistoryMessage[] {
  const out: HistoryMessage[] = []
  for (const turn of turns) {
    const turnId = typeof turn.id === 'string' && turn.id ? turn.id : undefined
    const rpcStart = epochMs(turn.startedAt)
    const rpcEnd = epochMs(turn.completedAt)
    const durationMs = typeof turn.durationMs === 'number' ? turn.durationMs : turn.duration_ms
    const turnStartMs = (turnId ? timeline.turnStarts.get(turnId) : undefined) ?? rpcStart
    const turnEndMs = (turnId ? timeline.turnEnds.get(turnId) : undefined)
      ?? rpcEnd
      ?? (turnStartMs != null && typeof durationMs === 'number' && durationMs >= 0 ? turnStartMs + durationMs : undefined)
    const outputTokens = turnId ? timeline.turnUsage.get(turnId) : undefined
    const usage = outputTokens && outputTokens > 0 ? { outputTokens } : undefined
    out.push(...itemsToHistory(turn.items ?? [], turnId, {
      itemTimes: timeline.itemTimes,
      usage,
      usageKey: usage && turnId ? `codex-turn:${turnId}` : undefined,
      turnStartMs,
      turnEndMs,
    }))
  }
  return out
}

async function locateRollout(home: string, threadId: string) {
  for await (const p of new Glob(`sessions/**/rollout-*${threadId}.jsonl`).scan({ cwd: home, onlyFiles: true })) {
    return Bun.file(join(home, p))
  }
  return undefined
}

async function readLastCompactedSummary(home: string, threadId: string): Promise<string | undefined> {
  try {
    const f = await locateRollout(home, threadId)
    if (!f) return undefined
    const size = f.size
    let windowSize = 512 * 1024
    for (;;) {
      const text = await f.slice(Math.max(0, size - windowSize), size).text()
      const lines = text.split('\n')
      for (let i = lines.length - 1; i >= 0; i--) {
        const line = lines[i].trim()
        if (!line || !line.includes('compacted')) continue
        try {
          const rec = JSON.parse(line) as { type?: string; payload?: { message?: unknown } }
          if (rec.type !== 'compacted' || typeof rec.payload?.message !== 'string') continue
          let msg = rec.payload.message
          const prefix = 'Another language model started to solve this problem'
          if (msg.trimStart().startsWith(prefix)) {
            const suffix = 'assist with your own analysis:'
            const idx = msg.indexOf(suffix)
            if (idx >= 0) msg = msg.slice(idx + suffix.length).trimStart()
          }
          if (msg.trim()) return msg
        } catch {}
      }
      if (windowSize >= size) return undefined
      windowSize = Math.min(windowSize * 4, size)
    }
  } catch {
    return undefined
  }
}

async function readRolloutTimeline(home: string, threadId: string): Promise<RolloutTimeline> {
  const timeline: RolloutTimeline = {
    itemTimes: new Map(),
    turnStarts: new Map(),
    turnEnds: new Map(),
    turnUsage: new Map(),
  }
  try {
    const f = await locateRollout(home, threadId)
    if (!f) return timeline
    const handleLine = (line: string) => {
      const trimmed = line.trim()
      if (!trimmed) return
      let rec: { timestamp?: unknown; type?: string; payload?: Record<string, unknown> }
      try {
        rec = JSON.parse(trimmed)
      } catch {
        return
      }
      const payload = rec.payload && typeof rec.payload === 'object' ? rec.payload : {}
      const tsMs = typeof rec.timestamp === 'string' ? Date.parse(rec.timestamp) : NaN
      if (rec.type === 'event_msg') {
        const subtype = payload.type
        const turnId = typeof payload.turn_id === 'string' ? payload.turn_id : ''
        if (subtype === 'item_completed') {
          const item = payload.item as { id?: unknown } | undefined
          const id = typeof item?.id === 'string' ? item.id : ''
          const time = epochMs(payload.completed_at_ms) ?? epochMs(payload.started_at_ms) ?? (Number.isFinite(tsMs) ? tsMs : undefined)
          if (id && time != null) timeline.itemTimes.set(id, time)
        } else if (subtype === 'task_started' && turnId) {
          const start = epochMs(payload.started_at) ?? (Number.isFinite(tsMs) ? tsMs : undefined)
          if (start != null) timeline.turnStarts.set(turnId, start)
        } else if (subtype === 'task_complete' && turnId) {
          const start = epochMs(payload.started_at) ?? (Number.isFinite(tsMs) ? tsMs : undefined)
          if (start != null && !timeline.turnStarts.has(turnId)) timeline.turnStarts.set(turnId, start)
          const duration = typeof payload.duration_ms === 'number' && Number.isFinite(payload.duration_ms) ? payload.duration_ms : undefined
          const end = epochMs(payload.completed_at)
            ?? (Number.isFinite(tsMs) ? tsMs : undefined)
            ?? (start != null && duration != null ? start + duration : undefined)
          if (end != null) timeline.turnEnds.set(turnId, end)
        }
      } else if (rec.type === 'response_item') {
        const id = typeof payload.id === 'string' ? payload.id : ''
        if (id && Number.isFinite(tsMs) && !timeline.itemTimes.has(id)) timeline.itemTimes.set(id, tsMs)
      } else if (rec.type === 'token_usage_record') {
        const turnId = typeof payload.turn_id === 'string' ? payload.turn_id : ''
        const usage = payload.usage as Record<string, unknown> | undefined
        const output = Number(usage?.output_tokens ?? usage?.outputTokens ?? 0) || 0
        if (turnId && output > 0) timeline.turnUsage.set(turnId, (timeline.turnUsage.get(turnId) ?? 0) + output)
      }
    }
    const reader = f.stream().getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    for (;;) {
      const { done, value } = await reader.read()
      if (value) buffer += decoder.decode(value, { stream: !done })
      let index = buffer.indexOf('\n')
      while (index >= 0) {
        handleLine(buffer.slice(0, index))
        buffer = buffer.slice(index + 1)
        index = buffer.indexOf('\n')
      }
      if (done) {
        if (buffer.trim()) handleLine(buffer)
        break
      }
    }
  } catch {}
  return timeline
}

export async function readHistoryForThread(rpcRequest: RpcRequestFn, threadId: string, ctx: ThreadMetaCache): Promise<HistoryMessage[]> {
  const timelinePromise = readRolloutTimeline(ctx.home, threadId)
  const mode = (await threadMeta(rpcRequest, threadId, ctx)).historyMode
  let msgs: HistoryMessage[]
  if (mode !== 'paginated') {
    msgs = turnsToHistory(await readLegacyTurns(rpcRequest, threadId), await timelinePromise)
  } else {
    try {
      msgs = turnsToHistory(await readPaginatedTurns(rpcRequest, threadId), await timelinePromise)
    } catch (e) {
      if (!(e instanceof RpcError && (e.code === -32601 || e.code === -32603))) throw e
      let probe: Array<{ completedAt?: number | null }> | undefined
      try {
        probe = await listTurnsMeta(rpcRequest, threadId)
      } catch {
        probe = undefined
      }
      if (probe?.some((t) => t.completedAt != null)) throw e
      return []
    }
  }
  if (msgs.some((m) => m.subtype === 'compact_boundary')) {
    const summary = await readLastCompactedSummary(ctx.home, threadId)
    if (summary) {
      for (let i = msgs.length - 1; i >= 0; i--) {
        if (msgs[i].subtype === 'compact_boundary') {
          msgs[i] = { ...msgs[i], compactMeta: { ...(msgs[i].compactMeta ?? {}), summary } }
          break
        }
      }
    }
  }
  return msgs
}
