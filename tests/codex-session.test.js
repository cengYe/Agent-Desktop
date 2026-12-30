import { describe, expect, test } from 'bun:test'
import { CodexSession, CodexRuntime } from '../server/codex.ts'
import { RpcError } from '../server/codex-rpc.ts'
import { turnCompletedMsg } from '../server/codex-translate.ts'

function makeSession(handlers = {}, opts = {}) {
  const calls = []
  const messages = []
  const exits = []
  const cleanup = []
  const unregistered = []
  const runtime = {
    rpcRequest(method, params, timeoutMs, mode) {
      calls.push({ method, params, timeoutMs, mode })
      const handler = handlers[method]
      return handler ? handler(params) : Promise.resolve({})
    },
    unregisterThread(threadId, session) {
      unregistered.push({ threadId, session })
    },
    cleanupDisposedThread(snapshot) {
      cleanup.push(snapshot)
    },
    respondSafe() {},
  }
  const session = new CodexSession(
    'x|thread-1',
    { resumeThreadId: 'thread-1', mode: 'desktop', permissionMode: 'bypassPermissions', ...opts },
    runtime,
    {
      onMessage: (msg) => messages.push(msg),
      onApprovalRequest() {},
      onStatusChange() {},
      onExit: (code) => exits.push(code),
    },
  )
  return { session, calls, messages, exits, cleanup, unregistered }
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('Codex session permissions, interrupts, and queue', () => {
  test('normal send starts a turn proactively with the selected sandbox policy', async () => {
    const { session, calls } = makeSession({
      'turn/start': () => Promise.resolve({ turn: { id: 'turn-1', status: 'inProgress' } }),
    })
    session.sendUserText('hello')
    expect(session.busy).toBe(true)
    await flush()
    const start = calls.find((call) => call.method === 'turn/start')
    expect(start.params.approvalPolicy).toBe('never')
    expect(start.params.sandboxPolicy).toEqual({ type: 'dangerFullAccess' })
  })

  test('interrupt uses the turn id returned by turn/start and turns completion into an interrupted result', async () => {
    const { session, calls, messages } = makeSession({
      'turn/start': () => Promise.resolve({ turn: { id: 'turn-1', status: 'inProgress' } }),
    })
    session.sendUserText('long task')
    await flush()
    session.sendControl('interrupt')
    await flush()
    const interrupt = calls.find((call) => call.method === 'turn/interrupt')
    expect(interrupt.params).toEqual({ threadId: 'thread-1', turnId: 'turn-1' })
    expect(session.interrupting).toBe(true)

    session.handleNotification('turn/completed', {
      threadId: 'thread-1',
      turn: { id: 'turn-1', status: 'interrupted' },
    })
    expect(session.busy).toBe(false)
    const result = messages.find((msg) => msg.type === 'result')
    expect(result.is_error).toBe(true)
    expect(result.subtype).toBe('error_during_execution')
  })

  test('interrupt resolves an active turn when the turn id is unknown', async () => {
    const { session, calls } = makeSession({
      'thread/turns/list': () => Promise.resolve({ data: [{ id: 'active-turn', status: 'inProgress' }] }),
    })
    session.handleNotification('thread/status/changed', { status: { type: 'active' } })
    expect(session.busy).toBe(true)
    session.sendControl('interrupt')
    await flush()
    await flush()
    const interrupt = calls.find((call) => call.method === 'turn/interrupt')
    expect(interrupt.params.turnId).toBe('active-turn')
  })

  test('interrupt clears stale busy state when no active turn exists', async () => {
    const { session, messages } = makeSession({
      'thread/turns/list': () => Promise.resolve({ data: [] }),
    })
    session.handleNotification('thread/status/changed', { status: { type: 'active' } })
    session.sendControl('interrupt')
    await flush()
    await flush()
    expect(session.busy).toBe(false)
    const result = messages.find((msg) => msg.type === 'result')
    expect(result?.is_error).toBe(true)
    expect(result?.result).toBe('已中断当前生成')
  })

  test('queue mode starts a turn directly when the session is idle', async () => {
    const { session, calls } = makeSession({
      'turn/start': () => Promise.resolve({ turn: { id: 'turn-1', status: 'inProgress' } }),
    })
    session.sendUserText('queued message', 'queue')
    await flush()
    expect(calls.some((call) => call.method === 'thread/queue/add')).toBe(false)
    expect(calls.some((call) => call.method === 'turn/start')).toBe(true)
  })

  test('dispose closes a busy turn through backend cleanup', async () => {
    const { session, cleanup, exits, unregistered } = makeSession({
      'turn/start': () => Promise.resolve({ turn: { id: 'turn-1', status: 'inProgress' } }),
    })
    session.sendUserText('long task')
    await flush()
    session.dispose()
    expect(exits).toEqual([-1])
    expect(unregistered.length).toBe(1)
    expect(cleanup[0]).toEqual({ threadId: 'thread-1', turnId: 'turn-1', wasBusy: true, mode: 'desktop' })
  })
})

describe('Codex runtime cleanup and interrupted turns', () => {
  test('cleanup interrupts the active turn before unsubscribing', async () => {
    const runtime = new CodexRuntime()
    const requests = []
    const rpc = {
      exited: false,
      request(method, params) {
        requests.push({ method, params })
        return Promise.resolve({})
      },
      kill() {},
    }
    runtime.rpcByMode.set('agent', rpc)
    runtime.cleanupDisposedThread({ threadId: 'thread-1', turnId: 'turn-1', wasBusy: true, mode: 'agent' })
    await flush()
    await flush()
    expect(requests.map((item) => item.method)).toEqual(['turn/interrupt', 'thread/unsubscribe'])
    expect(requests[0].params).toEqual({ threadId: 'thread-1', turnId: 'turn-1' })
  })

  test('cleanup resets the app-server connection when interrupt times out', async () => {
    const runtime = new CodexRuntime()
    let killed = 0
    const rpc = {
      exited: false,
      request() {
        return Promise.reject(new Error('codex 请求 turn/interrupt 超时'))
      },
      kill() {
        killed += 1
      },
    }
    runtime.rpcByMode.set('agent', rpc)
    runtime.cleanupDisposedThread({ threadId: 'thread-1', turnId: 'turn-1', wasBusy: true, mode: 'agent' })
    await flush()
    await flush()
    expect(killed).toBe(1)
  })

  test('cleanup ignores RPC errors for already-finished turns and still unsubscribes', async () => {
    const runtime = new CodexRuntime()
    const requests = []
    let killed = 0
    const rpc = {
      exited: false,
      request(method) {
        requests.push(method)
        if (method === 'turn/interrupt') return Promise.reject(new RpcError(-32600, 'turn not found'))
        return Promise.resolve({})
      },
      kill() {
        killed += 1
      },
    }
    runtime.rpcByMode.set('agent', rpc)
    runtime.cleanupDisposedThread({ threadId: 'thread-1', turnId: 'turn-1', wasBusy: true, mode: 'agent' })
    await flush()
    await flush()
    expect(killed).toBe(0)
    expect(requests).toEqual(['turn/interrupt', 'thread/unsubscribe'])
  })

  test('turnCompletedMsg maps interrupted turns to an interrupted result', () => {
    const msg = turnCompletedMsg('thread-1', { id: 'turn-1', status: 'interrupted' })
    expect(msg.type).toBe('result')
    expect(msg.subtype).toBe('error_during_execution')
    expect(msg.is_error).toBe(true)
  })
})
