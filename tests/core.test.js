import { describe, expect, test } from 'bun:test'
import {
  approvalDecision,
  approvalPreview,
  cleanLiveUserText,
  collectTools,
  createHistoryAccumulator,
  filterSessions,
  findPendingLocalEchoIndex,
  formatToolInput,
  formatTokens,
  groupSessions,
  ingestHistoryPage,
  normalizeToolCommand,
  renderMarkdown,
  resolveLiveness,
  resolveStatus,
  summarizeTool,
  statusDescription,
  updateToolResult,
  userMessageComparable,
} from '../public/core.js'

describe('markdown renderer', () => {
  test('escapes raw HTML and blocks unsafe links', () => {
    const html = renderMarkdown('<script>alert(1)</script> [bad](javascript:alert(1))')
    expect(html).not.toContain('<script>')
    expect(html).toContain('&lt;script&gt;')
    expect(html).not.toContain('href="javascript:')
    expect(html).toContain('bad')
  })

  test('renders code blocks with the Lucian copy control', () => {
    const html = renderMarkdown('Before\n\n```ts\nconst n = 1 < 2\n```\n\nAfter')
    expect(html).toContain('ux u008 code-copy')
    expect(html).toContain('<em>ts</em>')
    expect(html).toContain('const n = 1 &lt; 2')
    expect(html).toContain('u008-btn')
  })

  test('renders headings, lists, tables and task items', () => {
    const html = renderMarkdown('## Plan\n\n- [x] Done\n- [ ] Next\n\n| A | B |\n| --- | --- |\n| 1 | 2 |')
    expect(html).toContain('<h2>Plan</h2>')
    expect(html).toContain('task-item is-done')
    expect(html).toContain('<table>')
    expect(html).toContain('<td>2</td>')
  })
})

describe('pending user echo matching', () => {
  test('matches an earlier local echo even when a queued message follows it', () => {
    const messages = [
      { id: 'assistant-1', role: 'assistant', blocks: [{ kind: 'text', text: '上一轮回复' }] },
      { id: 'local-1', role: 'user', localEcho: true, blocks: [{ kind: 'text', text: '当前fms和fms_admin小程序有哪几个账号可以用' }] },
      { id: 'local-2', role: 'user', localEcho: true, blocks: [{ kind: 'text', text: '准备一下脚本' }] },
    ]
    const incoming = userMessageComparable({ role: 'user', blocks: [{ kind: 'text', text: '当前fms和fms_admin小程序有哪几个账号可以用' }] })
    expect(findPendingLocalEchoIndex(messages, incoming)).toBe(1)
    const queued = userMessageComparable({ role: 'user', blocks: [{ kind: 'text', text: '准备一下脚本' }] })
    expect(findPendingLocalEchoIndex(messages, queued)).toBe(2)
  })

  test('pairs identical pending echoes in FIFO order', () => {
    const messages = [
      { id: 'local-1', role: 'user', localEcho: true, blocks: [{ kind: 'text', text: '继续' }] },
      { id: 'local-2', role: 'user', localEcho: true, blocks: [{ kind: 'text', text: '继续' }] },
    ]
    const incoming = userMessageComparable({ role: 'user', blocks: [{ kind: 'text', text: '继续' }] })
    expect(findPendingLocalEchoIndex(messages, incoming)).toBe(0)
  })

  test('ignores reconciled messages and strips system reminders when comparing', () => {
    const messages = [
      { id: 'history-user', role: 'user', blocks: [{ kind: 'text', text: '准备一下脚本' }] },
      { id: 'local-1', role: 'user', localEcho: true, blocks: [{ kind: 'text', text: '准备一下脚本' }] },
      { id: 'local-2', role: 'user', localEcho: true, blocks: [{ kind: 'text', text: '补一下数据' }] },
    ]
    const incoming = userMessageComparable({ role: 'user', blocks: [{ kind: 'text', text: '<system-reminder>ctx</system-reminder>准备一下脚本' }] })
    expect(findPendingLocalEchoIndex(messages, incoming)).toBe(1)
    const missing = userMessageComparable({ role: 'user', blocks: [{ kind: 'text', text: '没有匹配' }] })
    expect(findPendingLocalEchoIndex(messages, missing)).toBe(-1)
  })
})

