// Transcript tailer for sessions driven by an external CLI (adapted from Anyplane, MIT).

import { closeSync, existsSync, openSync, readSync, statSync, watch, type FSWatcher } from 'node:fs'
import { entryToHistoryMessage, isSelectableRewindTarget } from './claude-transcript'
import type { HistoryMessage } from './types'

export interface TailerEvents {
  onMessage: (msg: HistoryMessage) => void
  onReset: () => void
  onTick: () => void
}

const POLL_MS = 1500
const TICK_HEARTBEAT_MS = 30_000

export class TranscriptTailer {
  private offset: number
  private pending = Buffer.alloc(0)
  private watcher?: FSWatcher
  private pollTimer?: ReturnType<typeof setInterval>
  private debounce?: ReturnType<typeof setTimeout>
  private stopped = false
  private lastTickAt = 0
  private fileId: { dev: number; ino: number } | undefined

  constructor(
    private path: string,
    startOffset: number | undefined,
    private events: TailerEvents,
  ) {
    this.offset = startOffset ?? this.size()
    this.fileId = this.statId()
  }

  private statId(): { dev: number; ino: number } | undefined {
    try {
      const st = statSync(this.path)
      return { dev: st.dev, ino: st.ino }
    } catch {
      return undefined
    }
  }

  start(): void {
    this.ensureWatcher()
    this.pollTimer = setInterval(() => this.flush(), POLL_MS)
    this.flush()
  }

  stop(): void {
    this.stopped = true
    if (this.debounce) clearTimeout(this.debounce)
    if (this.pollTimer) clearInterval(this.pollTimer)
    this.watcher?.close()
    this.watcher = undefined
  }

  private size(): number {
    try {
      return statSync(this.path).size
    } catch {
      return 0
    }
  }

  private ensureWatcher(): void {
    if (this.watcher || this.stopped || !existsSync(this.path)) return
    try {
      this.watcher = watch(this.path, { persistent: false }, () => {
        if (this.debounce) clearTimeout(this.debounce)
        this.debounce = setTimeout(() => this.flush(), 60)
      })
      this.watcher.on('error', () => {
        this.watcher = undefined
      })
    } catch {
      this.watcher = undefined
    }
  }

  private flush(): void {
    if (this.stopped) return
    this.ensureWatcher()
    const size = this.size()
    const id = this.statId()
    if (size < this.offset || (id && this.fileId && (id.dev !== this.fileId.dev || id.ino !== this.fileId.ino))) {
      this.stop()
      this.events.onReset()
      return
    }
    if (id) this.fileId = id
    const grew = size > this.offset
    if (grew) {
      let fd = -1
      try {
        fd = openSync(this.path, 'r')
        const buf = Buffer.alloc(size - this.offset)
        readSync(fd, buf, 0, buf.length, this.offset)
        this.offset = size
        this.emitLines(buf)
      } catch {
        // retry next poll
      } finally {
        if (fd >= 0) {
          try {
            closeSync(fd)
          } catch {}
        }
      }
    }
    const now = Date.now()
    if (grew || now - this.lastTickAt >= TICK_HEARTBEAT_MS) {
      this.lastTickAt = now
      this.events.onTick()
    }
  }

  private emitLines(buf: Buffer): void {
    const data = this.pending.length ? Buffer.concat([this.pending, buf]) : buf
    const lastNl = data.lastIndexOf(0x0a)
    if (lastNl < 0) {
      this.pending = Buffer.from(data)
      return
    }
    this.pending = Buffer.from(data.subarray(lastNl + 1))
    for (const line of data.subarray(0, lastNl).toString('utf8').split('\n')) {
      const t = line.trim()
      if (!t.startsWith('{')) continue
      let obj: Record<string, unknown>
      try {
        obj = JSON.parse(t)
      } catch {
        continue
      }
      const msg = entryToHistoryMessage(obj)
      if (!msg) continue
      msg.rewindable = msg.role === 'user' ? isSelectableRewindTarget(obj) : true
      this.events.onMessage(msg)
    }
  }
}
