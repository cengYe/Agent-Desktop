// JSON-RPC 2.0 over stdio client for `codex app-server --stdio` (adapted from Anyplane, MIT).

import { spawn, type Subprocess } from 'bun'
import { childEnv, pumpLines, resolveCodexCommand, warn } from './util'

export interface RpcNotification {
  method: string
  params?: unknown
}

export interface RpcServerRequest {
  id: number | string
  method: string
  params?: unknown
}

export class RpcError extends Error {
  constructor(
    public code: number,
    message: string,
  ) {
    super(`${code}: ${message}`)
    this.name = 'RpcError'
  }
}

const OVERLOADED_CODE = -32001

interface PendingEntry {
  resolve: (r: unknown) => void
  reject: (e: Error) => void
  method: string
  retries: number
  params: unknown
  timer?: ReturnType<typeof setTimeout>
}

export class RpcClient {
  private nextId = 0
  private pending = new Map<number, PendingEntry>()
  private dead = false

  onNotification?: (n: RpcNotification) => void
  onServerRequest?: (r: RpcServerRequest) => void
  onExit?: (code: number) => void

  private constructor(private proc: Subprocess) {
    void pumpLines(
      proc.stdout as ReadableStream<Uint8Array>,
      (line) => this.handleLine(line),
      (e) => warn('[codex-rpc] stdout 读取异常:', e),
    )
    void (async () => {
      try {
        const stderrText = await new Response(proc.stderr as ReadableStream<Uint8Array>).text()
        if (stderrText.trim()) warn('[codex-rpc] stderr:', stderrText.trim().slice(0, 1500))
      } catch {}
    })()
    void proc.exited.then((code) => {
      this.dead = true
      const err = new Error(`codex app-server 已退出 (code=${code})`)
      for (const p of this.pending.values()) {
        if (p.timer) clearTimeout(p.timer)
        p.reject(err)
      }
      this.pending.clear()
      this.onExit?.(code)
    })
  }

  static spawn(argv: string[], opts: { cwd?: string; env?: Record<string, string | undefined> } = {}): RpcClient {
    const proc = spawn(argv, {
      cwd: opts.cwd,
      env: childEnv(opts.env),
      stdin: 'pipe',
      stdout: 'pipe',
      stderr: 'pipe',
    })
    return new RpcClient(proc)
  }

  get exited(): boolean {
    return this.dead
  }

  private write(msg: unknown): void {
    if (this.dead) throw new Error('codex app-server 未运行')
    const stdin = this.proc.stdin
    if (typeof stdin === 'number' || !stdin) throw new Error('stdin 不可用')
    stdin.write(JSON.stringify(msg) + '\n')
  }

  notify(method: string, params?: unknown): void {
    this.write({ method, params })
  }

  respond(id: number | string, result: unknown): void {
    this.write({ id, result })
  }

  request(method: string, params?: unknown, opts: { timeoutMs?: number; maxRetries?: number } = {}): Promise<unknown> {
    const id = ++this.nextId
    const timeoutMs = opts.timeoutMs ?? 30_000
    const maxRetries = opts.maxRetries ?? 4
    return new Promise((resolve, reject) => {
      const entry: PendingEntry = { resolve, reject, method, retries: 0, params }
      const arm = () => {
        entry.timer = setTimeout(() => {
          this.pending.delete(id)
          reject(new Error(`codex 请求 ${method} 超时`))
        }, timeoutMs)
      }
      entry.resolve = (r) => {
        if (entry.timer) clearTimeout(entry.timer)
        resolve(r)
      }
      entry.reject = (e) => {
        if (entry.timer) clearTimeout(entry.timer)
        if (e instanceof RpcError && e.code === OVERLOADED_CODE && entry.retries < maxRetries) {
          entry.retries++
          const delay = Math.min(200 * 2 ** entry.retries + Math.random() * 100, 3000)
          this.pending.set(id, entry)
          setTimeout(() => {
            if (this.dead) return
            try {
              this.write({ id, method, params: entry.params })
              arm()
            } catch (err) {
              this.pending.delete(id)
              reject(err instanceof Error ? err : new Error(String(err)))
            }
          }, delay)
          return
        }
        reject(e)
      }
      this.pending.set(id, entry)
      try {
        this.write({ id, method, params })
      } catch (e) {
        this.pending.delete(id)
        reject(e instanceof Error ? e : new Error(String(e)))
        return
      }
      arm()
    })
  }

  kill(): void {
    try {
      this.proc.kill()
    } catch {}
  }

  private handleLine(line: string): void {
    let msg: { id?: number | string; method?: string; params?: unknown; result?: unknown; error?: { code: number; message: string } }
    try {
      msg = JSON.parse(line)
    } catch {
      warn('[codex-rpc] 非 JSON 行:', line.slice(0, 200))
      return
    }
    if (msg.id !== undefined && msg.method === undefined) {
      const p = this.pending.get(Number(msg.id))
      if (p) {
        this.pending.delete(Number(msg.id))
        if (msg.error) p.reject(new RpcError(msg.error.code, msg.error.message))
        else p.resolve(msg.result)
      }
      return
    }
    if (msg.id !== undefined && msg.method) {
      this.onServerRequest?.({ id: msg.id, method: msg.method, params: msg.params })
      return
    }
    if (msg.method) this.onNotification?.({ method: msg.method, params: msg.params })
  }
}

export function spawnCodexAppServer(): RpcClient {
  return RpcClient.spawn([resolveCodexCommand(), 'app-server', '--stdio'])
}
