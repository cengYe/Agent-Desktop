/**
 * Agent-Desktop
 *
 * Standalone desktop web shell for the existing Anyplane service.
 * It never edits Anyplane's installation or configuration: it reads the local token,
 * proxies /api and /ws to the running service, and serves the desktop UI on its own port.
 */
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, extname, join, normalize, resolve, sep } from 'node:path'
import { spawn, spawnSync } from 'node:child_process'

const DESK_HOST = process.env.AGENT_DESKTOP_HOST || '127.0.0.1'
const DESK_PORT = Number(process.env.AGENT_DESKTOP_PORT || 7481)
const PUBLIC_DIR = resolve(import.meta.dir, 'public')
const DESK_VERSION = '1.0.4'
const ADAPTER_FOR = 'anyplane 0.3.x'

interface AnyplaneConfig {
  port?: number
  authToken?: string
}

function readAnyplaneConfig(): AnyplaneConfig {
  const candidates = [
    process.env.ANYPLANE_CONFIG_FILE,
    join(process.cwd(), 'anyplane.config.json'),
    join(homedir(), '.anyplane', 'config.json'),
  ].filter(Boolean) as string[]
  for (const file of candidates) {
    if (!existsSync(file)) continue
    try {
      return JSON.parse(readFileSync(file, 'utf8')) as AnyplaneConfig
    } catch {
      return {}
    }
  }
  return {}
}

const anyplaneConfig = readAnyplaneConfig()
const BACKEND_URL = (process.env.ANYPLANE_URL || `http://127.0.0.1:${anyplaneConfig.port || 7480}`).replace(/\/+$/, '')
const AUTH_TOKEN = process.env.ANYPLANE_TOKEN || anyplaneConfig.authToken || ''

function authHeaders(initial?: HeadersInit): Headers {
  const headers = new Headers(initial)
  if (AUTH_TOKEN) headers.set('authorization', `Bearer ${AUTH_TOKEN}`)
  return headers
}

async function backendReady(): Promise<boolean> {
  try {
    const res = await fetch(`${BACKEND_URL}/api/config`, {
      headers: authHeaders(),
      signal: AbortSignal.timeout(1800),
    })
    return res.ok
  } catch {
    return false
  }
}

function findAnyplaneCommand(): string | null {
  const names = process.platform === 'win32'
    ? ['anyplane.cmd', 'anyplane.exe', 'anyplane.ps1']
    : ['anyplane']
  const known = process.platform === 'win32'
    ? [
        join(import.meta.dir, 'node_modules', '.bin', 'anyplane.cmd'),
        join(homedir(), 'AppData', 'Roaming', 'npm', 'anyplane.cmd'),
        join(homedir(), '.bun', 'bin', 'anyplane.exe'),
      ]
    : [
        join(import.meta.dir, 'node_modules', '.bin', 'anyplane'),
        join(homedir(), '.bun', 'bin', 'anyplane'),
        '/usr/local/bin/anyplane',
      ]
  for (const candidate of known) if (existsSync(candidate)) return candidate
  for (const directory of (process.env.PATH || '').split(delimiter)) {
    if (!directory) continue
    for (const name of names) {
      const candidate = join(directory, name)
      if (existsSync(candidate)) return candidate
    }
  }
  return null
}

let autostartedAnyplanePid: number | null = null

/** Start the original Anyplane CLI only when no service is already reachable. */
function startAnyplaneIfNeeded(): boolean {
  if (process.env.AGENT_DESKTOP_NO_AUTOSTART === '1') return false
  const command = findAnyplaneCommand()
  if (!command) return false
  try {
    const child = spawn(command, ['--no-open'], {
      cwd: homedir(),
      detached: true,
      windowsHide: true,
      stdio: 'ignore',
      shell: process.platform === 'win32',
      env: { ...process.env, ANYPLANE_NO_OPEN: '1' },
    })
    child.unref()
    autostartedAnyplanePid = child.pid ?? null
    return true
  } catch (error) {
    console.warn('[agent-desktop] Anyplane autostart skipped:', error instanceof Error ? error.message : error)
    return false
  }
}

