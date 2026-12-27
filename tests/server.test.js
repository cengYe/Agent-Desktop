import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { join } from 'node:path'

const ROOT = join(import.meta.dir, '..')
const AUTH_TOKEN = 'desk-test-token'
const DESK_PORT = 17581
const BASE = `http://127.0.0.1:${DESK_PORT}`

let backend
let child

async function waitForHealth(timeoutMs = 10_000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${BASE}/__desk/health`)
      if (response.ok) return await response.json()
    } catch {}
    await Bun.sleep(100)
  }
  throw new Error('desktop server did not become ready')
}

beforeAll(async () => {
  backend = Bun.serve({
    hostname: '127.0.0.1',
    port: 0,
    async fetch(req, srv) {
      const url = new URL(req.url)
      if (url.pathname.startsWith('/ws/')) {
        if (srv.upgrade(req, { data: { path: url.pathname } })) return undefined
        return new Response('upgrade failed', { status: 400 })
      }
      if (url.pathname === '/api/config') {
        if (req.headers.get('authorization') !== `Bearer ${AUTH_TOKEN}`) {
          return Response.json({ error: 'unauthorized' }, { status: 401 })
        }
        return Response.json({ permissionModes: ['default'], injected: true })
      }
      if (url.pathname === '/api/echo-post' && req.method === 'POST') {
        return Response.json({
          auth: req.headers.get('authorization'),
          body: await req.json(),
        })
      }
      return Response.json({ error: 'not found' }, { status: 404 })
    },
    websocket: {
      open() {},
      message(ws, message) {
        ws.send(`echo:${message}`)
      },
    },
  })

  const env = {
    ...process.env,
    AGENT_DESKTOP_PORT: String(DESK_PORT),
    AGENT_DESKTOP_HOST: '127.0.0.1',
    ANYPLANE_URL: `http://127.0.0.1:${backend.port}`,
    ANYPLANE_TOKEN: AUTH_TOKEN,
    AGENT_DESKTOP_NO_AUTOSTART: '1',
  }
  child = Bun.spawn(['bun', 'run', join(ROOT, 'server.ts')], {
    cwd: ROOT,
    env,
    stdout: 'ignore',
    stderr: 'ignore',
  })
})

afterAll(() => {
  try {
    child?.kill()
  } catch {}
  try {
    backend?.stop(true)
  } catch {}
})

describe('standalone desktop proxy', () => {
  test('reports health and adapter version without exposing the token', async () => {
    const health = await waitForHealth()
    expect(health.ok).toBe(true)
    expect(health.adapterFor).toBe('anyplane 0.3.x')
    expect(JSON.stringify(health)).not.toContain(AUTH_TOKEN)
  })

  test('proxies GET and injects the Anyplane bearer token server-side', async () => {
    const response = await fetch(`${BASE}/api/config`)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ permissionModes: ['default'], injected: true })
    expect(response.headers.get('cache-control')).toBe('no-store')
  })

  test('proxies JSON POST bodies', async () => {
    const response = await fetch(`${BASE}/api/echo-post`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ hello: 'world' }),
    })
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      auth: `Bearer ${AUTH_TOKEN}`,
      body: { hello: 'world' },
    })
  })

  test('serves the desktop shell with CSP and never leaks server source', async () => {
    const response = await fetch(`${BASE}/`)
    const html = await response.text()
    expect(response.status).toBe(200)
    expect(html).toContain('Agent-Desktop')
    expect(response.headers.get('content-security-policy')).toContain("object-src 'none'")
    expect(response.headers.get('cache-control')).toBe('no-cache')

    const styles = await fetch(`${BASE}/styles.css`)
    expect(styles.status).toBe(200)
    expect(styles.headers.get('cache-control')).toBe('no-cache')

    const traversal = await fetch(`${BASE}/%2e%2e/server.ts`)
    const traversalBody = await traversal.text()
    expect(traversalBody).not.toContain('Bun.serve')
    expect(traversalBody).toContain('Agent-Desktop')
  })

  test('proxies WebSocket messages to and from Anyplane', async () => {
    const result = await new Promise((resolve, reject) => {
      const socket = new WebSocket(`ws://127.0.0.1:${DESK_PORT}/ws/sessions/test-key`)
      const timer = setTimeout(() => {
        socket.close()
        reject(new Error('websocket proxy timeout'))
      }, 5000)
      socket.onopen = () => socket.send('ping')
      socket.onmessage = (event) => {
        clearTimeout(timer)
        socket.close()
        resolve(event.data)
      }
      socket.onerror = () => {
        clearTimeout(timer)
        reject(new Error('websocket proxy error'))
      }
    })
    expect(result).toBe('echo:ping')
  })
})
