import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const ROOT = join(import.meta.dir, '..')
const DESK_PORT = 17581
const BASE = `http://127.0.0.1:${DESK_PORT}`
const TEMP = mkdtempSync(join(tmpdir(), 'desk-server-test-'))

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
  const dataDir = join(TEMP, 'data')
  const claudeDir = join(TEMP, 'claude')
  const codexHome = join(TEMP, 'codex')
  mkdirSync(dataDir, { recursive: true })
  mkdirSync(claudeDir, { recursive: true })
  mkdirSync(codexHome, { recursive: true })

  const env = {
    ...process.env,
    AGENT_DESKTOP_PORT: String(DESK_PORT),
    AGENT_DESKTOP_HOST: '127.0.0.1',
    AGENT_DESKTOP_OPEN: '0',
    AGENT_DESKTOP_DATA_DIR: dataDir,
    CLAUDE_CONFIG_DIR: claudeDir,
    CODEX_HOME: codexHome,
    AGENT_DESKTOP_CLAUDE_PATH: join(TEMP, 'missing-claude'),
    AGENT_DESKTOP_CODEX_PATH: join(TEMP, 'missing-codex'),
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
    rmSync(TEMP, { recursive: true, force: true })
  } catch {}
})

describe('embedded local engine', () => {
  test('reports local engine health without Anyplane', async () => {
    const health = await waitForHealth()
    expect(health.ok).toBe(true)
    expect(health.backend).toBe('local')
    expect(health.backendReady).toBe(true)
    expect(health.adapterFor).toBe('local engine (claude + codex)')
    expect(health.deskVersion).toBe('1.1.0')
  })

  test('serves config from the embedded engine', async () => {
    const response = await fetch(`${BASE}/api/config`)
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')
    const config = await response.json()
    expect(config.permissionPolicy).toBe('ask')
    expect(config.permissionModes).toContain('default')
    expect(config.permissionModes).toContain('bypassPermissions')
    expect(config.authRequired).toBe(false)
  })

  test('lists sessions from local CLIs and creates session keys', async () => {
    const listResponse = await fetch(`${BASE}/api/sessions`)
    expect(listResponse.status).toBe(200)
    const sessions = await listResponse.json()
    expect(Array.isArray(sessions)).toBe(true)
    expect(sessions).toEqual([])

    const claudeResponse = await fetch(`${BASE}/api/sessions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ cwd: ROOT, backend: 'claude' }),
    })
    expect(claudeResponse.status).toBe(200)
    const claude = await claudeResponse.json()
    expect(claude.key).toBe(`n|${encodeURIComponent(ROOT)}`)
    expect(claude.backend).toBe('claude')
    expect(claude.mode).toBe('desktop')

    const desktopResponse = await fetch(`${BASE}/api/sessions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ cwd: ROOT, backend: 'claude', mode: 'desktop' }),
    })
    expect(desktopResponse.status).toBe(200)
    const desktop = await desktopResponse.json()
    expect(desktop.key).toBe(`n|${encodeURIComponent(ROOT)}`)
    expect(desktop.mode).toBe('desktop')

    const codexResponse = await fetch(`${BASE}/api/sessions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ cwd: ROOT, backend: 'codex' }),
    })
    expect(codexResponse.status).toBe(200)
    const codex = await codexResponse.json()
    expect(codex.key).toBe(`xn|${encodeURIComponent(ROOT)}`)
    expect(codex.backend).toBe('codex')
    expect(codex.mode).toBe('desktop')

    const bad = await fetch(`${BASE}/api/sessions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ cwd: join(TEMP, 'does-not-exist') }),
    })
    expect(bad.status).toBe(400)
  })

  test('serves the desktop shell with CSP and never leaks server source', async () => {
    const response = await fetch(`${BASE}/`)
    const html = await response.text()
    expect(response.status).toBe(200)
    expect(html).toContain('Agent Desktop')
    expect(html).not.toContain('Anyplane')
    expect(response.headers.get('content-security-policy')).toContain("object-src 'none'")
    expect(response.headers.get('cache-control')).toBe('no-cache')

    const styles = await fetch(`${BASE}/styles.css`)
    expect(styles.status).toBe(200)
    expect(styles.headers.get('cache-control')).toBe('no-cache')

    const traversal = await fetch(`${BASE}/%2e%2e/server.ts`)
    const traversalBody = await traversal.text()
    expect(traversalBody).not.toContain('Bun.serve')
    expect(traversalBody).toContain('Agent Desktop')
  })

  test('opens a WebSocket session and pushes initial status', async () => {
    const key = `n|${encodeURIComponent(ROOT)}`
    const result = await new Promise((resolve, reject) => {
      const socket = new WebSocket(`ws://127.0.0.1:${DESK_PORT}/ws/sessions/${encodeURIComponent(key)}`)
      const timer = setTimeout(() => {
        socket.close()
        reject(new Error('websocket status timeout'))
      }, 5000)
      socket.onmessage = (event) => {
        clearTimeout(timer)
        socket.close()
        resolve(JSON.parse(String(event.data)))
      }
      socket.onerror = () => {
        clearTimeout(timer)
        reject(new Error('websocket error'))
      }
    })
    expect(result.kind).toBe('status')
    expect(result.state).toBeTruthy()
    expect(result.state.capabilities).toBeTruthy()
  })
})
