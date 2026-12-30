/**
 * Pure data and rendering helpers shared by the desktop UI and tests.
 * No DOM access in this file.
 */

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[char])
}

let idCounter = 0
export function makeId(prefix = 'id') {
  idCounter += 1
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`
}

export function formatClock(value) {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
}

export function formatRelativeTime(value, now = Date.now()) {
  const ms = typeof value === 'number' ? value : Date.parse(value)
  if (!Number.isFinite(ms)) return ''
  const diff = Math.max(0, now - ms)
  if (diff < 60_000) return '刚刚'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`
  if (diff < 7 * 86_400_000) return `${Math.floor(diff / 86_400_000)} 天前`
  const date = new Date(ms)
  return `${date.getMonth() + 1}月${date.getDate()}日`
}

export function formatTokens(value) {
  if (value == null || !Number.isFinite(Number(value))) return '—'
  const n = Number(value)
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`
  return String(Math.round(n))
}

export function projectName(cwd) {
  if (!cwd) return '未设置目录'
  const parts = String(cwd).replace(/[\\/]+$/, '').split(/[\\/]/)
  return parts[parts.length - 1] || cwd
}

export function sessionInitial(session) {
  if (session?.backend === 'codex') return 'CX'
  return 'CC'
}

export function localDayKey(value) {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return 'unknown'
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function dayLabel(value, now = Date.now()) {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  const target = new Date(date)
  target.setHours(0, 0, 0, 0)
  const diff = Math.round((today.getTime() - target.getTime()) / 86_400_000)
  if (diff === 0) return '今天'
  if (diff === 1) return '昨天'
  if (target.getFullYear() === today.getFullYear()) {
    return target.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'short' })
  }
  return target.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' })
}

export function groupSessions(sessions, now = Date.now()) {
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  const todayStart = today.getTime()
  const groups = [
    { id: 'today', label: '今天', items: [] },
    { id: 'yesterday', label: '昨天', items: [] },
    { id: 'week', label: '最近 7 天', items: [] },
    { id: 'older', label: '更早', items: [] },
  ]
  for (const session of sessions) {
    const ms = Number(session.mtime) || 0
    if (ms >= todayStart) groups[0].items.push(session)
    else if (ms >= todayStart - 86_400_000) groups[1].items.push(session)
    else if (ms >= todayStart - 7 * 86_400_000) groups[2].items.push(session)
    else groups[3].items.push(session)
  }
  return groups.filter((group) => group.items.length > 0)
}

export function isInternalObserverSession(session) {
  const cwd = String(session?.cwd || '').replace(/\\/g, '/')
  const title = String(session?.title || '').toLowerCase()
  return cwd.includes('/.claude-mem/observer-sessions') || title === 'claude-mem observer'
}

export function sessionMatches(session, filter = 'all', query = '') {
  if (filter !== 'all' && session.backend !== filter) return false
  if (isInternalObserverSession(session)) return false
  const q = query.trim().toLowerCase()
  if (!q) return true
  return [session.title, session.lastPrompt, session.cwd, session.sessionId, session.gitBranch]
    .filter(Boolean)
    .some((value) => String(value).toLowerCase().includes(q))
}

export function filterSessions(sessions, filter = 'all', query = '') {
  return sessions.filter((session) => sessionMatches(session, filter, query))
}

export function resolveStatus(session, live = {}) {
  const managed = session?.managed || {}
  const state = live.sessionState ?? managed.sessionState
  const pending = live.pendingApprovalIds ?? managed.pendingApprovalIds ?? []
  if (pending.length > 0 || live.waiting || managed.waiting) return { key: 'waiting', label: '等待审批' }
  if (live.busy != null ? live.busy : managed.busy || session?.status === 'busy') return { key: 'busy', label: '执行中' }
  if (live.spawned || session?.live || state === 'idle' || session?.status === 'idle') return { key: 'idle', label: '空闲' }
  if (session?.status === 'busy') return { key: 'busy', label: '执行中' }
  return { key: 'offline', label: '离线' }
}

export function resolveLiveness(session, live = {}) {
  const managed = session?.managed || {}
  const pending = live.pendingApprovalIds ?? managed.pendingApprovalIds ?? []
  const waiting = pending.length > 0 || live.waiting === true || managed.waiting === true
  const busy = live.busy != null ? live.busy === true : (managed.busy === true || session?.status === 'busy')
  const spawned = live.spawned != null ? live.spawned === true : managed.spawned === true
  const externalLive = Boolean(session?.live)
  const alive = waiting || busy || spawned || externalLive
  if (!alive) return { alive: false, key: 'offline', label: '未运行，发送消息后启动' }
  if (waiting) return { alive: true, key: 'waiting', label: live.tailing ? '外部会话等待审批' : '等待审批' }
  if (busy) return { alive: true, key: 'busy', label: live.tailing ? '外部会话执行中' : '执行中' }
  return { alive: true, key: 'alive', label: externalLive && !spawned ? '外部 CLI 在线' : '进程在线 · 空闲' }
}

export function statusDescription(session, live = {}, wsConnected = false) {
  if (!session) return { key: 'offline', label: '未选择' }
  if (!wsConnected) return { key: 'offline', label: '连接中' }
  const status = resolveStatus(session, live)
  if (status.key === 'waiting') return { key: 'waiting', label: '等待审批' }
  if (status.key === 'busy') return { key: 'busy', label: live.tailing ? '外部会话工作中' : '执行中' }
  if (session.backend === 'claude') {
    if (live.spawned) return { key: 'idle', label: 'Claude 空闲' }
    if (session.live) return { key: 'idle', label: '外部会话跟踪中' }
    return { key: 'offline', label: '配置就绪后启动' }
  }
  if (session.backend === 'codex') {
    if (live.spawned) return { key: 'idle', label: 'Codex 空闲' }
    if (session.live) return { key: 'idle', label: '外部 Codex 跟踪中' }
    return { key: 'offline', label: '配置就绪后启动' }
  }
  return status
}

export const PERMISSION_LABELS = {
  default: '默认权限',
  acceptEdits: '自动接受编辑',
  auto: '自动模式',
  plan: '仅规划',
  bypassPermissions: '绕过权限',
}

export const EFFORT_LABELS = {
  low: '低',
  medium: '中',
  high: '高',
  xhigh: '超高',
  max: '最大',
}

export const MODEL_LABELS = {
  haiku: 'Haiku',
  sonnet: 'Sonnet',
  opus: 'Opus',
  fable: 'Fable',
}

export function normalizeToolCommand(command) {
  let text = String(command || '').trim()
  const wrapped = /^["']?(?:[A-Za-z]:[\\/][^"']*[\\/])?(?:pwsh|powershell)(?:\.exe)?["']?\s+(?:-[A-Za-z]+\s+)*-Command\s+/i.exec(text)
  if (wrapped) {
    text = text.slice(wrapped[0].length).trim()
    if ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith("'") && text.endsWith("'"))) {
      text = text.slice(1, -1)
    }
    text = text.replace(/\\(["'])/g, '$1')
  }
  return text
}

function shorten(value, max = 90) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim()
  return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text
}

const TOOL_DISPLAY_NAMES = {
  Bash: '运行命令',
  Read: '读取文件',
  Edit: '编辑文件',
  Write: '写入文件',
  NotebookEdit: '编辑笔记本',
  Glob: '查找文件',
  Grep: '搜索内容',
  WebSearch: '搜索网页',
  WebFetch: '读取网页',
  ToolSearch: '选择工具',
  TodoWrite: '更新待办',
  Agent: '子代理',
  Task: '子代理',
  AskUserQuestion: '询问问题',
}

export function toolDisplayName(name) {
  const key = String(name || '')
  return TOOL_DISPLAY_NAMES[key] || key || '工具'
}

export function summarizeTool(name, input) {
  const data = input && typeof input === 'object' ? input : {}
  switch (name) {
    case 'Bash': {
      if (data.description) return shorten(data.description, 90)
      const command = normalizeToolCommand(data.command)
      return shorten(command.split('\n').find((line) => line.trim()) || '', 90)
    }
    case 'Read':
    case 'Edit':
    case 'Write':
    case 'NotebookEdit':
      return shorten(data.file_path || data.notebook_path || '文件操作', 90)
    case 'Glob':
    case 'Grep':
      return shorten(data.pattern || '搜索文件', 90)
    case 'WebSearch':
      return shorten(data.query || '网络搜索', 90)
    case 'WebFetch':
      return shorten(data.url || '读取网页', 90)
    case 'ToolSearch': {
      const query = typeof data.query === 'string' ? data.query : ''
      if (query.startsWith('select:')) {
        const names = query.slice(7).split(',').map((item) => item.trim()).filter(Boolean)
        return shorten(names.join('、'), 90)
      }
      return shorten(query || '查找工具', 90)
    }
    case 'Agent':
    case 'Task':
      return shorten(data.description || '子代理任务', 90)
    case 'TodoWrite':
      return Array.isArray(data.todos) ? `${data.todos.length} 项待办` : '更新待办'
    case 'AskUserQuestion':
      return Array.isArray(data.questions) ? `询问 ${data.questions.length} 个问题` : '询问用户'
    default:
      try {
        return shorten(JSON.stringify(data), 90)
      } catch {
        return name || '工具调用'
      }
  }
}

export function formatToolInput(name, input) {
  const data = input && typeof input === 'object' ? input : input
  const obj = data && typeof data === 'object' ? data : {}
  switch (name) {
    case 'Bash': {
      const command = normalizeToolCommand(obj.command)
      return obj.cwd ? `${command}\n\n# cwd: ${obj.cwd}` : command || JSON.stringify(data, null, 2)
    }
    case 'Edit':
      return [
        obj.file_path ? `# ${obj.file_path}` : '',
        obj.old_string ? `--- 旧\n${obj.old_string}` : '',
        obj.new_string ? `+++ 新\n${obj.new_string}` : '',
      ].filter(Boolean).join('\n\n')
    case 'Write':
      return [obj.file_path ? `# ${obj.file_path}` : '', String(obj.content ?? '')].filter(Boolean).join('\n\n')
    case 'Read':
      return obj.file_path
        ? `${obj.file_path}${obj.offset != null ? `\n起始行：${obj.offset}` : ''}${obj.limit != null ? `\n读取行数：${obj.limit}` : ''}`
        : JSON.stringify(data, null, 2)
    case 'Agent':
    case 'Task':
      return String(obj.prompt ?? JSON.stringify(data, null, 2))
    case 'TodoWrite':
      if (Array.isArray(obj.todos)) {
        return obj.todos.map((todo) => `${todo.status === 'completed' ? '✓' : todo.status === 'in_progress' ? '◐' : '○'} ${todo.content || todo.activeForm || ''}`).join('\n')
      }
      return JSON.stringify(data, null, 2)
    case 'AskUserQuestion':
      if (Array.isArray(obj.questions)) {
        return obj.questions.map((question, index) => {
          const title = `Q${index + 1}. ${String(question.question ?? '')}`
          const options = Array.isArray(question.options)
            ? question.options.map((option) => `  - ${String(option.label ?? '')}${option.description ? `：${option.description}` : ''}`).join('\n')
            : ''
          return options ? `${title}\n${options}` : title
        }).join('\n\n')
      }
      return JSON.stringify(data, null, 2)
    default:
      try {
        return typeof data === 'string' ? data : JSON.stringify(data, null, 2)
      } catch {
        return String(data ?? '')
      }
  }
}

