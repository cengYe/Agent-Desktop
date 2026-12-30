import { describe, expect, test } from 'bun:test'
import { ClaudeSession } from '../server/claude-session.ts'

function makeSession() {
  const messages = []
  const statusChanges = []
  const session = new ClaudeSession(
    's|demo|sid',
    { cwd: process.cwd(), mode: 'desktop' },
    {
      onMessage: (msg) => messages.push(msg),
      onApprovalRequest: () => {},
      onStatusChange: () => statusChanges.push(Date.now()),
      onExit: () => {},
    },
  )
  return { session, messages, statusChanges }
}

describe('ClaudeSession busy tracking', () => {
  test('result clears busy even when CLI never emits an idle state event', () => {
    const { session } = makeSession()
    session.handleLine(JSON.stringify({ type: 'system', subtype: 'session_state_changed', state: 'running' }))
    expect(session.busy).toBe(true)
    expect(session.sessionState).toBe('running')
    session.handleLine(JSON.stringify({ type: 'result', subtype: 'success', result: 'OK' }))
    expect(session.busy).toBe(false)
    expect(session.sessionState).toBe('idle')
    expect(session.busySince).toBeUndefined()
  })

  test('tracks busySince/lastActivityAt and clears stale background tasks on result', () => {
    const { session } = makeSession()
    session.handleLine(JSON.stringify({ type: 'system', subtype: 'session_state_changed', state: 'running' }))
    session.handleLine(JSON.stringify({ type: 'system', subtype: 'task_started', task_id: 'task-1', description: 'subagent' }))
    expect(session.activeTaskCount).toBe(1)
    expect(typeof session.busySince).toBe('number')
    expect(typeof session.lastActivityAt).toBe('number')
    session.handleLine(JSON.stringify({ type: 'result', subtype: 'success' }))
    expect(session.busy).toBe(false)
    expect(session.activeTaskCount).toBe(0)
    expect(session.busySince).toBeUndefined()
  })

  test('interrupt marks the session as interrupting until the result arrives', () => {
    const { session } = makeSession()
    session.proc = { stdin: { write() {} } }
    session.handleLine(JSON.stringify({ type: 'system', subtype: 'session_state_changed', state: 'running' }))
    session.sendControl('interrupt')
    expect(session.interrupting).toBe(true)
    session.handleLine(JSON.stringify({ type: 'result', subtype: 'error_during_execution', is_error: true }))
    expect(session.interrupting).toBe(false)
    expect(session.busy).toBe(false)
  })
})
