// JSON-RPC 2.0 client for `codex app-server` (adapted from Anyplane, MIT).
// agent 模式保持原实现：自有 stdio 子进程 `codex app-server --stdio`。
// desktop 模式参考 Codex 桌面版：连接常驻的 `codex app-server --listen ws://127.0.0.1:<port>`。

import { spawn as spawnDetached, spawnSync } from 'node:child_process'
import { closeSync, openSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { spawn, type Subprocess } from 'bun'
import { DATA_DIR, childEnv, ensureDir, pumpLines, resolveCodexCommand, warn } from './util'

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

export type RpcChannel = RpcClient | WsRpcClient

abstract class BaseRpcClient {
  private nextId = 0
  private pending = new Map<number, PendingEntry>()
  protected dead = false

  onNotification?: (n: RpcNotification) => void
  onServerRequest?: (r: RpcServerRequest, channel: RpcChannel) => void
  onExit?: (code: number) => void

  get exited(): boolean {
    return this.dead
  }

  protected abstract write(msg: unknown): void
  abstract kill(): void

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

  protected failPending(err: Error, code: number): void {
    const wasDead = this.dead
    this.dead = true
    for (const p of this.pending.values()) {
      if (p.timer) clearTimeout(p.timer)
      p.reject(err)
    }
    this.pending.clear()
    if (!wasDead) this.onExit?.(code)
  }

  protected handleLine(line: string): void {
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
      this.onServerRequest?.({ id: msg.id, method: msg.method, params: msg.params }, this as unknown as RpcChannel)
      return
    }
    if (msg.method) this.onNotification?.({ method: msg.method, params: msg.params })
  }
}

export class RpcClient extends BaseRpcClient {
  private constructor(private proc: Subprocess) {
    super()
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
      this.failPending(new Error(`codex app-server 已退出 (code=${code})`), code)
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

  protected write(msg: unknown): void {
    if (this.dead) throw new Error('codex app-server 未运行')
    const stdin = this.proc.stdin
    if (typeof stdin === 'number' || !stdin) throw new Error('stdin 不可用')
    stdin.write(JSON.stringify(msg) + '\n')
  }

  kill(): void {
    try {
      this.proc.kill()
    } catch {}
  }
}

export class WsRpcClient extends BaseRpcClient {
  private constructor(
    private socket: WebSocket,
    private url: string,
  ) {
    super()
    socket.onmessage = (event) => {
      const data = typeof event.data === 'string' ? event.data : String(event.data)
      for (const line of data.split('\n')) {
        const trimmed = line.trim()
        if (trimmed) this.handleLine(trimmed)
      }
    }
    socket.onclose = () => {
      this.failPending(new Error(`codex app-server WebSocket 已断开 (${this.url})`), 1)
    }
    socket.onerror = () => {}
  }

  static connect(url: string, timeoutMs = 1200): Promise<WsRpcClient> {
    return new Promise((resolve, reject) => {
      let settled = false
      let socket: WebSocket
      try {
        socket = new WebSocket(url)
      } catch (e) {
        reject(e instanceof Error ? e : new Error(String(e)))
        return
      }
      const timer = setTimeout(() => {
        if (settled) return
        settled = true
        try {
          socket.close()
        } catch {}
        reject(new Error(`连接 codex app-server 超时 (${url})`))
      }, timeoutMs)
      socket.onopen = () => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        resolve(new WsRpcClient(socket, url))
      }
      socket.onerror = () => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        reject(new Error(`无法连接 codex app-server (${url})`))
      }
      socket.onclose = () => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        reject(new Error(`codex app-server 连接已关闭 (${url})`))
      }
    })
  }

  protected write(msg: unknown): void {
    if (this.dead) throw new Error('codex app-server 未运行')
    this.socket.send(JSON.stringify(msg))
  }

  kill(): void {
    if (this.dead) return
    this.failPending(new Error(`codex app-server WebSocket 已关闭 (${this.url})`), 1)
    try {
      this.socket.close()
    } catch {}
  }
}

export const CODEX_WS_PORT = Number(process.env.AGENT_DESKTOP_CODEX_WS_PORT || 7482)

export function codexDesktopUrl(port = CODEX_WS_PORT): string {
  return `ws://127.0.0.1:${port}`
}

