import { describe, expect, test } from 'bun:test'
import { buildClaudeArgs } from '../server/claude-session'
import { WsRpcClient } from '../server/codex-rpc'
import { mapPermissionMode } from '../server/codex'
import { pickClaudeCommand } from '../server/util'

describe('connection modes', () => {
  test('agent mode keeps original Claude CLI arguments', () => {
    const args = buildClaudeArgs({ cwd: '/tmp', model: 'sonnet' })
    expect(args).toEqual(expect.arrayContaining(['--permission-prompt-tool', 'stdio']))
    expect(args).not.toContain('--await-initialize')
    expect(args).not.toContain('--replay-user-messages')
    expect(args).not.toContain('--session-id')
    expect(args).not.toContain('--setting-sources')
  })

  test('desktop mode follows the Claude Desktop launcher contract', () => {
    const sid = '11111111-1111-4111-8111-111111111111'
    const args = buildClaudeArgs({ cwd: '/tmp', mode: 'desktop', effort: 'high' }, sid)
    expect(args).toContain('--await-initialize')
    expect(args).toContain('--replay-user-messages')
    expect(args).toContain('--permission-prompt-tool=stdio')
    expect(args).toEqual(expect.arrayContaining(['--setting-sources', 'user,project,local']))
    expect(args).toEqual(expect.arrayContaining(['--thinking-display', 'summarized']))
    expect(args).toEqual(expect.arrayContaining(['--session-id', sid]))
    expect(args).not.toContain('--resume')
  })

  test('desktop mode resumes without preassigning a new session id', () => {
    const args = buildClaudeArgs(
      { cwd: '/tmp', mode: 'desktop', resumeSessionId: 'sid-1' },
      'should-not-be-used',
    )
    expect(args).toEqual(expect.arrayContaining(['--resume', 'sid-1']))
    expect(args).not.toContain('--session-id')
  })

  test('codex default permission follows official Auto granular approvals', () => {
    const perm = mapPermissionMode('default')
    expect(perm.sandbox).toBe('workspace-write')
    expect(perm.approvalPolicy).toMatchObject({
      granular: { sandbox_approval: false, request_permissions: true, mcp_elicitations: true },
    })
    expect(mapPermissionMode('auto')).toEqual({ approvalPolicy: 'never', sandbox: 'workspace-write' })
    expect(mapPermissionMode('bypassPermissions')).toEqual({ approvalPolicy: 'never', sandbox: 'danger-full-access' })
    expect(mapPermissionMode('plan')).toEqual({ approvalPolicy: 'on-request', sandbox: 'read-only' })
  })

  test('claude command prefers real .exe over npm shims', () => {
    const root = 'C:\\Users\\demo\\AppData\\Roaming\\npm'
    expect(pickClaudeCommand([`${root}\\claude`, `${root}\\claude.cmd`])).toBe(`${root}\\claude.cmd`)
    expect(
      pickClaudeCommand([`${root}\\claude`, `${root}\\claude.cmd`, `${root}\\node_modules\\@anthropic-ai\\claude-code\\bin\\claude.exe`]),
    ).toBe(`${root}\\node_modules\\@anthropic-ai\\claude-code\\bin\\claude.exe`)
    expect(pickClaudeCommand([])).toBe('claude')
  })

  test('WebSocket RPC client speaks JSON-RPC over ws://', async () => {
    const seen = []
    const server = Bun.serve({
      port: 0,
      fetch(req, srv) {
        if (srv.upgrade(req)) return
        return new Response('upgrade required', { status: 400 })
      },
      websocket: {
        open() {},
        message(ws, raw) {
          const msg = JSON.parse(String(raw))
          seen.push(msg)
          if (msg.id !== undefined && msg.method === 'initialize') {
            ws.send(JSON.stringify({ id: msg.id, result: { codexHome: 'C:/codex' } }))
          }
          if (msg.method === 'initialized') {
            ws.send(JSON.stringify({ id: 'srv-1', method: 'item/commandExecution/requestApproval', params: { threadId: 't1' } }))
          }
          if (msg.id === 'srv-1') {
            ws.send(JSON.stringify({ method: 'serverRequest/resolved', params: { requestId: 'srv-1' } }))
          }
        },
      },
    })
    try {
      const client = await WsRpcClient.connect(`ws://127.0.0.1:${server.port}`, 2000)
      const serverRequests = []
      client.onServerRequest = (req, channel) => {
        serverRequests.push(req)
        channel.respond(req.id, { decision: 'accept' })
      }
      const resolved = new Promise((resolve) => {
        client.onNotification = (notification) => {
          if (notification.method === 'serverRequest/resolved') resolve(notification)
        }
      })
      const init = await client.request('initialize', { clientInfo: { name: 'test' } })
      expect(init).toEqual({ codexHome: 'C:/codex' })
      client.notify('initialized', {})
      await resolved
      expect(serverRequests[0].method).toBe('item/commandExecution/requestApproval')
      expect(seen.some((msg) => msg.id === 'srv-1' && msg.result?.decision === 'accept')).toBe(true)
      client.kill()
    } finally {
      server.stop(true)
    }
  })
})