export function approvalDecision(approval, action, remember = false) {
  if (action === 'allow') {
    return {
      behavior: 'allow',
      updatedInput: approval?.input ?? {},
      ...(remember ? { rememberTool: true } : {}),
    }
  }
  return { behavior: 'deny', message: '用户在 Agent-Desktop 桌面端拒绝了该操作' }
}

export function approvalPreview(approval) {
  const input = approval?.input && typeof approval.input === 'object' ? { ...approval.input } : approval?.input
  if (input && typeof input === 'object' && typeof input.reason === 'string') delete input.reason
  return formatToolInput(approval?.toolName || '', input)
}

// ---------------------------------------------------------------------------
// Markdown renderer (safe, dependency-free, tuned for Claude responses)
// ---------------------------------------------------------------------------

const markdownCache = new Map()
const MARKDOWN_CACHE_LIMIT = 360

function renderInline(source) {
  const code = []
  let text = escapeHtml(source)
  text = text.replace(/`([^`\n]+)`/g, (_, value) => {
    const index = code.push(`<code class="inline-code">${value}</code>`) - 1
    return `\uE000${index}\uE001`
  })
  text = text.replace(/\[([^\]\n]+)\]\(([^)\s]+)(?:\s+&quot;[^&]*&quot;)?\)/g, (match, label, url) => {
    const rawUrl = url.replace(/&amp;/g, '&')
    if (!/^(https?:|mailto:|\/api\/uploads\/)/i.test(rawUrl)) return label
    return `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`
  })
  text = text.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
  text = text.replace(/__([^_\n]+)__/g, '<strong>$1</strong>')
  text = text.replace(/~~([^~\n]+)~~/g, '<del>$1</del>')
  text = text.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
  text = text.replace(/(^|[^_])_([^_\n]+)_/g, '$1<em>$2</em>')
  text = text.replace(/\uE000(\d+)\uE001/g, (_, index) => code[Number(index)] || '')
  return text
}

function codeBlockHtml(code, language = '') {
  const label = escapeHtml(language || 'code')
  return `<div class="ux u008 code-copy"><div class="u008-box"><code class="u008-code"><em>${label}</em><code>${escapeHtml(code)}</code></code><button class="u008-btn" type="button" aria-label="复制代码"><svg class="u008-cp" viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/></svg><svg class="u008-ok" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5l4.2 4.2L18.5 8"/></svg></button><span class="u008-tip" role="status"></span></div></div>`
}