describe('tool formatting', () => {
  test('unwraps PowerShell -Command for concise display', () => {
    const command = normalizeToolCommand('powershell.exe -NoProfile -Command "Get-ChildItem -Force"')
    expect(command).toBe('Get-ChildItem -Force')
  })

  test('summarizes common Claude tools', () => {
    expect(summarizeTool('Bash', { command: 'git status --short' })).toBe('git status --short')
    expect(summarizeTool('Read', { file_path: 'src/index.ts' })).toBe('src/index.ts')
    expect(summarizeTool('Agent', { description: 'Inspect tests' })).toBe('Inspect tests')
    expect(formatToolInput('Edit', { file_path: 'a.txt', old_string: 'a', new_string: 'b' })).toContain('+++ 新')
  })
})

describe('user message cleanup', () => {
  test('does not duplicate ordinary user text', () => {
    expect(cleanLiveUserText('hello world').plain).toBe('hello world')
  })

  test('extracts slash commands and strips system reminders', () => {
    const parsed = cleanLiveUserText('<system-reminder>hidden</system-reminder><command-name>/model</command-name><command-args>sonnet</command-args>')
    expect(parsed.plain).toBe('sonnet')
    expect(parsed.tags).toEqual([{ kind: 'command', text: '/model' }])
  })
})

describe('history normalization', () => {
  test('pairs a tool result that arrives in a later user message', () => {
    const accumulator = createHistoryAccumulator()
    ingestHistoryPage(accumulator, [
      {
        uuid: 'assistant-1',
        role: 'assistant',
        timestamp: '2026-12-27T04:00:00.000Z',
        blocks: [{ kind: 'tool_use', id: 'tool-1', name: 'Bash', input: { command: 'pwd' } }],
      },
      {
        uuid: 'user-result',
        role: 'user',
        blocks: [{ kind: 'tool_result', id: 'tool-1', text: 'D:\\work', isError: false }],
      },
    ])
    expect(accumulator.messages).toHaveLength(1)
    const tool = accumulator.messages[0].blocks[0]
    expect(tool.kind).toBe('tool')
    expect(tool.pending).toBe(false)
    expect(tool.resultText).toBe('D:\\work')
  })

  test('pairs a prepended older tool_use with a result already present in the newer page', () => {
    const accumulator = createHistoryAccumulator()
    ingestHistoryPage(accumulator, [
      { uuid: 'user-result', role: 'user', blocks: [{ kind: 'tool_result', id: 'tool-boundary', text: 'ok', isError: false }] },
    ])
    expect(accumulator.pendingResults.has('tool-boundary')).toBe(true)

    // First page in time order must still be prepended because the prepend flag models an older page.
    ingestHistoryPage(accumulator, [
      { uuid: 'assistant-old', role: 'assistant', blocks: [{ kind: 'tool_use', id: 'tool-boundary', name: 'Read', input: { file_path: 'x' } }] },
    ], { prepend: true })
    expect(accumulator.messages).toHaveLength(1)
    expect(accumulator.messages[0].blocks[0].resultText).toBe('ok')
    expect(accumulator.messages[0].blocks[0].pending).toBe(false)
    expect(accumulator.pendingResults.size).toBe(0)
  })

  test('pairs live partial tool results and reports tool state', () => {
    const messages = [{ id: 'm', role: 'assistant', blocks: [{ kind: 'tool', id: 't', name: 'Bash', input: { command: 'ls' }, pending: true }] }]
    const first = updateToolResult(messages, 't', 'line 1', false, true)
    expect(first.paired).toBe(true)
    expect(first.messages[0].blocks[0].pending).toBe(true)
    const second = updateToolResult(first.messages, 't', '\nline 2', false, true)
    expect(second.messages[0].blocks[0].resultText).toBe('line 1\nline 2')
    const tools = collectTools(second.messages)
    expect(tools[0].pending).toBe(true)
    expect(tools[0].summary).toBe('ls')
  })
})

