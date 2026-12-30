import { afterAll, describe, expect, test } from 'bun:test'
import { claudeProcesses } from '../server/claude-session.ts'
import { getHub, hubs, sweepIdleSessions } from '../server/engine.ts'

function makeHubWithFakeSession(key, overrides = {}) {
  const events = []
  const hub = getHub(key)
  hub.clients.add({
    send(raw) {
      events.push(JSON.parse(raw))
    },
  })
  const sessionId = key.split('|')[2]
  const session = {
    exited: false,
    busy: false,
    interrupting: false,
    lastActivityAt: Date.now() - 31 * 60_000,
    sessionId,
    sessionState: 'idle',
    connectedClients: 1,
    disposed: false,
    dispose() {
      this.disposed = true
      this.exited = true
    },
    ...overrides,
  }
  claudeProcesses.sessions.set(key, session)
  return { hub, events, session }
}

afterAll(() => {
  for (const hub of hubs.values()) {
    for (const ws of hub.clients) {
      if (typeof ws.close === 'function') ws.close()
    }
  }
  hubs.clear()
})

describe('idle session recycling', () => {
  test('disposes an idle managed session and notifies connected clients', () => {
    const key = 's|D--idle-test|11111111-2222-3333-4444-555555555555'
    const { hub, events, session } = makeHubWithFakeSession(key)
    const now = Date.now()

    expect(sweepIdleSessions(now)).toBeGreaterThanOrEqual(1)
    expect(session.disposed).toBe(true)
    expect(claudeProcesses.get(key)).toBeUndefined()
    expect(events.some((e) => e.kind === 'session_ended' && e.reason === 'idle_timeout')).toBe(true)
    expect(events.some((e) => e.kind === 'status' && e.state?.spawned === false)).toBe(true)
    hubs.delete(hub.key)
  })

  test('leaves busy, interrupting, recent, and approval waiting sessions running', () => {
    const cases = [
      { busy: true },
      { interrupting: true, busy: true },
      { lastActivityAt: Date.now() - 60_000 },
    ]
    for (const overrides of cases) {
      const key = `s|D--idle-test|${crypto.randomUUID()}`
      const { hub, session } = makeHubWithFakeSession(key, overrides)
      if (overrides.interrupting) hub.pendingApprovals.set('req-1', { requestId: 'req-1', toolName: 'Bash', input: {} })
      expect(sweepIdleSessions(Date.now())).toBe(0)
      expect(session.disposed).toBe(false)
      hubs.delete(hub.key)
      claudeProcesses.sessions.delete(key)
    }

    const approvalKey = 's|D--idle-test|22222222-2222-3333-4444-555555555555'
    const { hub, session } = makeHubWithFakeSession(approvalKey)
    hub.pendingApprovals.set('req-1', { requestId: 'req-1', toolName: 'Bash', input: {} })
    expect(sweepIdleSessions(Date.now())).toBe(0)
    expect(session.disposed).toBe(false)
    hubs.delete(hub.key)
    claudeProcesses.sessions.delete(approvalKey)
  })
})