export function spawnCodexAppServer(): RpcClient {
  return RpcClient.spawn([resolveCodexCommand(), 'app-server', '--stdio'])
}

function recordedPidAlive(pidPath: string): boolean {
  try {
    const pid = Number(readFileSync(pidPath, 'utf8').trim())
    if (!Number.isInteger(pid) || pid <= 0) return false
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

function killPidIfCodex(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0 || pid === process.pid) return false
  try {
    const tl = spawnSync('tasklist.exe', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], { encoding: 'utf8', windowsHide: true, timeout: 4000 })
    if (!/\bcodex\.exe\b/i.test(tl.stdout || '')) return false
    spawnSync('taskkill.exe', ['/PID', String(pid), '/T', '/F'], { encoding: 'utf8', windowsHide: true, timeout: 4000 })
    return true
  } catch {
    return false
  }
}

export function killCodexDesktopServer(port = CODEX_WS_PORT): void {
  if (process.platform !== 'win32') return
  const pidPath = join(DATA_DIR, 'logs', 'codex-app-server.pid')
  try {
    const pid = Number(readFileSync(pidPath, 'utf8').trim())
    if (killPidIfCodex(pid)) return
  } catch {}
  killLegacyDesktopServer(port)
}

function killLegacyDesktopServer(port: number): void {
  if (process.platform !== 'win32') return
  try {
    const out = spawnSync('netstat.exe', ['-ano', '-p', 'tcp'], { encoding: 'utf8', windowsHide: true, timeout: 4000 })
    const needle = `127.0.0.1:${port}`
    let pid = 0
    for (const line of (out.stdout || '').split(/\r?\n/)) {
      if (!line.includes(needle) || !/LISTENING/i.test(line)) continue
      const cols = line.trim().split(/\s+/)
      const candidate = Number(cols[cols.length - 1])
      if (candidate > 0) {
        pid = candidate
        break
      }
    }
    if (!pid) return
    killPidIfCodex(pid)
  } catch {}
}

/**
 * Codex 桌面协议传输：优先复用已在监听的 app-server，否则在隐藏控制台中启动
 * `codex app-server --listen ws://127.0.0.1:<port>`，使其独立于 Agent-Desktop 生命周期，
 * 同时让 Codex 的 shell 子进程继承隐藏控制台，避免执行命令时弹出终端窗口。
 */
export async function connectCodexDesktop(port = CODEX_WS_PORT): Promise<WsRpcClient> {
  const url = codexDesktopUrl(port)
  const logsDir = ensureDir(join(DATA_DIR, 'logs'))
  const pidPath = join(logsDir, 'codex-app-server.pid')
  const logPath = join(logsDir, 'codex-app-server.log')
  try {
    const existing = await WsRpcClient.connect(url, 800)
    if (process.platform !== 'win32' || recordedPidAlive(pidPath)) return existing
    // One-time migration: replace an older detached app-server that lacks a hidden console.
    existing.kill()
    killLegacyDesktopServer(port)
    await Bun.sleep(300)
  } catch {}
  let fd: number | undefined
  let childPid: number | undefined
  try {
    fd = openSync(logPath, 'a')
    const child = spawnDetached(resolveCodexCommand(), ['app-server', '--listen', url], {
      env: childEnv(),
      stdio: ['ignore', fd, fd],
      windowsHide: true,
    })
    childPid = child.pid
    child.unref()
  } catch (e) {
    warn('[codex-rpc] 启动 codex app-server --listen 失败:', e)
  } finally {
    if (fd !== undefined) {
      try {
        closeSync(fd)
      } catch {}
    }
  }
  if (childPid) {
    try {
      writeFileSync(pidPath, String(childPid), 'utf8')
    } catch {}
  }
  const deadline = Date.now() + 15_000
  let lastError: unknown
  while (Date.now() < deadline) {
    await Bun.sleep(250)
    try {
      return await WsRpcClient.connect(url, 800)
    } catch (e) {
      lastError = e
    }
  }
  throw new Error(`无法连接 codex app-server ${url}: ${lastError instanceof Error ? lastError.message : String(lastError ?? 'timeout')}`)
}

export async function connectCodexAppServer(mode: 'agent' | 'desktop'): Promise<RpcChannel> {
  return mode === 'desktop' ? connectCodexDesktop() : spawnCodexAppServer()
}