describe('session grouping and approvals', () => {
  const now = new Date('2026-12-27T12:00:00+08:00').getTime()
  const sessions = [
    { key: 'a', backend: 'claude', title: 'Today', cwd: 'D:\\app', mtime: now - 60_000 },
    { key: 'b', backend: 'claude', title: 'Yesterday', cwd: 'D:\\site', mtime: now - 25 * 3_600_000 },
    { key: 'c', backend: 'codex', title: 'Old codex', cwd: 'D:\\old', mtime: now - 10 * 86_400_000 },
  ]

  test('filters explicit backends and searches paths', () => {
    expect(filterSessions(sessions, 'claude', '').map((item) => item.key)).toEqual(['a', 'b'])
    expect(filterSessions(sessions, 'all', 'site').map((item) => item.key)).toEqual(['b'])
  })

  test('shows both real backends together while hiding internal observer sessions', () => {
    const observer = {
      key: 'observer',
      backend: 'claude',
      title: 'claude-mem observer',
      cwd: 'C:\\Users\\Administrator\\.claude-mem\\observer-sessions',
      mtime: now,
    }
    const combined = [...sessions, observer]
    expect(filterSessions(combined, 'all', '').map((item) => item.key)).toEqual(['a', 'b', 'c'])
    expect(filterSessions(combined, 'codex', '').map((item) => item.key)).toEqual(['c'])
  })

  test('describes idle Claude and Codex sessions with the right backend name', () => {
    expect(statusDescription({ backend: 'claude', managed: {} }, { spawned: true }, true)).toEqual({ key: 'idle', label: 'Claude 空闲' })
    expect(statusDescription({ backend: 'codex', managed: {} }, { spawned: true }, true)).toEqual({ key: 'idle', label: 'Codex 空闲' })
  })

  test('labels running and waiting sessions explicitly', () => {
    expect(resolveStatus({ backend: 'claude' }, { busy: true })).toEqual({ key: 'busy', label: '执行中' })
    expect(resolveStatus({ backend: 'claude' }, { waiting: true })).toEqual({ key: 'waiting', label: '等待审批' })
    expect(statusDescription({ backend: 'claude' }, { busy: true }, true)).toEqual({ key: 'busy', label: '执行中' })
  })

  test('reports session liveness from live process state instead of default idle snapshots', () => {
    const offline = { backend: 'claude', status: 'offline', managed: { spawned: false, busy: false, waiting: false, sessionState: 'idle' } }
    expect(resolveLiveness(offline, {})).toEqual({ alive: false, key: 'offline', label: '未运行，发送消息后启动' })
    expect(resolveLiveness({ backend: 'claude', managed: { spawned: true, sessionState: 'idle' } }, {})).toEqual({
      alive: true,
      key: 'alive',
      label: '进程在线 · 空闲',
    })
    expect(resolveLiveness({ backend: 'claude', status: 'offline', live: { pid: 123 } }, {})).toEqual({
      alive: true,
      key: 'alive',
      label: '外部 CLI 在线',
    })
    expect(resolveLiveness({ backend: 'claude' }, { busy: true, spawned: true })).toEqual({ alive: true, key: 'busy', label: '执行中' })
    expect(resolveLiveness({ backend: 'claude' }, { waiting: true, spawned: true })).toEqual({
      alive: true,
      key: 'waiting',
      label: '等待审批',
    })
    expect(resolveLiveness({ backend: 'claude', live: { pid: 1 } }, { busy: false, spawned: false })).toEqual({
      alive: true,
      key: 'alive',
      label: '外部 CLI 在线',
    })
    expect(resolveLiveness({ backend: 'claude', status: 'busy', managed: { spawned: true } }, { busy: false, spawned: true })).toEqual({
      alive: true,
      key: 'alive',
      label: '进程在线 · 空闲',
    })
  })

  test('groups sessions into today, yesterday, week and older buckets', () => {
    const groups = groupSessions(sessions, now)
    expect(groups.map((group) => group.id)).toEqual(['today', 'yesterday', 'older'])
    expect(groups[0].items[0].key).toBe('a')
  })

  test('creates Anyplane-compatible approval decisions', () => {
    const approval = { requestId: 'r', toolName: 'Bash', input: { command: 'npm test' } }
    expect(approvalDecision(approval, 'allow', false)).toEqual({ behavior: 'allow', updatedInput: approval.input })
    expect(approvalDecision(approval, 'allow', true)).toEqual({ behavior: 'allow', updatedInput: approval.input, rememberTool: true })
    expect(approvalDecision(approval, 'deny')).toMatchObject({ behavior: 'deny' })
    expect(approvalPreview({ ...approval, input: { ...approval.input, reason: 'run tests' } })).toBe('npm test')
  })

  test('formats token counts compactly', () => {
    expect(formatTokens(999)).toBe('999')
    expect(formatTokens(12_345)).toBe('12.3k')
    expect(formatTokens(996_147)).toBe('996.1k')
    expect(formatTokens(1_200_000)).toBe('1.2M')
  })
})
