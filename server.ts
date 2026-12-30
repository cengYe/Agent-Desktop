/**
 * Agent-Desktop
 *
 * Local-only desktop web console for installed Claude Code and Codex CLIs.
 * Everything runs in this single Bun process: no Anyplane service, no external proxy,
 * no separate token, no new runtime npm packages.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { homedir } from 'node:os'
import { extname, join, normalize, resolve, sep } from 'node:path'
import { spawn } from 'node:child_process'
import { disposeEngine, handleApi, wsClose, wsMessage, wsOpen, type WSData } from './server/engine'

const DESK_HOST = process.env.AGENT_DESKTOP_HOST || '127.0.0.1'
const DESK_PORT = Number(process.env.AGENT_DESKTOP_PORT || 7481)
const PUBLIC_DIR = resolve(import.meta.dir, 'public')
const DESK_VERSION = '1.1.0'
const ADAPTER_FOR = 'local engine (claude + codex)'

function computeServerCodeStamp(): string {
  try {
    const root = import.meta.dir
    const relative = ['server.ts']
    try {
      for (const name of readdirSync(join(root, 'server')).filter((f) => f.endsWith('.ts')).sort()) {
        relative.push(`server/${name}`)
      }
    } catch {}
    const hash = createHash('sha256')
    for (const rel of relative) {
      hash.update(`${rel}\n`)
      try {
        hash.update(readFileSync(join(root, rel)))
      } catch {}
    }
    return hash.digest('hex')
  } catch {
    return ''
  }
}

const SERVER_CODE_STAMP = computeServerCodeStamp()

function openDesktopWindow(url: string): void {
  try {
    if (process.platform === 'win32') {
      const nativeHost = join(import.meta.dir, 'desktop', 'AgentDesktop.exe')
      if (process.env.AGENT_DESKTOP_EDGE !== '1' && existsSync(nativeHost)) {
        const child = spawn(nativeHost, [url], { detached: true, stdio: 'ignore', windowsHide: false })
        child.on('error', () => openEdgeWindow(url))
        child.unref()
        return
      }
      openEdgeWindow(url)
      return
    }
    const command = process.platform === 'darwin' ? 'open' : 'xdg-open'
    const child = spawn(command, [url], { detached: true, stdio: 'ignore' })
    child.unref()
  } catch (error) {
    console.warn('[agent-desktop] Could not open a desktop window:', error instanceof Error ? error.message : error)
  }
}

function openEdgeWindow(url: string): void {
  const edgeCandidates = [
    join(process.env['ProgramFiles(x86)'] || '', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    join(process.env.ProgramFiles || '', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    join(process.env.LOCALAPPDATA || '', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
  ]
  const edge = edgeCandidates.find((candidate) => candidate && existsSync(candidate))
  if (!edge) {
    console.warn('[agent-desktop] Native host and Edge were not found; open', url, 'in a browser.')
    return
  }
  const profile = join(process.env.LOCALAPPDATA || homedir(), 'AgentDesktop', 'EdgeProfile')
  const child = spawn(edge, [
    `--app=${url}`,
    '--window-size=1440,930',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--disable-features=msEdgeFirstRunExperience',
  ], { detached: true, stdio: 'ignore', windowsHide: false })
  child.unref()
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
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
        backend: 'local',
        backendReady: true,
        codeStamp: SERVER_CODE_STAMP,
      })
    }

    if (url.pathname.startsWith('/api/')) {
      const res = await handleApi(req, url)
      if (res) return res
      return Response.json({ error: 'not found' }, { status: 404 })
    }

    if (url.pathname.startsWith('/ws/sessions/')) {
      let key: string
      try {
        key = decodeURIComponent(url.pathname.slice('/ws/sessions/'.length))
      } catch {
        return Response.json({ error: 'bad session key encoding' }, { status: 400 })
      }
      const upgraded = srv.upgrade(req, { data: { key } })
      if (upgraded) return undefined
      return new Response('WebSocket upgrade failed', { status: 400 })
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return new Response('Method not allowed', { status: 405 })
    }
    return staticResponse(url)
  },
  websocket: {
    open: wsOpen,
    message: wsMessage,
    close: wsClose,
    maxPayloadLength: 64 * 1024 * 1024,
  },
})

console.log(`[agent-desktop] Desktop console: http://localhost:${server.port}/`)
console.log(`[agent-desktop] Embedded local engine: ${ADAPTER_FOR}`)
if (!['127.0.0.1', 'localhost', '::1'].includes(DESK_HOST)) {
  console.warn('[agent-desktop] Non-loopback host enabled. Agent-Desktop has no user accounts; use it only on a trusted network or behind your own authenticated reverse proxy.')
}
if (process.env.AGENT_DESKTOP_OPEN === '1' && !process.argv.includes('--no-open')) {
  setTimeout(() => openDesktopWindow(`http://localhost:${server.port}/`), 300)
}

let shuttingDown = false
function shutdown(): void {
  if (shuttingDown) return
  shuttingDown = true
  disposeEngine()
  try {
    server.stop(true)
  } catch {}
  process.exit(0)
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
process.on('exit', () => {
  if (!shuttingDown) disposeEngine()
})