function splitTableRow(line) {
  let value = line.trim()
  if (value.startsWith('|')) value = value.slice(1)
  if (value.endsWith('|')) value = value.slice(0, -1)
  return value.split('|').map((cell) => cell.trim())
}

function isTableSeparator(line) {
  if (!line.includes('|') || !line.includes('-')) return false
  const cells = splitTableRow(line)
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell))
}

function isBlockStart(lines, index) {
  const line = lines[index] ?? ''
  return /^\s*```/.test(line)
    || /^\s{0,3}#{1,6}\s+/.test(line)
    || /^\s*>/.test(line)
    || /^\s*([-*+])\s+/.test(line)
    || /^\s*\d+[.)]\s+/.test(line)
    || /^\s*(([-*_])\s*){3,}$/.test(line)
    || (line.includes('|') && isTableSeparator(lines[index + 1] ?? ''))
}

function renderMarkdownUncached(input) {
  const lines = String(input ?? '').replace(/\r\n?/g, '\n').split('\n')
  const out = []
  let index = 0

  function collectParagraph() {
    const parts = []
    while (index < lines.length && lines[index].trim() !== '' && !isBlockStart(lines, index)) {
      parts.push(lines[index])
      index += 1
    }
    if (parts.length) out.push(`<p>${renderInline(parts.join('\n')).replace(/\n/g, '<br>')}</p>`)
  }

  while (index < lines.length) {
    const line = lines[index]

    if (line.trim() === '') {
      index += 1
      continue
    }

    const fence = /^\s*```([\w.+#-]*)\s*$/.exec(line)
    if (fence) {
      const language = fence[1] || ''
      index += 1
      const code = []
      while (index < lines.length && !/^\s*```\s*$/.test(lines[index])) {
        code.push(lines[index])
        index += 1
      }
      if (index < lines.length) index += 1
      out.push(codeBlockHtml(code.join('\n'), language))
      continue
    }

    const heading = /^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line)
    if (heading) {
      const level = Math.min(4, heading[1].length)
      out.push(`<h${level}>${renderInline(heading[2])}</h${level}>`)
      index += 1
      continue
    }

    if (/^\s*(([-*_])\s*){3,}$/.test(line)) {
      out.push('<hr>')
      index += 1
      continue
    }

    if (line.includes('|') && isTableSeparator(lines[index + 1] ?? '')) {
      const headers = splitTableRow(line)
      index += 2
      const rows = []
      while (index < lines.length && lines[index].trim() !== '' && lines[index].includes('|')) {
        rows.push(splitTableRow(lines[index]))
        index += 1
      }
      const head = headers.map((cell) => `<th>${renderInline(cell)}</th>`).join('')
      const body = rows.map((row) => `<tr>${headers.map((_, cellIndex) => `<td>${renderInline(row[cellIndex] || '')}</td>`).join('')}</tr>`).join('')
      out.push(`<div class="table-wrap"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`)
      continue
    }

    if (/^\s*>/.test(line)) {
      const quote = []
      while (index < lines.length && /^\s*>/.test(lines[index])) {
        quote.push(lines[index].replace(/^\s*>\s?/, ''))
        index += 1
      }
      out.push(`<blockquote>${renderInline(quote.join('\n')).replace(/\n/g, '<br>')}</blockquote>`)
      continue
    }

    const unordered = /^(\s*)[-*+]\s+(.*)$/.exec(line)
    const ordered = /^(\s*)\d+[.)]\s+(.*)$/.exec(line)
    if (unordered || ordered) {
      const kind = ordered ? 'ol' : 'ul'
      const items = []
      let allTasks = kind === 'ul'
      const itemPattern = ordered ? /^(\s*)\d+[.)]\s+(.*)$/ : /^(\s*)[-*+]\s+(.*)$/
      while (index < lines.length) {
        const match = itemPattern.exec(lines[index])
        if (!match) break
        let content = match[2]
        let className = ''
        const task = /^\[([ xX])\]\s+(.*)$/.exec(content)
        if (task) {
          content = task[2]
          className = task[1].toLowerCase() === 'x' ? ' class="task-item is-done"' : ' class="task-item"'
        } else {
          allTasks = false
        }
        items.push(`<li${className}>${renderInline(content)}</li>`)
        index += 1
      }
      out.push(`<${kind}${allTasks && items.length > 0 ? ' class="task-list"' : ''}>${items.join('')}</${kind}>`)
      continue
    }

    collectParagraph()
    if (index < lines.length && lines[index] === line) {
      // Defensive fallback: unknown block shape should never stall rendering.
      out.push(`<p>${renderInline(line).replace(/\n/g, '<br>')}</p>`)
      index += 1
    }
  }

  return out.join('\n') || '<p></p>'
}

export function renderMarkdown(input) {
  const key = String(input ?? '')
  if (markdownCache.has(key)) return markdownCache.get(key)
  const html = renderMarkdownUncached(key)
  if (markdownCache.size >= MARKDOWN_CACHE_LIMIT) {
    const first = markdownCache.keys().next().value
    markdownCache.delete(first)
  }
  markdownCache.set(key, html)
  return html
}

// ---------------------------------------------------------------------------
// History normalization and live tool-result pairing
// ---------------------------------------------------------------------------

export function createHistoryAccumulator() {
  return { messages: [], pendingResults: new Map() }
}

function toolResultText(content) {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content.map((item) => (item && item.type === 'text' ? String(item.text ?? '') : '')).join('')
  }
  return ''
}

export function updateToolResult(messages, toolId, text, isError = false, append = false) {
  if (!toolId) return { messages, paired: false }
  for (let messageIndex = messages.length - 1; messageIndex >= 0; messageIndex -= 1) {
    const message = messages[messageIndex]
    let blockIndex = -1
    for (let index = message.blocks.length - 1; index >= 0; index -= 1) {
      const block = message.blocks[index]
      if (block.kind === 'tool' && block.id === toolId && (append || block.pending || block.resultText == null)) {
        blockIndex = index
        break
      }
    }
    if (blockIndex < 0) continue
    const nextMessages = [...messages]
    const nextBlocks = [...message.blocks]
    const previous = nextBlocks[blockIndex]
    const nextText = append ? `${previous.resultText ?? ''}${text}`.slice(-64 * 1024) : text
    nextBlocks[blockIndex] = {
      ...previous,
      resultText: nextText,
      resultError: isError,
      pending: append ? previous.pending : false,
    }
    nextMessages[messageIndex] = { ...message, blocks: nextBlocks }
    return { messages: nextMessages, paired: true }
  }
  return { messages, paired: false }
}

function applyPendingResults(accumulator, message) {
  const pendingForMessage = message.blocks.filter((block) => block.kind === 'tool' && accumulator.pendingResults.has(block.id))
  if (pendingForMessage.length === 0) return message
  let updatedMessages = accumulator.messages
  let blocks = [...message.blocks]
  for (const tool of pendingForMessage) {
    const result = accumulator.pendingResults.get(tool.id)
    accumulator.pendingResults.delete(tool.id)
    const index = blocks.findIndex((block) => block.kind === 'tool' && block.id === tool.id)
    if (index >= 0) {
      blocks[index] = { ...blocks[index], pending: false, resultText: result.text, resultError: result.isError }
    }
    if (updatedMessages !== accumulator.messages) {
      updatedMessages = updatedMessages.map((item) => {
        if (item.id !== message.id) return item
        return { ...item, blocks }
      })
    }
  }
  return { ...message, blocks }
}

export function normalizeHistoryMessage(raw, index = 0) {
  if (!raw || raw.isMeta) return null
  const id = raw.uuid || `history-${index}-${raw.timestamp || ''}`

  if (raw.role === 'system' && raw.subtype === 'compact_boundary') {
    const meta = raw.compactMeta || {}
    return {
      message: { id, role: 'system', systemKind: 'divider', blocks: [], compactMeta: meta, timestamp: raw.timestamp },
      results: [],
    }
  }
  if (raw.role === 'system' && raw.subtype === 'compact_summary') {
    return {
      message: {
        id,
        role: 'system',
        systemKind: 'compactSummary',
        blocks: (raw.blocks || []).map((block) => ({ kind: 'text', text: block.text || '' })),
        timestamp: raw.timestamp,
      },
      results: [],
    }
  }

  const blocks = []
  const results = []
  for (const block of raw.blocks || []) {
    if (block.kind === 'tool_use') {
      blocks.push({
        kind: 'tool',
        id: block.id || `tool-${id}-${blocks.length}`,
        name: block.name || '?',
        input: block.input,
        pending: true,
      })
    } else if (block.kind === 'tool_result') {
      results.push({ id: block.id, text: block.text || '', isError: block.isError === true })
    } else if (block.kind === 'image' && block.src) {
      blocks.push({ kind: 'image', src: block.src })
    } else if ((block.kind === 'text' || block.kind === 'thinking') && block.text) {
      blocks.push({ kind: block.kind, text: block.text })
    }
  }

  return {
    message: blocks.length > 0
      ? {
          id,
          role: raw.role || 'assistant',
          blocks,
          timestamp: raw.timestamp,
          rewindable: raw.rewindable === true,
          messageId: raw.messageId || undefined,
          usageKey: raw.usageKey || undefined,
          usage: raw.usage && typeof raw.usage === 'object' ? raw.usage : undefined,
        }
      : null,
    results,
  }
}

/**
 * Ingest one history page into an accumulator.
 * prepend=true loads an older page and returns the number of prepended messages.
 */
export function ingestHistoryPage(accumulator, rawMessages, { prepend = false } = {}) {
  const target = prepend
    ? { messages: [], pendingResults: new Map(accumulator.pendingResults) }
    : accumulator
  const before = target.messages.length

  for (let index = 0; index < (rawMessages || []).length; index += 1) {
    const normalized = normalizeHistoryMessage(rawMessages[index], index)
    if (!normalized) continue
    const { message, results } = normalized
    if (message) {
      let nextMessage = applyPendingResults(target, message)
      target.messages.push(nextMessage)
    }
    for (const result of results) {
      const updated = updateToolResult(target.messages, result.id, result.text, result.isError, false)
      if (updated.paired) target.messages = updated.messages
      else if (result.id) target.pendingResults.set(result.id, { text: result.text, isError: result.isError })
    }
  }

  const added = target.messages.length - before
  if (prepend) {
    accumulator.messages = [...target.messages, ...accumulator.messages]
    accumulator.pendingResults = target.pendingResults
  }
  return added
}

export function collectTools(messages) {
  const tools = []
  for (const message of messages || []) {
    for (const block of message.blocks || []) {
      if (block.kind !== 'tool') continue
      tools.push({
        id: block.id,
        name: block.name || '?',
        input: block.input,
        summary: summarizeTool(block.name || '?', block.input),
        pending: block.pending !== false,
        resultError: block.resultError === true,
        resultText: block.resultText,
        messageId: message.id,
        timestamp: message.timestamp,
      })
    }
  }
  return tools
}

export function userTextOf(message) {
  return (message?.blocks || []).filter((block) => block.kind === 'text').map((block) => block.text).join('\n')
}

export function cleanLiveUserText(text) {
  let value = String(text || '')
  const tags = []
  value = value.replace(/<agent-desktop-attachments>([\s\S]*?)<\/agent-desktop-attachments>/g, (_, inside) => {
    const pattern = /^\[附件 \d+\]\s+(.+?)\s+\(([^()]+)\)\s*$/gm
    let match
    while ((match = pattern.exec(inside))) {
      tags.push({ kind: 'file', name: match[1].trim(), size: match[2].trim() })
    }
    return ''
  })
  const interrupted = value.includes('[Request interrupted by user]')
  value = value.replace('[Request interrupted by user]', '')
  value = value.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '')
  let cursor = 0
  const pattern = /<(command-name|command-message|command-args|local-command-stdout|local-command-stderr)>([\s\S]*?)<\/\1>/g
  let match
  const plain = []
  while ((match = pattern.exec(value))) {
    const before = value.slice(cursor, match.index).trim()
    if (before) plain.push(before)
    const [, tag, inside] = match
    if (tag === 'command-name' || tag === 'command-message') {
      const command = inside.trim().startsWith('/') ? inside.trim() : `/${inside.trim()}`
      tags.push({ kind: 'command', text: command })
    } else if (tag === 'command-args') {
      if (inside.trim()) plain.push(inside.trim())
    } else if (tag === 'local-command-stdout' || tag === 'local-command-stderr') {
      const cleaned = inside.replace(/\x1b\[[0-9;]*[a-zA-Z]/g, '').trim()
      if (cleaned) tags.push({ kind: tag === 'local-command-stdout' ? 'local-out' : 'local-err', text: cleaned })
    }
    cursor = match.index + match[0].length
  }
  const tail = value.slice(cursor).trim()
  if (tail) plain.push(tail)
  return { interrupted, tags, plain: plain.map((item) => item.replace(/<\/?(?:command-message|command-name|command-args)[^>]*>/g, '').trim()).filter(Boolean).join('\n\n').trim() }
}

export function userMessageComparable(message) {
  const cleaned = cleanLiveUserText(userTextOf(message))
  const names = (message?.blocks || []).filter((block) => block.kind === 'file').map((block) => String(block.name || ''))
  for (const tag of cleaned.tags) {
    if (tag.kind === 'file') names.push(String(tag.name || ''))
  }
  return { text: cleaned.plain.trim(), files: names.join('\u0001') }
}

/**
 * Find the oldest still-pending local echo whose text/files match an incoming
 * user message. CLI user echoes can trail behind several queued local echoes,
 * so every pending echo must be considered instead of only the latest one.
 */
export function findPendingLocalEchoIndex(messages, incomingComparable) {
  if (!Array.isArray(messages) || !incomingComparable) return -1
  for (let index = 0; index < messages.length; index += 1) {
    const message = messages[index]
    if (!message || message.role !== 'user' || message.localEcho !== true) continue
    const comparable = userMessageComparable(message)
    if (comparable.text === incomingComparable.text && comparable.files === incomingComparable.files) return index
  }
  return -1
}
