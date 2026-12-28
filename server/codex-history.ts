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
  items?: ThreadItem[]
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

function turnsToHistory(turns: HistoryTurn[]): HistoryMessage[] {
  const out: HistoryMessage[] = []
  for (const turn of turns) {
    out.push(...itemsToHistory(turn.items ?? [], typeof turn.id === 'string' ? turn.id : undefined))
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

export async function readHistoryForThread(rpcRequest: RpcRequestFn, threadId: string, ctx: ThreadMetaCache): Promise<HistoryMessage[]> {
  const mode = (await threadMeta(rpcRequest, threadId, ctx)).historyMode
  let msgs: HistoryMessage[]
  if (mode !== 'paginated') {
    msgs = turnsToHistory(await readLegacyTurns(rpcRequest, threadId))
  } else {
    try {
      msgs = turnsToHistory(await readPaginatedTurns(rpcRequest, threadId))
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
