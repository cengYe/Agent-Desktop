import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const ROOT = join(import.meta.dir, '..')
const DESK_PORT = 17581
const BASE = `http://127.0.0.1:${DESK_PORT}`
const TEMP = mkdtempSync(join(tmpdir(), 'desk-server-test-'))
let claudeDir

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
  claudeDir = join(TEMP, 'claude')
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
    expect(health.codeStamp).toMatch(/^[a-f0-9]{64}$/)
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

    const projectsDir = join(claudeDir, 'projects')
    const realDir = join(projectsDir, 'D--real-project')
    const observerDir = join(projectsDir, 'C--Users-test--claude-mem-observer-sessions--61')
    const disguisedObserverDir = join(projectsDir, 'D--misc-project')
    mkdirSync(realDir, { recursive: true })
    mkdirSync(observerDir, { recursive: true })
    mkdirSync(disguisedObserverDir, { recursive: true })
    writeFileSync(
      join(realDir, '11111111-1111-1111-1111-111111111111.jsonl'),
      JSON.stringify({ type: 'user', cwd: 'D:\\real-project', message: { content: 'hello real session' } }) + '\n',
    )
    writeFileSync(
      join(observerDir, '22222222-2222-2222-2222-222222222222.jsonl'),
      JSON.stringify({
        type: 'user',
        cwd: 'C:\\Users\\test\\.claude-mem\\observer-sessions',
        message: { content: 'observer summary' },
      }) + '\n',
    )
    writeFileSync(
      join(disguisedObserverDir, '33333333-3333-3333-3333-333333333333.jsonl'),
      JSON.stringify({
        type: 'user',
        cwd: 'C:\\Users\\test\\.claude-mem\\observer-sessions',
        message: { content: 'observer summary 2' },
      }) + '\n',
    )
    const withTranscripts = await (await fetch(`${BASE}/api/sessions`)).json()
    expect(withTranscripts.map((s) => s.sessionId)).toEqual(['11111111-1111-1111-1111-111111111111'])
    expect(withTranscripts[0].title).toBe('hello real session')
    expect(withTranscripts[0].cwd).toBe('D:\\real-project')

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

  test('reports ending a session that has no running managed process', async () => {
    const missing = await fetch(`${BASE}/api/sessions/end`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    })
    expect(missing.status).toBe(400)

    const idle = await fetch(`${BASE}/api/sessions/end`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ key: 's|D--real-project|11111111-1111-1111-1111-111111111111' }),
    })
    expect(idle.status).toBe(200)
    expect(await idle.json()).toEqual({ ok: true, ended: false })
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

  test('reads Claude history from a byte window with backward pagination', async () => {
    const slug = 'D--history-test'
    const sessionId = 'aaaaaaaa-2222-3333-4444-555555555555'
    const dir = join(claudeDir, 'projects', slug)
    mkdirSync(dir, { recursive: true })
    const lines = []
    for (let i = 1; i <= 130; i++) {
      const content = `msg-${i}`
      if (i % 2 === 1) {
        lines.push(JSON.stringify({ type: 'user', message: { role: 'user', content } }))
      } else {
        lines.push(JSON.stringify({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: content }] } }))
      }
      if (i === 40) lines.push('x'.repeat(5 * 1024 * 1024))
    }
    const file = join(dir, `${sessionId}.jsonl`)
    writeFileSync(file, lines.join('\n') + '\n')

    const markersOf = (messages) => messages.map((m) => m.blocks.map((b) => b.text || '').join(''))
    const firstResponse = await fetch(`${BASE}/api/history/${slug}/${sessionId}?limit=20`)
    expect(firstResponse.status).toBe(200)
    const first = await firstResponse.json()
    expect(markersOf(first.messages)).toEqual(Array.from({ length: 20 }, (_, i) => `msg-${111 + i}`))
    expect(first.hasMore).toBe(true)
    expect(first.fileBytes).toBe(statSync(file).size)
    expect(typeof first.nextBefore).toBe('number')

    const pages = [markersOf(first.messages)]
    let cursor = first.nextBefore
    for (let guard = 0; cursor != null && guard < 20; guard++) {
      const response = await fetch(`${BASE}/api/history/${slug}/${sessionId}?limit=20&before=${cursor}`)
      expect(response.status).toBe(200)
      const page = await response.json()
      pages.unshift(markersOf(page.messages))
      cursor = page.hasMore ? page.nextBefore : undefined
    }
    expect(cursor).toBeUndefined()
    expect(pages.flat()).toEqual(Array.from({ length: 130 }, (_, i) => `msg-${i + 1}`))

    const missing = await (await fetch(`${BASE}/api/history/${slug}/cccccccc-2222-3333-4444-555555555555`)).json()
    expect(missing).toEqual({ messages: [], fileBytes: 0, hasMore: false })
  })

  test('keeps rewindable flags correct across compact boundary pagination', async () => {
    const slug = 'D--history-boundary'
    const sessionId = 'bbbbbbbb-2222-3333-4444-555555555555'
    const dir = join(claudeDir, 'projects', slug)
    mkdirSync(dir, { recursive: true })
    const entries = [
      { type: 'user', message: { content: 'm1' } },
      { type: 'assistant', message: { content: [{ type: 'text', text: 'm2' }] } },
      { type: 'system', subtype: 'compact_boundary', compactMetadata: { trigger: 'auto' } },
      { type: 'user', message: { content: 'm3' } },
      { type: 'assistant', message: { content: [{ type: 'text', text: 'm4' }] } },
    ]
    writeFileSync(join(dir, `${sessionId}.jsonl`), entries.map((e) => JSON.stringify(e)).join('\n') + '\n')

    const latest = await (await fetch(`${BASE}/api/history/${slug}/${sessionId}?limit=2`)).json()
    expect(latest.messages.map((m) => m.blocks.map((b) => b.text || '').join(''))).toEqual(['m3', 'm4'])
    expect(latest.messages.map((m) => m.rewindable)).toEqual([true, true])
    expect(latest.hasMore).toBe(true)

    const middle = await (await fetch(`${BASE}/api/history/${slug}/${sessionId}?limit=2&before=${latest.nextBefore}`)).json()
    expect(middle.messages.map((m) => m.blocks.map((b) => b.text || '').join(''))).toEqual(['m2', ''])
    expect(middle.messages.map((m) => m.rewindable)).toEqual([false, false])
    expect(middle.hasMore).toBe(true)

    const oldest = await (await fetch(`${BASE}/api/history/${slug}/${sessionId}?limit=2&before=${middle.nextBefore}`)).json()
    expect(oldest.messages.map((m) => m.blocks.map((b) => b.text || '').join(''))).toEqual(['m1'])
    expect(oldest.messages[0].rewindable).toBe(false)
    expect(oldest.hasMore).toBe(false)
  })
})