/** Stop Anyplane on exit only when this server started it itself. */
function stopAutostartedAnyplane(): void {
  const pid = autostartedAnyplanePid
  autostartedAnyplanePid = null
  if (!pid) return
  try {
    if (process.platform === 'win32') {
      spawnSync('taskkill.exe', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' })
    } else {
      process.kill(pid, 'SIGTERM')
    }
  } catch {}
}

async function waitForBackend(timeoutMs = 15_000): Promise<boolean> {
  if (await backendReady()) return true
  if (!startAnyplaneIfNeeded()) return false
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 350))
    if (await backendReady()) return true
  }
  return false
}

function openDesktopWindow(url: string): void {
  try {
    if (process.platform === 'win32') {
      const edgeCandidates = [
        join(process.env['ProgramFiles(x86)'] || '', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
        join(process.env.ProgramFiles || '', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
        join(process.env.LOCALAPPDATA || '', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      ]
      const edge = edgeCandidates.find((candidate) => candidate && existsSync(candidate))
      if (edge) {
        const profile = join(process.env.LOCALAPPDATA || homedir(), 'AgentDesktop', 'EdgeProfile')
        const child = spawn(edge, [
          `--app=${url}`,
          '--window-size=1440,930',
          `--user-data-dir=${profile}`,
          '--no-first-run',
          '--disable-features=msEdgeFirstRunExperience',
        ], { detached: true, stdio: 'ignore', windowsHide: false })
        child.unref()
        return
      }
    }
    const command = process.platform === 'darwin' ? 'open' : 'xdg-open'
    const child = spawn(command, [url], { detached: true, stdio: 'ignore' })
    child.unref()
  } catch (error) {
    console.warn('[agent-desktop] Could not open a desktop window:', error instanceof Error ? error.message : error)
  }
}

function backendWebSocketUrl(pathnameWithSearch: string): string {
  const base = new URL(BACKEND_URL)
  const protocol = base.protocol === 'https:' ? 'wss:' : 'ws:'
  const wsUrl = new URL(pathnameWithSearch, `${protocol}//${base.host}`)
  if (AUTH_TOKEN) wsUrl.searchParams.set('token', AUTH_TOKEN)
  return wsUrl.toString()
}

async function proxyApi(req: Request, url: URL): Promise<Response> {
  const headers = authHeaders(req.headers)
  headers.delete('host')
  headers.delete('connection')
  headers.delete('content-length')
  let body: BodyInit | undefined
  if (req.method !== 'GET' && req.method !== 'HEAD') body = await req.arrayBuffer()
  try {
    const upstream = await fetch(`${BACKEND_URL}${url.pathname}${url.search}`, {
      method: req.method,
      headers,
      body,
      redirect: 'manual',
    })
    const outHeaders = new Headers(upstream.headers)
    outHeaders.delete('content-encoding')
    outHeaders.delete('content-length')
    outHeaders.delete('transfer-encoding')
    outHeaders.set('cache-control', 'no-store')
    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: outHeaders,
    })
  } catch (error) {
    return Response.json(
      {
        error: 'Anyplane 服务暂时不可用',
        detail: error instanceof Error ? error.message : String(error),
      },
      { status: 503 },
    )
  }
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
}

function staticResponse(url: URL): Response {
  const requested = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)
  const file = resolve(PUBLIC_DIR, `.${normalize(requested)}`)
  const inside = file === PUBLIC_DIR || file.startsWith(`${PUBLIC_DIR}${sep}`)
  const target = inside && existsSync(file) ? file : join(PUBLIC_DIR, 'index.html')
  if (!existsSync(target)) return new Response('UI assets not found', { status: 404 })
  const data = readFileSync(target)
  const headers = new Headers({
    'content-type': MIME[extname(target).toLowerCase()] || 'application/octet-stream',
    'cache-control': 'no-cache',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
  })
  if (target.endsWith('index.html')) {
    headers.set(
      'content-security-policy',
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' ws: wss:; font-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    )
  }
  return new Response(data, { headers })
}

interface WSData {
  upstreamUrl: string
  upstream?: WebSocket
  queue: Array<string | Uint8Array>
}

function sendToBrowser(ws: { send(data: string | Uint8Array): unknown }, data: unknown): void {
  try {
    if (typeof data === 'string') ws.send(data)
    else if (data instanceof ArrayBuffer) ws.send(new Uint8Array(data))
    else if (ArrayBuffer.isView(data)) ws.send(new Uint8Array(data.buffer, data.byteOffset, data.byteLength))
  } catch {
    // Browser socket may already be closed; close handler tears down upstream.
  }
}

const ready = await waitForBackend()
if (!ready) {
  console.warn(`[agent-desktop] Anyplane is not reachable at ${BACKEND_URL}; proxy will return 503 until it starts.`)
  const command = findAnyplaneCommand()
  if (!command) {
    console.warn('[agent-desktop] Anyplane CLI was not found. Install it with: npm install -g anyplane')
  } else if (process.env.AGENT_DESKTOP_NO_AUTOSTART !== '1') {
    console.warn(`[agent-desktop] Tried Anyplane at ${command}. Check port 7480 or start Anyplane manually.`)
  }
}

const server = Bun.serve<WSData>({
  port: DESK_PORT,
  hostname: DESK_HOST,
  async fetch(req, srv) {
    const url = new URL(req.url)

    if (url.pathname === '/__desk/health') {
      return Response.json({
        ok: true,
        deskVersion: DESK_VERSION,
        adapterFor: ADAPTER_FOR,
        backend: BACKEND_URL,
        backendReady: await backendReady(),
      })
    }

    if (url.pathname.startsWith('/api/')) return proxyApi(req, url)

    if (url.pathname.startsWith('/ws/')) {
      const upgraded = srv.upgrade(req, {
        data: {
          upstreamUrl: backendWebSocketUrl(`${url.pathname}${url.search}`),
          queue: [],
        },
      })
      if (upgraded) return undefined
      return new Response('WebSocket upgrade failed', { status: 400 })
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return new Response('Method not allowed', { status: 405 })
    }
    return staticResponse(url)
  },
  websocket: {
    open(ws) {
      const upstream = new WebSocket(ws.data.upstreamUrl)
      upstream.binaryType = 'arraybuffer'
      ws.data.upstream = upstream
      upstream.onopen = () => {
        for (const item of ws.data.queue.splice(0)) {
          try {
            upstream.send(item)
          } catch {
            // A close event will tear down both ends.
          }
        }
      }
      upstream.onmessage = (event) => sendToBrowser(ws, event.data)
      upstream.onerror = () => {
        try {
          ws.close(1011, 'Anyplane upstream error')
        } catch {}
      }
      upstream.onclose = () => {
        try {
          ws.close()
        } catch {}
      }
    },
    message(ws, message) {
      const data = typeof message === 'string' ? message : new Uint8Array(message)
      const upstream = ws.data.upstream
      if (upstream?.readyState === WebSocket.OPEN) {
        upstream.send(data)
      } else {
        // Bound the pre-connect buffer to prevent an unbounded queue.
        if (ws.data.queue.length < 64) ws.data.queue.push(data)
      }
    },
    close(ws) {
      const upstream = ws.data.upstream
      if (!upstream) return
      try {
        if (upstream.readyState === WebSocket.OPEN || upstream.readyState === WebSocket.CONNECTING) {
          upstream.close()
        }
      } catch {}
      ws.data.upstream = undefined
    },
  },
})

console.log(`[agent-desktop] Desktop console: http://localhost:${server.port}/`)
console.log(`[agent-desktop] Reusing Anyplane at ${BACKEND_URL} (unchanged)`)
console.log(`[agent-desktop] UI adapter target: ${ADAPTER_FOR}`)
if (!['127.0.0.1', 'localhost', '::1'].includes(DESK_HOST)) {
  console.warn('[agent-desktop] Non-loopback host enabled. Agent-Desktop has no user accounts; use it only on a trusted network or behind your own authenticated reverse proxy.')
}
if (process.env.AGENT_DESKTOP_OPEN === '1' && !process.argv.includes('--no-open')) {
  setTimeout(() => openDesktopWindow(`http://localhost:${server.port}/`), 300)
}

function shutdown(): void {
  stopAutostartedAnyplane()
  try {
    server.stop(true)
  } catch {}
  process.exit(0)
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
