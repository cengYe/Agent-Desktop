/*
 * Lucian UX/UI Prompt #417 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#417
 * Lucian UX/UI Prompt #452 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#452
 * Lucian UX/UI Prompt #455 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#455
 * Lucian UX/UI Prompt #046 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#046
 * Lucian UX/UI Prompt #416 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#416
 * Lucian UX/UI Prompt #435 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#435
 * Lucian UX/UI Prompt #008 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#008
 * Lucian UX/UI Prompt #429 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#429
 */

import {
  approvalDecision,
  approvalPreview,
  cleanLiveUserText,
  collectTools,
  createHistoryAccumulator,
  dayLabel,
  escapeHtml,
  filterSessions,
  findPendingLocalEchoIndex,
  formatClock,
  formatRelativeTime,
  formatTokens,
  formatToolInput,
  groupSessions,
  ingestHistoryPage,
  localDayKey,
  makeId,
  normalizeHistoryMessage,
  projectName,
  renderMarkdown,
  resolveLiveness,
  resolveStatus,
  sessionInitial,
  sessionMatches,
  statusDescription,
  summarizeTool,
  toolDisplayName,
  updateToolResult,
  userMessageComparable,
  userTextOf,
  EFFORT_LABELS,
  MODEL_LABELS,
  PERMISSION_LABELS,
} from './core.js'

const $ = (selector, root = document) => root.querySelector(selector)
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector))
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
const desktopInspectorQuery = window.matchMedia('(min-width: 1241px)')
const mobileSidebarQuery = window.matchMedia('(max-width: 860px)')

const els = {
  app: $('#app'),
  workspace: $('#workspace'),
  sidebarRoot: $('#sidebarRoot'),
  sidebar: $('#sidebar'),
  sidebarToggle: $('#sidebarToggle'),
  mobileSidebarBtn: $('#mobileSidebarBtn'),
  railNewSession: $('#railNewSession'),
  newSessionBtn: $('#newSessionBtn'),
  sessionSearchRoot: $('#sessionSearchRoot'),
  sessionSearch: $('#sessionSearch'),
  sessionSearchResults: $('#sessionSearchResults'),
  sessionSearchLive: $('#sessionSearchLive'),
  sessionList: $('#sessionList'),
  sessionListEmpty: $('#sessionListEmpty'),
  sessionListLoading: $('#sessionListLoading'),
  backendDot: $('#backendDot'),
  backendLabel: $('#backendLabel'),
  backendSub: $('#backendSub'),
  themeBtnRail: $('#themeBtnRail'),
  sessionTitleBtn: $('#sessionTitleBtn'),
  sessionTitle: $('#sessionTitle'),
  sessionStatusPill: $('#sessionStatusPill'),
  sessionCwd: $('#sessionCwd'),
  sessionBranch: $('#sessionBranch'),
  branchSep: $('#branchSep'),
  paletteBtn: $('#paletteBtn'),
  themeBtn: $('#themeBtn'),
  inspectorToggle: $('#inspectorToggle'),
  inspectorClose: $('#inspectorClose'),
  inspectorWrap: $('#inspectorWrap'),
  sessionMenuBtn: $('#sessionMenuBtn'),
  sessionMenu: $('#sessionMenu'),
  messagesScroll: $('#messagesScroll'),
  historyTop: $('#historyTop'),
  loadOlderBtn: $('#loadOlderBtn'),
  historyCount: $('#historyCount'),
  messageList: $('#messageList'),
  approvalList: $('#approvalList'),
  draftList: $('#draftList'),
  sessionEmpty: $('#sessionEmpty'),
  emptyTitle: $('#emptyTitle'),
  emptyDescription: $('#emptyDescription'),
  emptyNewSession: $('#emptyNewSession'),
  emptyOpenPalette: $('#emptyOpenPalette'),
  quickPrompts: $('#quickPrompts'),
  scrollBottomBtn: $('#scrollBottomBtn'),
  scrollBottomText: $('#scrollBottomText'),
  composerWrap: $('#composerWrap'),
  composer: $('#composer'),
  composerBox: $('#composerBox'),
  pendingApprovalStrip: $('#pendingApprovalStrip'),
  pendingApprovalText: $('#pendingApprovalText'),
  jumpApprovalBtn: $('#jumpApprovalBtn'),
  attachmentTray: $('#attachmentTray'),
  promptInput: $('#promptInput'),
  attachBtn: $('#attachBtn'),
  imageInput: $('#imageInput'),
  modelPill: $('#modelPill'),
  modelLabel: $('#modelLabel'),
  modePill: $('#modePill'),
  modeLabel: $('#modeLabel'),
  effortPill: $('#effortPill'),
  effortLabel: $('#effortLabel'),
  composerMenu: $('#composerMenu'),
  composerSendHint: $('#composerSendHint'),
  sendBtn: $('#sendBtn'),
  composerLive: $('#composerLive'),
  runStatus: $('#runStatus'),
  composerFootnote: $('#composerFootnote'),
  sendModeHint: $('#sendModeHint'),
  inspectorTabs: $('.inspector-tabs'),
  inspectorThumb: $('.inspector-tabs .u416-th'),
  inspectorOverview: $('#inspectorOverview'),
  inspectorTools: $('#inspectorTools'),
  inspectorMeta: $('#inspectorMeta'),
  paletteLayer: $('#paletteLayer'),
  commandPalette: $('#commandPalette'),
  paletteInput: $('#paletteInput'),
  paletteList: $('#paletteList'),
  paletteDone: $('#paletteDone'),
  newSessionModal: $('#newSessionModal'),
  newSessionClose: $('#newSessionClose'),
  newSessionCancel: $('#newSessionCancel'),
  newSessionCreate: $('#newSessionCreate'),
  newSessionCwd: $('#newSessionCwd'),
  directoryGoBtn: $('#directoryGoBtn'),
  directoryQuick: $('#directoryQuick'),
  directoryBrowser: $('#directoryBrowser'),
  newSessionError: $('#newSessionError'),
  newSessionHint: $('#newSessionHint'),
  renameLayer: $('#renameLayer'),
  renameForm: $('#renameForm'),
  renameInput: $('#renameInput'),
  renameCancel: $('#renameCancel'),
  rowMenu: $('#rowMenu'),
  drawerBackdrop: $('#drawerBackdrop'),
  toastRoot: $('#toastRoot'),
  toastRegion: $('#toastRegion'),
  toastLive: $('#toastLive'),
  connectionBanner: $('#connectionBanner'),
  connectionBannerText: $('#connectionBannerText'),
  connectionRetry: $('#connectionRetry'),
  dropOverlay: $('#dropOverlay'),
  appLive: $('#appLive'),
}

function readStoredJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function writeStoredJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {}
}

const storedTheme = localStorage.getItem('agent-desktop.theme')
const initialTheme = storedTheme === 'dark' || storedTheme === 'light'
  ? storedTheme
  : (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')

const state = {
  deskVersion: '1.0.4',
  adapterFor: 'local engine (claude + codex)',
  backendReady: false,
  backendStale: false,
  sessions: [],
  sessionsLoadError: null,
  activeKey: null,
  activeSession: null,
  filter: ['all', 'claude', 'codex'].includes(localStorage.getItem('agent-desktop.filter.v2'))
    ? localStorage.getItem('agent-desktop.filter.v2')
    : 'all',
  query: '',
  searchActive: -1,
  searchList: [],
  config: {
    permissionPolicy: 'ask',
    permissionModes: ['default', 'acceptEdits', 'auto', 'plan', 'bypassPermissions'],
    effortLevels: ['low', 'medium', 'high', 'xhigh', 'max'],
    models: ['haiku', 'sonnet', 'opus', 'fable'],
  },
  modelNames: {},
  codexModels: [],
  backends: {},
  modelSelections: readStoredJson('agent-desktop.models', {}),
  modeSelections: readStoredJson('agent-desktop.modes', {}),
  effortSelections: readStoredJson('agent-desktop.efforts', {}),
  theme: initialTheme,
  sidebarRail: localStorage.getItem('agent-desktop.sidebarRail') === '1',
  inspectorOpen: false,
  ws: null,
  wsConnected: false,
  reconnectTimer: 0,
  reconnectAttempt: 0,
  socketEpoch: 0,
  live: { spawned: false, busy: false, waiting: false, pendingApprovalIds: [] },
  approvals: [],
  initInfo: {},
  permMode: null,
  effort: null,
  selectedModel: null,
  localBusy: false,
  localBusySince: 0,
  lastActivityAt: 0,
  runOutcome: null,
  interruptRequested: false,
  interruptRequestedAt: 0,
  liveNotice: null,
  turnSyncTimer: 0,
  historyAcc: createHistoryAccumulator(),
  historyMeta: { hasMore: false, nextBefore: null, fileBytes: null, count: 0, loadedCount: 0 },
  historyEpoch: 0,
  historyReady: false,
  loadingHistory: false,
  pendingEvents: [],
  seen: new Set(),
  viewEl: null,
  viewKey: '',
  viewRenderedCount: 0,
  viewLastDay: '',
  pendingToolCards: new Set(),
  toolRefreshFrame: 0,
  socketResume: false,
  draft: null,
  liveStreamMsgId: null,
  draftFrame: 0,
  inspectorFrame: 0,
  expandedBlocks: new Set(),
  lastSeq: 0,
  attachments: [],
  composerMenu: null,
  palette: { open: false, items: [], active: 0, closeTimer: 0, doneTimer: 0, actionTimer: 0 },
  newSession: { open: false, backend: 'claude', browsePath: '', selectedPath: '', parent: null, entries: [], home: '', loading: false },
  renameKey: null,
  rowMenuKey: null,
  inspectorTab: 0,
  followBottom: true,
  awayContent: false,
  sessionOrder: new Map(),
  sessionMetaSignatures: new Map(),
  sessionsRefreshTimer: 0,
  inspectorHydrateTimer: 0,
  toast: { toasts: [], open: false, paused: false },
  appReady: false,
}

let toastSequence = 0
const SESSION_VIEW_LIMIT = 8
const sessionViews = new Map()

function announce(message) {
  els.appLive.textContent = ''
  setTimeout(() => {
    els.appLive.textContent = message
  }, 20)
}

async function api(path, options = {}) {
  const { timeoutMs = 0, ...fetchOptions } = options
  const init = { ...fetchOptions, headers: new Headers(fetchOptions.headers || {}) }
  if (init.body != null && !(init.body instanceof FormData) && typeof init.body !== 'string') {
    init.headers.set('content-type', 'application/json')
    init.body = JSON.stringify(init.body)
  }
  let timer = 0
  if (timeoutMs > 0 && !init.signal) {
    const controller = new AbortController()
    init.signal = controller.signal
    timer = window.setTimeout(() => controller.abort(), timeoutMs)
  }
  let response
  try {
    response = await fetch(path, init)
  } catch (error) {
    const timedOut = error?.name === 'AbortError'
    setBackendAvailability(false, timedOut ? '本地引擎响应超时，请稍后重试或重启 Agent-Desktop' : '无法连接桌面服务')
    throw new Error(timedOut ? '请求超时，请检查本地引擎是否仍在运行' : (error?.message || '网络连接失败'))
  } finally {
    if (timer) clearTimeout(timer)
  }
  const contentType = response.headers.get('content-type') || ''
  let payload = null
  if (contentType.includes('json')) {
    try {
      payload = await response.json()
    } catch {}
  } else {
    payload = await response.text().catch(() => '')
  }
  if (!response.ok) {
    const message = payload?.error || payload?.detail || payload || `请求失败 (${response.status})`
    if (response.status === 503) setBackendAvailability(false, '本地引擎尚未就绪')
    throw new Error(String(message))
  }
  return payload
}

function cleanSessionLabel(value) {
  const text = String(value || '').trim()
  if (!text) return ''
  const cleaned = cleanLiveUserText(text)
  const files = cleaned.tags.filter((tag) => tag.kind === 'file').map((tag) => String(tag.name || '')).filter(Boolean)
  const plain = cleaned.plain.trim().split(/\r?\n/)[0].trim()
  if (plain) return plain
  if (files.length) return `附件：${files.join('、')}`
  return ''
}

function getSessionTitle(session) {
  if (!session) return '选择或新建一个会话'
  const title = cleanSessionLabel(session.title)
  if (title) return title.length > 54 ? `${title.slice(0, 54)}…` : title
  const prompt = cleanSessionLabel(session.lastPrompt)
  if (prompt) return prompt.length > 54 ? `${prompt.slice(0, 54)}…` : prompt
  return session.sessionId === 'new' ? '新会话' : '未命名会话'
}

function getSessionByKey(key) {
  return state.sessions.find((session) => session.key === key) || (state.activeSession?.key === key ? state.activeSession : null)
}

function isBusy() {
  if (!state.activeSession) return false
  if (state.localBusy) return true
  const status = resolveStatus(state.activeSession, state.live)
  return status.key === 'busy' || status.key === 'waiting'
}

function formatIdleSpan(ms) {
  const seconds = Math.max(0, Math.round(ms / 1000))
  if (seconds < 60) return `${seconds} 秒`
  return formatElapsed(ms)
}

function currentStageLabel() {
  if (state.approvals.length > 0 || state.live.waiting) return '等待审批'
  const draft = state.draft
  if (draft?.blocks?.length) {
    const last = [...draft.blocks].sort((a, b) => a.idx - b.idx).at(-1)
    if (last.kind === 'thinking') return '思考中'
    if (last.kind === 'tool') return `运行工具 ${toolDisplayName(last.name || '工具')}`
    if (last.kind === 'text') return '正在输出'
  }
  const messages = state.historyAcc.messages
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const message = messages[i]
    if (message.role === 'user') break
    if (message.role !== 'assistant') continue
    const blocks = message.blocks || []
    for (let j = blocks.length - 1; j >= 0; j -= 1) {
      const block = blocks[j]
      if (block.kind === 'tool' && block.pending !== false && block.resultText == null) {
        const name = block.name || '工具'
        const summary = summarizeTool(name, block.input)
        return summary ? `运行工具 ${toolDisplayName(name)} ${summary}` : `运行工具 ${toolDisplayName(name)}`
      }
    }
  }
  return '等待模型响应'
}

function scheduleTurnSync(delay = 800) {
  if (state.turnSyncTimer) clearTimeout(state.turnSyncTimer)
  const epoch = state.socketEpoch
  const sessionKey = state.activeKey
  state.turnSyncTimer = setTimeout(() => {
    state.turnSyncTimer = 0
    if (epoch !== state.socketEpoch || state.activeKey !== sessionKey || !state.activeSession) return
    if (isBusy() || state.loadingHistory) return
    const session = state.activeSession
    if (!session.sessionId || session.sessionId === 'new' || session.dirExists === false) return
    const messages = state.historyAcc.messages
    let lastUser = -1
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === 'user') {
        lastUser = i
        break
      }
    }
    if (lastUser < 0) return
    const hasReply = messages.slice(lastUser + 1).some((message) => message.role === 'assistant' || (message.role === 'system' && message.systemKind === 'error'))
    if (!hasReply) void reloadHistory({ toastMessage: '本轮已结束，正在同步最新结果…' })
  }, delay)
}

function renderRunStatus() {
  const el = els.runStatus
  if (!el) return
  const session = state.activeSession
  const busy = Boolean(session) && isBusy()
  let text = ''
  let stateKey = ''
  if (busy) {
    const serverSince = Number(state.live.busySince) || 0
    const localSince = Number(state.localBusySince) || 0
    const started = serverSince && localSince ? Math.min(serverSince, localSince) : (serverSince || localSince || Date.now())
    const elapsed = formatElapsed(Date.now() - started)
    const activityAt = Math.max(Number(state.live.lastActivityAt) || 0, Number(state.lastActivityAt) || 0, started)
    const idleMs = Math.max(0, Date.now() - activityAt)
    const interrupting = Boolean(state.live.interrupting || state.interruptRequested)
    const notice = state.liveNotice?.text ? String(state.liveNotice.text) : ''
    if (interrupting) {
      const askedAt = Number(state.interruptRequestedAt) || activityAt
      stateKey = 'interrupting'
      text = `正在中断… 已请求 ${formatElapsed(Date.now() - askedAt)} · 已用 ${elapsed}`
      if (notice) text += ` · ${notice}`
    } else if (idleMs >= 120_000) {
      stateKey = 'stalled'
      text = `${notice ? `${notice} · ` : ''}执行中 · 已用 ${elapsed} · 已 ${formatIdleSpan(idleMs)}无新输出，可能卡住，可点击停止后重发 · 当前：${currentStageLabel()}`
    } else if (notice) {
      stateKey = 'stalled'
      text = `${notice} · 已用 ${elapsed} · 当前：${currentStageLabel()}`
    } else if (idleMs >= 20_000) {
      stateKey = 'busy'
      text = `执行中 · 已用 ${elapsed} · 当前：${currentStageLabel()}（已 ${formatIdleSpan(idleMs)}无新输出）`
    } else {
      stateKey = 'busy'
      text = `执行中 · 已用 ${elapsed} · 当前：${currentStageLabel()}`
    }
  } else if (state.runOutcome && session) {
    const outcome = state.runOutcome
    if (outcome.kind === 'ended') {
      stateKey = 'interrupted'
      text = outcome.message ? `会话已结束 · ${outcome.message}` : '会话已结束 · 对话记录已保留'
    } else if (outcome.kind === 'interrupted') {
      stateKey = 'interrupted'
      text = outcome.message ? `本轮已中断：${outcome.message}` : '本轮已中断'
    } else if (outcome.kind === 'error') {
      stateKey = 'error'
      text = outcome.message ? `本轮执行出错：${outcome.message}` : '本轮执行出错'
    } else {
      stateKey = 'completed'
      text = '本轮已完成'
    }
    if (outcome.at && outcome.kind !== 'ended') text += ` · ${formatMessageTimestamp(outcome.at)}`
  } else if (session && Boolean(state.live.spawned || session.managed?.spawned)) {
    stateKey = 'completed'
    text = '会话空闲 · 进程在线'
  }
  const spawned = Boolean(session && (state.live.spawned || session.managed?.spawned))
  const canEnd = Boolean(session && spawned && state.wsConnected)
  el.hidden = !text && !canEnd
  if (text || canEnd) el.dataset.state = stateKey || 'completed'
  else delete el.dataset.state
  el.replaceChildren()
  if (text) {
    const span = document.createElement('span')
    span.className = 'run-status-text'
    span.textContent = text
    el.appendChild(span)
  }
  if (canEnd) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'run-status-end'
    button.textContent = busy ? '强制结束' : '结束会话'
    button.title = busy
      ? '立即中断当前回合并结束会话进程，保留对话记录'
      : '结束当前会话进程，保留对话记录；之后发送新消息会重新启动 CLI 继续此会话'
    button.addEventListener('click', () => void requestEndSession(session))
    el.appendChild(button)
  }
  if (els.composerLive) els.composerLive.textContent = text
}

function applySessionEnded(reason) {
  const idleTimeout = reason === 'idle_timeout'
  state.localBusy = false
  state.localBusySince = 0
  state.interruptRequested = false
  state.interruptRequestedAt = 0
  state.liveNotice = null
  state.approvals = []
  state.live = { ...state.live, spawned: false, busy: false, waiting: false, sessionState: 'idle', interrupting: false, pendingApprovalIds: [] }
  if (state.activeSession) {
    state.activeSession = {
      ...state.activeSession,
      live: undefined,
      managed: { ...(state.activeSession.managed || {}), spawned: false, busy: false, waiting: false },
    }
  }
  state.runOutcome = { kind: 'ended', at: Date.now(), message: idleTimeout ? '空闲超时，已自动回收进程' : '对话记录已保留' }
  if (state.draft) commitDraft()
  pushSystemMessage(
    idleTimeout
      ? '会话空闲超时，已自动结束进程以释放资源；对话记录已保留，发送新消息会自动恢复会话'
      : '会话已结束，对话记录已保留；发送新消息会重新启动 CLI 继续此会话',
    'info',
  )
  renderAllMessages({ forceBottom: true })
  renderHeader()
  updateComposerState()
  renderInspector()
  renderSessionList()
  renderRunStatus()
  scheduleSessionsRefresh(250)
}

async function requestEndSession(session = state.activeSession) {
  const target = typeof session === 'string' ? getSessionByKey(session) : session
  if (!target) return
  try {
    const result = await api('/api/sessions/end', { method: 'POST', body: { key: target.key } })
    if (!result?.ended) {
      showToast('当前会话没有运行中的进程', { duration: 2200 })
      return
    }
    if (target.key === state.activeKey) {
      if (!state.wsConnected) applySessionEnded()
    } else {
      void refreshSessions({ silent: true })
    }
    scheduleSessionsRefresh(250)
    showToast('会话已结束，对话记录已保留', { duration: 2200 })
  } catch (error) {
    showToast(error.message || '结束会话失败', { type: 'error' })
  }
}

function sessionCanInteract(session = state.activeSession) {
  return Boolean(session && session.dirExists !== false && state.wsConnected)
}

function storedValueFor(map, key) {
  return key ? map[key] ?? null : null
}

function selectedModelValue() {
  const key = state.activeKey
  return storedValueFor(state.modelSelections, key) || state.selectedModel || ''
}

function selectedModeValue() {
  const key = state.activeKey
  return state.live.permissionMode || storedValueFor(state.modeSelections, key) || state.permMode || ''
}

function selectedEffortValue() {
  const key = state.activeKey
  return state.live.effort || state.effort || storedValueFor(state.effortSelections, key) || ''
}

function tierForModelName(modelName) {
  if (!modelName) return null
  for (const [tier, info] of Object.entries(state.modelNames || {})) {
    if (info?.id === modelName || info?.name === modelName) return tier
  }
  for (const tier of state.config.models || []) {
    if (tier === modelName) return tier
  }
  return null
}

function modelDisplayValue() {
  const stored = selectedModelValue()
  if (stored) return stored
  const current = state.initInfo.model || state.live.model || ''
  if (state.activeSession?.backend === 'codex') {
    return current || state.codexModels.find((model) => model.isDefault)?.id || state.codexModels[0]?.id || ''
  }
  return tierForModelName(current) || current || ''
}

function modelDisplayLabel() {
  const value = modelDisplayValue()
  if (!value) return '自动模型'
  if (state.activeSession?.backend === 'codex') {
    const model = state.codexModels.find((item) => item.id === value)
    const label = model?.label || value
    return String(label).length > 24 ? `${String(label).slice(0, 24)}…` : String(label)
  }
  if (MODEL_LABELS[value]) return MODEL_LABELS[value]
  return String(value).length > 24 ? `${String(value).slice(0, 24)}…` : String(value)
}

function modelDetailedLabel(value) {
  if (!value) return '自动模型'
  if (state.activeSession?.backend === 'codex') {
    return state.codexModels.find((item) => item.id === value)?.label || value
  }
  if (state.modelNames?.[value]) {
    const info = state.modelNames[value]
    if (info.id && info.id !== value) return `${MODEL_LABELS[value] || value} · ${info.id}`
    if (info.name && info.name !== value) return `${MODEL_LABELS[value] || value} · ${info.name}`
  }
  return MODEL_LABELS[value] || value
}

function modeDisplayLabel() {
  const value = selectedModeValue()
  return value ? (PERMISSION_LABELS[value] || value) : '默认权限'
}

function effortDisplayLabel() {
  const value = selectedEffortValue()
  return value ? `强度 ${EFFORT_LABELS[value] || value}` : '强度自动'
}

function setTheme(theme, persist = true) {
  state.theme = theme === 'dark' ? 'dark' : 'light'
  document.documentElement.dataset.theme = state.theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', state.theme === 'dark' ? '#eeede9' : '#ffffff')
  try { window.chrome?.webview?.postMessage(JSON.stringify({ type: 'theme', theme: state.theme })) } catch {}
  if (persist) localStorage.setItem('agent-desktop.theme', state.theme)
}

function toggleTheme() {
  setTheme(state.theme === 'dark' ? 'light' : 'dark')
  showToast(state.theme === 'dark' ? '已切换到深色主题' : '已切换到浅色主题')
}

function setupNativeShell() {
  const webview = window.chrome?.webview
  if (!webview) return
  document.body.classList.add('native-shell')
  const send = (action) => {
    try { webview.postMessage(JSON.stringify({ type: 'window', action })) } catch {}
  }
  const drag = document.getElementById('nativeTitlebarDrag')
  if (drag) {
    drag.addEventListener('mousedown', (event) => {
      if (event.button !== 0) return
      if (event.detail === 2) {
        send('maximize')
        return
      }
      send('drag')
    })
  }
  $$('#nativeTitlebar [data-window-action]').forEach((button) => {
    button.addEventListener('click', () => send(button.dataset.windowAction))
  })
  try {
    webview.addEventListener('message', (event) => {
      try {
        const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data
        if (data?.type !== 'window-state') return
        document.body.classList.toggle('is-maximized', Boolean(data.maximized))
        const maxBtn = document.getElementById('nativeMaxBtn')
        if (maxBtn) maxBtn.setAttribute('title', data.maximized ? '还原' : '最大化')
      } catch {}
    })
  } catch {}
}

function setBackendAvailability(ready, message = '') {
  state.backendReady = ready
  const staleText = '本地引擎进程还是旧版本，请停止后重新启动 Agent-Desktop'
  if (ready && !state.backendStale) {
    els.connectionBanner.hidden = true
    els.connectionBanner.classList.remove('is-offline')
    els.backendDot.className = 'service-dot is-ok'
  } else if (ready && state.backendStale) {
    els.connectionBanner.hidden = false
    els.connectionBanner.classList.add('is-offline')
    els.connectionBannerText.textContent = staleText
    els.backendDot.className = 'service-dot is-error'
    els.backendLabel.textContent = '本地引擎'
    els.backendSub.textContent = '旧版本进程运行中，请重启桌面程序'
  } else {
    els.connectionBanner.hidden = false
    els.connectionBanner.classList.add('is-offline')
    els.connectionBannerText.textContent = state.backendStale ? staleText : (message || '无法连接本地引擎，正在等待服务恢复…')
    els.backendDot.className = 'service-dot is-error'
    els.backendLabel.textContent = '本地引擎未连接'
    els.backendSub.textContent = state.backendStale ? '旧版本进程运行中，请重启桌面程序' : (message || '请确认 Agent-Desktop 服务正在运行')
  }
}

function updateBackendFooter() {
  if (!state.backendReady || state.backendStale) return
  els.backendDot.className = 'service-dot is-ok'
  els.backendLabel.textContent = '本地引擎'
  const claudeState = state.backends?.claude?.state
  const stateText = claudeState === 'token' || claudeState === 'logged-in' || claudeState === 'ready'
    ? 'Claude 已就绪'
    : claudeState === 'custom-provider'
      ? '自定义模型已就绪'
      : claudeState === 'unauthenticated'
        ? 'Claude 待登录'
        : '本地引擎已连接'
  els.backendSub.textContent = `${stateText} · 仅本机`
}

function scrollToBottom(smooth = false) {
  state.followBottom = true
  state.awayContent = false
  els.scrollBottomBtn.hidden = true
  const top = els.messagesScroll.scrollHeight
  if (smooth && !reducedMotion.matches) els.messagesScroll.scrollTo({ top, behavior: 'smooth' })
  else setScrollInstant(top)
}

function setScrollInstant(top) {
  const el = els.messagesScroll
  const previous = el.style.scrollBehavior
  el.style.scrollBehavior = 'auto'
  el.scrollTop = top
  el.style.scrollBehavior = previous
}

function handleMessagesScroll() {
  const el = els.messagesScroll
  const distance = el.scrollHeight - el.scrollTop - el.clientHeight
  state.followBottom = distance < 120
  if (state.followBottom) {
    state.awayContent = false
    els.scrollBottomBtn.hidden = true
  } else if (state.awayContent) {
    els.scrollBottomBtn.hidden = false
    els.scrollBottomText.textContent = isBusy() ? '有新输出' : '回到最新'
  }
}

function markAwayContent() {
  if (!state.followBottom) {
    state.awayContent = true
    els.scrollBottomBtn.hidden = false
    els.scrollBottomText.textContent = isBusy() ? '有新输出' : '有新消息'
  }
}

function afterNewContent(forceBottom = false) {
  if (forceBottom || state.followBottom) {
    const key = state.activeKey
    requestAnimationFrame(() => {
      if (state.activeKey === key) scrollToBottom(false)
    })
  } else {
    markAwayContent()
  }
}

async function copyText(text, successMessage = '已复制') {
  let ok = false
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      ok = true
    }
  } catch {}
  if (!ok) {
    try {
      const area = document.createElement('textarea')
      area.value = text
      area.style.position = 'fixed'
      area.style.opacity = '0'
      document.body.appendChild(area)
      area.select()
      ok = document.execCommand('copy')
      area.remove()
    } catch {}
  }
  if (ok) showToast(successMessage)
  else showToast('复制失败，请手动选择文本', { type: 'error' })
  return ok
}

// ---------------------------------------------------------------------------
// #435 Toast stack
// ---------------------------------------------------------------------------

const TOAST_HEIGHT = 56
const TOAST_GAP = 8
const TOAST_MAX = 3

function layoutToasts() {
  const live = state.toast.toasts.filter((toast) => !toast.gone)
  const count = live.length
  live.forEach((toast, index) => {
    const depth = count - 1 - index
    const y = state.toast.open ? -depth * (TOAST_HEIGHT + TOAST_GAP) : -depth * 11
    const scale = state.toast.open ? 1 : 1 - depth * 0.055
    toast.el.style.setProperty('--y', `${y}px`)
    toast.el.style.setProperty('--s', scale.toFixed(3))
    toast.el.style.setProperty('--o', depth < TOAST_MAX ? '1' : '0')
    toast.el.style.zIndex = String(20 - depth)
    toast.el.classList.toggle('is-back', !state.toast.open && depth > 0)
  })
  const openHeight = state.toast.open && count > 1
    ? count * TOAST_HEIGHT + (count - 1) * TOAST_GAP
    : TOAST_HEIGHT + 20
  els.toastRegion.style.height = `${openHeight}px`
}

function resumeToastTimer(toast) {
  clearTimeout(toast.timer)
  toast.started = Date.now()
  if (!state.toast.paused) {
    toast.timer = setTimeout(() => {
      if (toast.el.isConnected) dismissToast(toast)
    }, toast.remaining)
  }
}

function animateToastBar(toast, ms) {
  const bar = $('.u435-pb', toast.el)
  bar.innerHTML = `<i style="animation-duration:${ms}ms"></i>`
  toast.remaining = ms
  resumeToastTimer(toast)
}

function dismissToast(toast, direction = 0) {
  if (!toast || toast.gone) return
  toast.gone = true
  clearTimeout(toast.timer)
  const el = toast.el
  if (!el) return
  el.style.pointerEvents = 'none'
  const finish = () => {
    el.remove()
    const index = state.toast.toasts.indexOf(toast)
    if (index >= 0) state.toast.toasts.splice(index, 1)
  }
  layoutToasts()
  if (reducedMotion.matches || !el.animate) {
    finish()
    return
  }
  const y = el.style.getPropertyValue('--y') || '0px'
  const scale = el.style.getPropertyValue('--s') || '1'
  if (direction) {
    const velocity = Math.max(1.2, Math.abs(toast.velocity || 0))
    const duration = Math.max(160, Math.min(320, 380 / velocity))
    el.classList.add('is-drag')
    el.animate([
      { transform: `translate3d(${toast.dx || 0}px,${y},0) scale(${scale})`, opacity: 1 },
      { transform: `translate3d(${direction * 380}px,${y},0) scale(${scale}) rotate(${direction * 6}deg)`, opacity: 0 },
    ], { duration, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' }).onfinish = finish
  } else {
    el.animate([
      { opacity: 1 },
      { transform: `translate3d(0,calc(${y} + 14px),0) scale(${scale * 0.94})`, opacity: 0 },
    ], { duration: 260, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'forwards' }).onfinish = finish
  }
}

function bindToastSwipe(toast) {
  const el = toast.el
  let active = false
  let startX = 0
  let samples = []
  el.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || event.target.closest('button') || toast.gone) return
    active = true
    startX = event.clientX
    toast.dx = 0
    toast.velocity = 0
    samples = [[event.clientX, event.timeStamp]]
    el.classList.add('is-drag')
    try {
      el.setPointerCapture(event.pointerId)
    } catch {}
  })
  el.addEventListener('pointermove', (event) => {
    if (!active) return
    toast.dx = event.clientX - startX
    samples.push([event.clientX, event.timeStamp])
    if (samples.length > 5) samples.shift()
    el.style.setProperty('--x', `${toast.dx.toFixed(1)}px`)
    el.style.opacity = String(Math.max(0.35, 1 - Math.abs(toast.dx) / 320))
  })
  const end = () => {
    if (!active) return
    active = false
    const first = samples[0]
    const last = samples[samples.length - 1]
    toast.velocity = last && first && last[1] > first[1] ? (last[0] - first[0]) / (last[1] - first[1]) : 0
    el.style.opacity = ''
    if (Math.abs(toast.dx) > 80 || Math.abs(toast.velocity) > 0.6) {
      dismissToast(toast, (Math.abs(toast.velocity) > 0.6 ? toast.velocity : toast.dx) > 0 ? 1 : -1)
      return
    }
    el.classList.remove('is-drag')
    el.style.setProperty('--x', '0px')
    toast.dx = 0
  }
  el.addEventListener('pointerup', end)
  el.addEventListener('pointercancel', end)
}

function setToastOpen(open) {
  if (state.toast.open === open) return
  state.toast.open = open
  state.toast.paused = open
  els.toastRegion.classList.toggle('is-paused', open)
  for (const toast of state.toast.toasts) {
    if (toast.gone) continue
    if (open) {
      clearTimeout(toast.timer)
      toast.remaining = Math.max(500, toast.remaining - (Date.now() - toast.started))
    } else {
      resumeToastTimer(toast)
    }
  }
  layoutToasts()
}

function showToast(message, options = {}) {
  const { type = 'success', undoLabel = '', undoText = '已撤销', onUndo = null, duration = 4500 } = options
  const el = document.createElement('div')
  el.className = `u435-t${type === 'error' ? ' is-error' : ''}`
  el.setAttribute('role', 'status')
  el.innerHTML = `
    <span class="u435-ic" aria-hidden="true"><span class="ok"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.2 4.2L18.8 7"/></svg></span><span class="bk"><svg viewBox="0 0 24 24"><path d="M9 14 4.5 9.5 9 5"/><path d="M4.5 9.5h9a5.5 5.5 0 0 1 0 11H11"/></svg></span></span>
    <span class="u435-tx"><b></b><b aria-hidden="true"></b></span>
    <button type="button" class="u435-un"></button>
    <button type="button" class="u435-x" aria-label="关闭通知"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
    <span class="u435-pb" aria-hidden="true"></span>`
  const labels = $$('.u435-tx b', el)
  labels[0].textContent = String(message)
  labels[1].textContent = String(undoText)
  const undo = $('.u435-un', el)
  if (onUndo) {
    undo.textContent = undoLabel || '撤销'
    undo.addEventListener('click', async () => {
      const toast = state.toast.toasts.find((item) => item.el === el)
      if (!toast || toast.undone) return
      toast.undone = true
      el.classList.add('is-undo')
      labels[0].setAttribute('aria-hidden', 'true')
      labels[1].removeAttribute('aria-hidden')
      try {
        await onUndo()
      } catch (error) {
        showToast(error?.message || '撤销失败', { type: 'error' })
      }
      $('.u435-x', el)?.focus({ preventScroll: true })
      animateToastBar(toast, 2000)
    })
  } else {
    undo.hidden = true
  }
  const toast = { id: `toast-${++toastSequence}`, el, remaining: duration, started: 0, timer: 0, gone: false, undone: false }
  $('.u435-x', el).addEventListener('click', () => dismissToast(toast))
  bindToastSwipe(toast)
  state.toast.toasts.push(toast)
  if (!reducedMotion.matches) {
    el.classList.add('is-in')
    el.style.setProperty('--y', '84px')
    el.style.setProperty('--s', '0.9')
    el.style.setProperty('--o', '0')
    el.style.transition = 'none'
    els.toastRegion.appendChild(el)
    void el.offsetWidth
    el.style.transition = ''
  } else {
    els.toastRegion.appendChild(el)
  }
  animateToastBar(toast, duration)
  const live = state.toast.toasts.filter((item) => !item.gone)
  if (live.length > TOAST_MAX) dismissToast(live[0])
  layoutToasts()
  els.toastLive.textContent = String(message)
  return toast
}

els.toastRegion.addEventListener('pointerenter', () => setToastOpen(true))
let toastLeaveTimer = 0
els.toastRegion.addEventListener('pointerleave', () => {
  clearTimeout(toastLeaveTimer)
  toastLeaveTimer = setTimeout(() => {
    if (!els.toastRoot.contains(document.activeElement)) setToastOpen(false)
  }, 120)
})
els.toastRegion.addEventListener('focusin', () => setToastOpen(true))
els.toastRegion.addEventListener('focusout', (event) => {
  if (!els.toastRoot.contains(event.relatedTarget)) setToastOpen(false)
})
els.toastRegion.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return
  const toastEl = event.target.closest('.u435-t')
  const toast = state.toast.toasts.find((item) => item.el === toastEl)
  if (toast && !toast.gone) {
    event.preventDefault()
    event.stopPropagation()
    dismissToast(toast)
  }
})

// ---------------------------------------------------------------------------
// Sidebar: history list, search autocomplete, filters
// ---------------------------------------------------------------------------

function highlightMatch(text, query) {
  const source = String(text ?? '')
  const q = String(query ?? '').trim()
  if (!q) return escapeHtml(source)
  const index = source.toLowerCase().indexOf(q.toLowerCase())
  if (index < 0) return escapeHtml(source)
  return `${escapeHtml(source.slice(0, index))}<mark>${escapeHtml(source.slice(index, index + q.length))}</mark>${escapeHtml(source.slice(index + q.length))}`
}

function updateSessionHighlight() {
  const pill = $('.u417-pl', els.sessionList)
  if (!pill) return
  if (state.sidebarRail && !mobileSidebarQuery.matches) {
    pill.style.opacity = '0'
    return
  }
  const items = $$('[data-session-item]', els.sessionList)
  const active = items.find((item) => item.dataset.sessionItem === state.activeKey)
  if (!active) {
    pill.style.opacity = '0'
    return
  }
  pill.style.opacity = '1'
  pill.style.height = `${active.offsetHeight}px`
  pill.style.setProperty('--py', `${active.offsetTop}px`)
}

function closeSessionSearch() {
  els.sessionSearchRoot.classList.remove('is-open')
  els.sessionSearch.setAttribute('aria-expanded', 'false')
  els.sessionSearch.removeAttribute('aria-activedescendant')
  state.searchList = []
  state.searchActive = -1
}

function paintSessionSearch() {
  const options = $$('.u429-o', els.sessionSearchResults)
  options.forEach((option, index) => {
    option.setAttribute('aria-selected', String(index === state.searchActive))
    option.style.setProperty('--i', String(index))
  })
  const pill = $('.u429-pill', els.sessionSearchRoot)
  if (pill) {
    pill.style.setProperty('--py', `${Math.max(0, state.searchActive) * 40}px`)
    pill.style.setProperty('--po', state.searchActive >= 0 ? '1' : '0')
  }
  if (state.searchActive >= 0) {
    const option = options[state.searchActive]
    if (option) els.sessionSearch.setAttribute('aria-activedescendant', option.id)
  } else {
    els.sessionSearch.removeAttribute('aria-activedescendant')
  }
}

function renderSessionSearchAutocomplete() {
  const query = els.sessionSearch.value.trim()
  state.query = query
  renderSessionList()
  if (!query) {
    closeSessionSearch()
    els.sessionSearchLive.textContent = ''
    return
  }
  const matches = state.sessions
    .filter((session) => sessionMatches(session, state.filter, query))
    .sort((a, b) => sessionOrderTime(b) - sessionOrderTime(a))
    .slice(0, 4)
  state.searchList = matches
  state.searchActive = matches.length ? 0 : -1
  if (!matches.length) {
    els.sessionSearchResults.innerHTML = '<div class="u429-no">没有匹配的历史会话</div>'
    els.sessionSearchLive.textContent = '没有结果'
  } else {
    els.sessionSearchResults.innerHTML = matches.map((session, index) => {
      const title = getSessionTitle(session)
      const status = resolveStatus(session, session.key === state.activeKey ? state.live : {})
      return `<div class="u429-o" role="option" id="session-search-${index}" data-search-index="${index}" aria-selected="false">
        <span class="u429-ic" aria-hidden="true">${sessionInitial(session)}</span>
        <span class="u429-t">${highlightMatch(title, query)}</span>
        <span class="u429-m">${escapeHtml(projectName(session.cwd))} · ${escapeHtml(status.label)}</span>
        <span class="u429-en" aria-hidden="true">↵</span>
      </div>`
    }).join('')
    els.sessionSearchLive.textContent = `${matches.length} 个会话`
  }
  els.sessionSearchRoot.classList.add('is-open')
  els.sessionSearch.setAttribute('aria-expanded', 'true')
  requestAnimationFrame(paintSessionSearch)
}

function chooseSessionSearchResult(index) {
  const session = state.searchList[index]
  if (!session) return
  els.sessionSearch.value = getSessionTitle(session)
  state.query = els.sessionSearch.value.trim()
  closeSessionSearch()
  renderSessionList()
  selectSession(session.key)
}

function sessionOrderTime(session) {
  const key = typeof session === 'string' ? session : session?.key
  const ordered = key ? state.sessionOrder.get(key) : undefined
  if (Number.isFinite(ordered)) return ordered
  return Number(session?.mtime) || 0
}

function withStableSessionTime(session) {
  const mtime = sessionOrderTime(session)
  return mtime === session.mtime ? session : { ...session, mtime }
}

let sessionListRenderFrame = 0

function scheduleSessionListRender() {
  if (sessionListRenderFrame) return
  sessionListRenderFrame = requestAnimationFrame(() => {
    sessionListRenderFrame = 0
    renderSessionList()
  })
}

function markSessionActivity(key = state.activeKey) {
  if (!key) return
  state.sessionOrder.set(key, Date.now())
  scheduleSessionListRender()
}

function syncSessionOrder() {
  const present = new Set()
  for (const session of state.sessions) {
    if (!session?.key) continue
    present.add(session.key)
    const mtime = Number(session.mtime) || 0
    const signature = `${session.title || ''}|${session.lastPrompt || ''}`
    if (!state.sessionOrder.has(session.key)) {
      state.sessionOrder.set(session.key, mtime)
      state.sessionMetaSignatures.set(session.key, signature)
      continue
    }
    const previousSignature = state.sessionMetaSignatures.get(session.key)
    if (previousSignature !== undefined && previousSignature !== signature) {
      state.sessionOrder.set(session.key, Math.max(state.sessionOrder.get(session.key) || 0, mtime))
    }
    state.sessionMetaSignatures.set(session.key, signature)
  }
  for (const key of [...state.sessionOrder.keys()]) {
    if (!present.has(key)) {
      state.sessionOrder.delete(key)
      state.sessionMetaSignatures.delete(key)
    }
  }
}

function renderSessionList() {
  const visible = filterSessions(state.sessions, state.filter, state.query)
    .map(withStableSessionTime)
    .sort((a, b) => (Number(b.mtime) || 0) - (Number(a.mtime) || 0))
  const groups = groupSessions(visible)

  const list = els.sessionList
  let pill = $(':scope > .u417-pl', list)
  if (!pill) {
    pill = document.createElement('li')
    pill.className = 'u417-pl'
    pill.setAttribute('aria-hidden', 'true')
    list.prepend(pill)
  }
  const existingSessions = new Map()
  const existingGroups = new Map()
  for (const node of list.children) {
    if (node === pill) continue
    if (node.classList.contains('u417-session-li') && node.dataset.sessionItem) existingSessions.set(node.dataset.sessionItem, node)
    else if (node.classList.contains('u417-group') && node.dataset.groupId) existingGroups.set(node.dataset.groupId, node)
  }

  const desired = []
  const used = new Set()
  for (const group of groups) {
    let groupNode = existingGroups.get(group.id)
    if (!groupNode) {
      groupNode = document.createElement('li')
      groupNode.className = 'u417-group'
      groupNode.setAttribute('role', 'presentation')
      groupNode.dataset.groupId = group.id
    }
    if (groupNode.textContent !== group.label) groupNode.textContent = group.label
    used.add(groupNode)
    desired.push(groupNode)
    for (const session of group.items) {
      const active = session.key === state.activeKey
      const liveForRow = active && state.wsConnected ? { ...state.live, busy: isBusy() } : {}
      const status = resolveStatus(session, liveForRow)
      const liveness = resolveLiveness(session, liveForRow)
      let node = existingSessions.get(session.key)
      if (!node) {
        node = buildSidebarSessionNode(session, active, status, liveness)
      } else {
        updateSidebarSessionNode(node, session, active, status, liveness)
      }
      used.add(node)
      desired.push(node)
    }
  }

  for (const node of [...list.children]) {
    if (node !== pill && !used.has(node)) node.remove()
  }

  let cursor = pill.nextElementSibling
  let needsReorder = false
  for (const node of desired) {
    if (cursor === node) {
      cursor = cursor.nextElementSibling
    } else {
      needsReorder = true
      break
    }
  }
  if (needsReorder) {
    for (const node of desired) list.appendChild(node)
    list.prepend(pill)
  }

  els.sessionListLoading.hidden = state.appReady
  els.sessionListEmpty.hidden = !(state.appReady && visible.length === 0)
  const emptyTitle = $('b', els.sessionListEmpty)
  const emptyDetail = $('small', els.sessionListEmpty)
  if (emptyTitle) emptyTitle.textContent = state.sessionsLoadError ? '历史会话读取失败' : '没有匹配的会话'
  if (emptyDetail) emptyDetail.textContent = state.sessionsLoadError || '调整搜索词，或新建 Claude / Codex 会话'
  $$('.u417-filter button', els.sidebarRoot).forEach((button) => {
    const selected = button.dataset.sessionFilter === state.filter
    button.classList.toggle('is-active', selected)
    button.setAttribute('aria-selected', String(selected))
  })
  updateSessionHighlight()
}

function buildSidebarSessionNode(session, active, status, liveness) {
  const li = document.createElement('li')
  li.className = 'u417-session-li'
  li.dataset.sessionItem = session.key
  const key = escapeHtml(session.key)
  li.innerHTML = `<div class="u417-session-row">
    <button type="button" class="u417-session-main" data-session-select="${key}" aria-current="${active ? 'page' : 'false'}">
      <span class="u417-av" aria-hidden="true"><span class="u417-av-text"></span><i class="u417-av-dot"></i></span>
      <span class="u417-live" role="img" aria-label=""></span>
      <span class="u417-srow u417-lb">
        <span class="u417-stitle"></span>
        <span class="u417-smeta"><span></span><i></i><span></span></span>
      </span>
    </button>
    <button type="button" class="u417-more u417-lb" data-session-more="${key}" aria-label="会话操作" title="会话操作">
      <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="4" cy="10" r="1.2"/><circle cx="10" cy="10" r="1.2"/><circle cx="16" cy="10" r="1.2"/></svg>
    </button>
  </div>`
  updateSidebarSessionNode(li, session, active, status, liveness)
  return li
}

function updateSidebarSessionNode(node, session, active, status, liveness) {
  const title = getSessionTitle(session)
  const statusClass = status.key === 'busy' ? 'is-busy' : status.key === 'idle' ? 'is-live' : ''
  const runningHint = status.key === 'busy' ? ' · 执行中' : status.key === 'waiting' ? ' · 待审批' : ''
  const row = $('.u417-session-row', node)
  if (row) {
    if (active) row.setAttribute('aria-current', 'page')
    else row.removeAttribute('aria-current')
  }
  const main = $('.u417-session-main', node)
  if (main) {
    main.setAttribute('aria-current', active ? 'page' : 'false')
    if (main.getAttribute('title') !== title) main.setAttribute('title', title)
  }
  const titleEl = $('.u417-stitle', node)
  if (titleEl && titleEl.textContent !== title) titleEl.textContent = title
  const avText = $('.u417-av-text', node)
  if (avText && avText.textContent !== sessionInitial(session)) avText.textContent = sessionInitial(session)
  const dot = $('.u417-av-dot', node)
  if (dot) {
    const nextDot = `u417-av-dot${statusClass ? ` ${statusClass}` : ''}`
    if (dot.className !== nextDot) dot.className = nextDot
  }
  const liveEl = $('.u417-live', node)
  if (liveEl && liveness) {
    const liveClass = liveness.key === 'busy'
      ? 'is-busy'
      : liveness.key === 'waiting'
        ? 'is-waiting'
        : liveness.alive
          ? 'is-alive'
          : ''
    const nextLive = `u417-live${liveClass ? ` ${liveClass}` : ''}`
    if (liveEl.className !== nextLive) liveEl.className = nextLive
    if (liveEl.dataset.live !== liveness.key) liveEl.dataset.live = liveness.key
    const label = liveness.label || ''
    if (liveEl.getAttribute('aria-label') !== label) liveEl.setAttribute('aria-label', label)
    if (liveEl.getAttribute('title') !== label) liveEl.setAttribute('title', label)
  }
  const meta = $('.u417-smeta', node)
  if (meta) {
    const metaSpans = $$('span', meta)
    const project = projectName(session.cwd)
    const timeText = `${formatRelativeTime(session.mtime)}${runningHint}`
    if (metaSpans[0] && metaSpans[0].textContent !== project) metaSpans[0].textContent = project
    if (metaSpans[1] && metaSpans[1].textContent !== timeText) metaSpans[1].textContent = timeText
  }
}

function filterSessionsFromSidebar() {
  closeSessionSearch()
  renderSessionList()
}

// ---------------------------------------------------------------------------
// Header, empty state, composer controls
// ---------------------------------------------------------------------------

function renderHeader() {
  const session = state.activeSession
  els.sessionTitle.textContent = getSessionTitle(session)
  els.sessionTitleBtn.disabled = !session
  els.sessionMenuBtn.disabled = !session
  if (!session) {
    els.sessionCwd.textContent = '尚未选择工作目录'
    els.sessionBranch.hidden = true
    els.branchSep.hidden = true
    els.sessionStatusPill.dataset.state = 'offline'
    $('span', els.sessionStatusPill).textContent = '未选择'
    return
  }
  els.sessionCwd.textContent = session.cwd || '未设置工作目录'
  els.sessionCwd.title = session.cwd || ''
  const branch = session.gitBranch || session.branch
  els.sessionBranch.hidden = !branch
  els.branchSep.hidden = !branch
  if (branch) els.sessionBranch.textContent = branch
  const status = statusDescription(session, state.live, state.wsConnected)
  let pillKey = status.key
  let pillLabel = status.label
  if (!isBusy() && state.wsConnected && state.runOutcome && (status.key === 'idle' || status.key === 'offline')) {
    if (state.runOutcome.kind === 'ended') {
      pillKey = 'interrupted'
      pillLabel = '已结束'
    } else if (state.runOutcome.kind === 'interrupted') {
      pillKey = 'interrupted'
      pillLabel = '已中断'
    } else if (state.runOutcome.kind === 'error') {
      pillKey = 'error'
      pillLabel = '执行出错'
    } else if (state.runOutcome.kind === 'completed' && status.key === 'idle') {
      pillLabel = session.backend === 'codex' ? 'Codex 已完成' : 'Claude 已完成'
    }
  }
  els.sessionStatusPill.dataset.state = pillKey
  $('span', els.sessionStatusPill).textContent = pillLabel
}

function updateEmptyState() {
  const session = state.activeSession
  const hasContent = state.historyAcc.messages.length > 0 || state.draft || state.approvals.length > 0
  const show = !session || !hasContent
  els.sessionEmpty.hidden = !show
  if (!show) return

  if (!session) {
    els.emptyTitle.textContent = '从一个清晰的指令开始'
    els.emptyDescription.textContent = '选择左侧历史会话继续工作，或新建 Claude / Codex 会话。实时输出、工具调用与审批会显示在这里。'
    els.emptyNewSession.textContent = '新建会话'
    els.quickPrompts.hidden = false
    return
  }

  if (state.loadingHistory) {
    els.emptyTitle.textContent = '正在载入历史会话…'
    els.emptyDescription.textContent = `正在从本机读取 ${projectName(session.cwd)} 的会话记录。`
    els.emptyNewSession.textContent = '新建其他会话'
    els.quickPrompts.hidden = true
    return
  }

  if (session.dirExists === false) {
    els.emptyTitle.textContent = '工作目录已不存在'
    els.emptyDescription.textContent = `无法在 ${session.cwd || '原目录'} 启动 ${session.backend === 'codex' ? 'Codex' : 'Claude'}。请新建一个指向有效目录的会话，或归档此会话。`
    els.emptyNewSession.textContent = '新建会话'
    els.quickPrompts.hidden = true
    return
  }

  els.emptyTitle.textContent = session.sessionId === 'new' ? '新会话已就绪' : '从下一条指令继续'
  const agentName = session.backend === 'codex' ? 'Codex' : 'Claude'
  els.emptyDescription.textContent = session.sessionId === 'new'
    ? `当前目录：${session.cwd}。输入第一条指令后，${agentName} 会启动并把会话记录保存在本机。`
    : '这个历史会话还没有可显示的消息。你可以直接发送新指令继续当前会话。'
  els.emptyNewSession.textContent = '新建其他会话'
  els.quickPrompts.hidden = false
}

function growPromptInput() {
  const input = els.promptInput
  const lineHeight = 24
  const maxHeight = 168
  const previous = input.offsetHeight
  input.style.transition = 'none'
  input.style.height = '0px'
  const scrollHeight = input.scrollHeight
  const next = Math.max(48, Math.min(maxHeight, Math.max(lineHeight, scrollHeight)))
  input.style.height = `${previous}px`
  void input.offsetHeight
  input.style.transition = ''
  input.style.height = `${next}px`
  input.style.overflowY = scrollHeight > maxHeight ? 'auto' : 'hidden'
}

function animateModelLabel(label) {
  const mv = $('.u452-mv', els.modelPill)
  const old = $('b:not(.is-out)', mv)
  if (old && old.textContent === label) return
  const next = document.createElement('b')
  next.textContent = label
  next.className = 'is-in'
  mv.appendChild(next)
  const width = Math.min(130, Math.max(24, next.scrollWidth))
  mv.style.width = `${width}px`
  void next.offsetWidth
  next.className = ''
  if (old) {
    old.className = 'is-out'
    setTimeout(() => old.remove(), reducedMotion.matches ? 0 : 520)
  }
  els.modelPill.setAttribute('aria-label', `模型：${label}`)
}

function fileExtOf(name) {
  const match = /\.([a-zA-Z0-9]+)$/.exec(String(name || '').trim())
  return match ? match[1].toLowerCase() : ''
}

function formatFileSize(bytes) {
  const value = Number(bytes) || 0
  if (value <= 0) return '0 B'
  if (value < 1024) return `${value} B`
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(value < 10 * 1024 ? 1 : 0)} KB`
  return `${(value / 1024 / 1024).toFixed(1)} MB`
}

function renderFileChip(file) {
  const name = String(file.name || '文件')
  const ext = String(file.ext || fileExtOf(name)).toUpperCase().slice(0, 4) || 'FILE'
  const size = typeof file.size === 'number' ? formatFileSize(file.size) : String(file.size || '').trim()
  return `<span class="msg-file-chip" title="${escapeHtml(name)}"><span class="msg-file-ic">${escapeHtml(ext)}</span><span class="msg-file-meta"><b>${escapeHtml(name)}</b>${size ? `<small>${escapeHtml(size)}</small>` : ''}</span></span>`
}

function renderAttachments() {
  const attachments = state.attachments
  els.attachmentTray.hidden = attachments.length === 0
  els.attachmentTray.innerHTML = attachments.map((item, index) => item.kind === 'file'
    ? `<div class="attachment-chip is-file" title="${escapeHtml(item.name)}">
        <span class="attachment-file-ic">${escapeHtml(String(item.ext || fileExtOf(item.name)).toUpperCase().slice(0, 4) || 'FILE')}</span>
        <span class="attachment-file-meta"><b>${escapeHtml(item.name)}</b><small>${escapeHtml(formatFileSize(item.size))}</small></span>
        <button type="button" data-remove-attachment="${index}" aria-label="移除 ${escapeHtml(item.name)}">
          <svg viewBox="0 0 12 12" aria-hidden="true"><path d="m3 3 6 6M9 3 3 9"/></svg>
        </button>
      </div>`
    : `<div class="attachment-chip is-image" title="${escapeHtml(item.name)}">
        <img src="${item.dataUrl}" alt="${escapeHtml(item.name)}" />
        <button type="button" data-remove-attachment="${index}" aria-label="移除 ${escapeHtml(item.name)}">
          <svg viewBox="0 0 12 12" aria-hidden="true"><path d="m3 3 6 6M9 3 3 9"/></svg>
        </button>
      </div>`).join('')
}

function updateComposerState() {
  const session = state.activeSession
  const agentName = session?.backend === 'codex' ? 'Codex' : 'Claude'
  const disabled = !session || session.dirExists === false
  const busy = Boolean(session) && isBusy()
  const hasInput = Boolean(els.promptInput.value.trim() || state.attachments.length > 0)
  els.promptInput.disabled = disabled
  els.attachBtn.disabled = disabled
  els.composer.classList.toggle('is-gen', busy)
  const stopMode = busy && !hasInput
  els.composer.classList.toggle('is-stop', stopMode)
  els.modelPill.disabled = disabled
  els.modePill.disabled = disabled
  els.effortPill.disabled = disabled

  let sendDisabled
  let sendLabel
  if (stopMode) {
    sendDisabled = false
    sendLabel = '停止生成'
  } else {
    sendDisabled = busy ? (!hasInput || !state.wsConnected) : (disabled || !hasInput || !state.wsConnected)
    sendLabel = busy ? '发送（加入队列）' : '发送'
  }
  els.sendBtn.setAttribute('aria-disabled', String(sendDisabled))
  els.sendBtn.setAttribute('aria-label', sendLabel)
  els.sendBtn.removeAttribute('title')

  let hint = ''
  if (!session) hint = ''
  else if (session.dirExists === false) hint = '目录不存在'
  else if (!state.wsConnected) hint = '连接中…'
  else if (busy && hasInput) hint = 'Enter 排队'
  else if (busy) hint = 'Esc 停止'
  else if (hasInput) hint = 'Enter 发送'
  els.composerSendHint.textContent = hint

  if (!session) {
    els.promptInput.placeholder = '请先选择或新建一个会话…'
    els.sendModeHint.textContent = '本机执行 · 仅监听 127.0.0.1'
  } else if (session.dirExists === false) {
    els.promptInput.placeholder = '工作目录不存在，无法发送消息'
    els.sendModeHint.textContent = '请新建有效目录会话'
  } else if (busy) {
    els.promptInput.placeholder = '执行中，可继续输入并回车排队；留空按 Enter 或点击方块停止…'
    els.sendModeHint.textContent = '实时操作 · 本地增量刷新'
  } else {
    els.promptInput.placeholder = `向 ${agentName} 发送指令… Enter 发送，Shift+Enter 换行`
    els.sendModeHint.textContent = '忙碌时输入内容回车会排队发送'
  }

  animateModelLabel(modelDisplayLabel())
  els.modeLabel.textContent = modeDisplayLabel()
  els.effortLabel.textContent = effortDisplayLabel()
  els.modePill.title = `权限模式：${modeDisplayLabel()}`
  els.effortPill.title = `思考强度：${effortDisplayLabel()}`

  const pending = state.approvals.length
  els.pendingApprovalStrip.hidden = pending === 0
  if (pending > 0) els.pendingApprovalText.textContent = `有 ${pending} 个操作等待你的审批`

  const status = session ? statusDescription(session, state.live, state.wsConnected) : null
  els.composerFootnote.dataset.state = status?.key || 'offline'
  const footDot = $('.foot-dot', els.composerFootnote)
  if (footDot) footDot.style.background = status?.key === 'busy' ? 'var(--accent)' : status?.key === 'waiting' ? 'var(--warn)' : 'var(--mint)'
  renderRunStatus()
}

function composerModelItems() {
  if (state.activeSession?.backend === 'codex') {
    const items = state.codexModels.map((model) => ({
      value: model.id,
      label: model.label || model.id,
      detail: model.description || 'Codex 模型',
      selected: String(modelDisplayValue()) === String(model.id),
    }))
    if (items.length) return items
    const value = modelDisplayValue() || 'default'
    return [{ value, label: modelDisplayLabel(), detail: '当前 Codex provider 模型', selected: true }]
  }
  const items = []
  const values = state.config.models?.length ? state.config.models : ['haiku', 'sonnet', 'opus', 'fable']
  for (const value of values) {
    const info = state.modelNames?.[value]
    const detail = info?.id || info?.name || 'Claude 模型档位'
    items.push({
      value,
      label: MODEL_LABELS[value] || value,
      detail,
      selected: String(modelDisplayValue()) === String(value),
    })
  }
  return items
}

function composerModeItems() {
  const descriptions = {
    default: '每次执行前请求授权',
    acceptEdits: '自动接受文件编辑',
    auto: '自动判断并执行',
    plan: '只规划，不直接修改',
    bypassPermissions: '跳过工具权限询问',
  }
  return (state.config.permissionModes || Object.keys(PERMISSION_LABELS)).map((value) => ({
    value,
    label: PERMISSION_LABELS[value] || value,
    detail: descriptions[value] || value,
    selected: selectedModeValue() === value,
  }))
}

function composerEffortItems() {
  if (state.activeSession?.backend === 'codex') {
    const model = state.codexModels.find((item) => item.id === modelDisplayValue()) || state.codexModels[0]
    const efforts = Array.isArray(model?.efforts) ? model.efforts : []
    if (efforts.length) {
      return efforts.map((effort) => ({
        value: effort.value,
        label: EFFORT_LABELS[effort.value] || effort.value,
        detail: effort.description || `Codex reasoning effort: ${effort.value}`,
        selected: selectedEffortValue() === effort.value,
      }))
    }
  }
  return (state.config.effortLevels || Object.keys(EFFORT_LABELS)).map((value) => ({
    value,
    label: EFFORT_LABELS[value] || value,
    detail: `CLAUDE_CODE_EFFORT_LEVEL=${value}`,
    selected: selectedEffortValue() === value,
  }))
}

function closeComposerMenu() {
  state.composerMenu = null
  els.composerMenu.hidden = true
  els.modelPill.setAttribute('aria-expanded', 'false')
  els.modePill.setAttribute('aria-expanded', 'false')
  els.effortPill.setAttribute('aria-expanded', 'false')
}

function openComposerMenu(kind) {
  if (state.composerMenu === kind) {
    closeComposerMenu()
    return
  }
  if (!state.activeSession) return
  state.composerMenu = kind
  const title = kind === 'model' ? '选择模型' : kind === 'mode' ? '权限模式' : '思考强度'
  const items = kind === 'model' ? composerModelItems() : kind === 'mode' ? composerModeItems() : composerEffortItems()
  els.composerMenu.innerHTML = `<div class="composer-menu-title">${escapeHtml(title)}</div>${items.map((item) => `
    <button type="button" role="option" data-menu-value="${escapeHtml(item.value)}" aria-selected="${item.selected}">
      <b>${escapeHtml(item.label)}</b><small>${escapeHtml(item.detail)}</small>
    </button>`).join('')}`
  els.composerMenu.hidden = false
  const anchor = kind === 'model' ? els.modelPill : kind === 'mode' ? els.modePill : els.effortPill
  const composerRect = els.composer.getBoundingClientRect()
  const anchorRect = anchor.getBoundingClientRect()
  const desired = anchorRect.left - composerRect.left
  const maxLeft = Math.max(8, els.composer.clientWidth - 230)
  els.composerMenu.style.left = `${Math.max(8, Math.min(maxLeft, desired))}px`
  els.modelPill.setAttribute('aria-expanded', String(kind === 'model'))
  els.modePill.setAttribute('aria-expanded', String(kind === 'mode'))
  els.effortPill.setAttribute('aria-expanded', String(kind === 'effort'))
}

function sendControl(kind, value) {
  if (!state.wsConnected) {
    showToast('当前未连接，无法更新会话设置', { type: 'error' })
    return false
  }
  if (kind === 'model') {
    state.selectedModel = value
    state.modelSelections[state.activeKey] = value
    writeStoredJson('agent-desktop.models', state.modelSelections)
    state.ws?.send(JSON.stringify({ kind: 'control', subtype: 'set_model', extra: { model: value } }))
  } else if (kind === 'mode') {
    state.permMode = value
    state.modeSelections[state.activeKey] = value
    writeStoredJson('agent-desktop.modes', state.modeSelections)
    state.ws?.send(JSON.stringify({ kind: 'control', subtype: 'set_permission_mode', extra: { mode: value } }))
  } else if (kind === 'effort') {
    state.effort = value
    state.effortSelections[state.activeKey] = value
    writeStoredJson('agent-desktop.efforts', state.effortSelections)
    state.ws?.send(JSON.stringify({ kind: 'update_env', variables: { CLAUDE_CODE_EFFORT_LEVEL: value } }))
  }
  return true
}

function chooseComposerMenuValue(value) {
  const kind = state.composerMenu
  closeComposerMenu()
  if (!kind || !sendControl(kind, value)) return
  const labels = kind === 'model' ? MODEL_LABELS[value] || value : kind === 'mode' ? PERMISSION_LABELS[value] || value : EFFORT_LABELS[value] || value
  showToast(kind === 'model' ? `模型已切换为 ${labels}` : kind === 'mode' ? `权限模式已切换为 ${labels}` : `思考强度已设为 ${labels}`)
  updateComposerState()
  renderInspector()
}

// ---------------------------------------------------------------------------
// Inspector #416 content
// ---------------------------------------------------------------------------

function getDraftMessage() {
  if (!state.draft || !state.draft.blocks?.length) return null
  const blocks = draftBlocksForRender()
  return blocks.length ? { id: 'draft', role: 'assistant', blocks, timestamp: new Date().toISOString() } : null
}

function draftBlocksForRender() {
  if (!state.draft) return []
  const blocks = []
  for (const item of [...state.draft.blocks].sort((a, b) => a.idx - b.idx)) {
    if (item.kind === 'tool') {
      let input
      try {
        input = item.jsonBuf ? JSON.parse(item.jsonBuf) : {}
      } catch {
        input = { raw: item.jsonBuf || '' }
      }
      blocks.push({ kind: 'tool', id: item.toolId || `draft-tool-${item.idx}`, name: item.name || '…', input, pending: true })
    } else if (item.kind === 'thinking') {
      if (item.text) blocks.push({ kind: 'thinking', text: item.text })
    } else if (item.text) {
      blocks.push({ kind: 'text', text: item.text })
    }
  }
  return blocks
}

function statusIconSvg(key) {
  if (key === 'waiting') return '<path d="M10 3.5 17 16H3L10 3.5Z"/><path d="M10 7.7v3.8M10 14h.01"/>'
  if (key === 'busy') return '<path d="M4.5 10a5.5 5.5 0 1 1 2.2 4.4"/><path d="M3.7 12.7 4.5 10l2.7.8"/>'
  if (key === 'idle') return '<path d="M4 10.2 8 14l8-8.3"/>'
  return '<circle cx="10" cy="10" r="6.5"/><path d="M10 6.7v3.8M10 13.2h.01"/>'
}

function renderInspector() {
  const session = state.activeSession
  const tools = collectTools([...state.historyAcc.messages, ...(getDraftMessage() ? [getDraftMessage()] : [])])
  const usage = state.live.usage || session?.managed?.usage || {}
  const context = state.live.context || session?.managed?.context
  const status = session ? statusDescription(session, state.live, state.wsConnected) : { key: 'offline', label: '未选择会话' }
  const modelValue = modelDisplayValue()

  if (!session) {
    els.inspectorOverview.innerHTML = `<div class="inspector-empty"><svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8 10h8M8 14h5"/></svg><b>尚未选择会话</b><small>选择一个历史会话后，这里会显示运行状态、上下文占用和工具轨迹。</small></div>`
    els.inspectorTools.innerHTML = els.inspectorOverview.innerHTML
    els.inspectorMeta.innerHTML = els.inspectorOverview.innerHTML
    return
  }

  const used = Number(context?.usedTokens) || 0
  const windowSize = Number(context?.windowSize) || 0
  const percent = windowSize > 0 ? Math.max(0, Math.min(100, Math.round((used / windowSize) * 100))) : 0
  const description = status.key === 'busy'
    ? (state.live.tailing ? '正在跟踪外部 CLI 会话的新消息' : `正在执行 · ${state.live.clients ?? 0} 个客户端同步`)
    : status.key === 'waiting'
      ? `${state.approvals.length || 1} 个操作等待审批`
      : status.key === 'idle'
        ? (state.live.spawned ? 'Claude 进程在线，可立即继续' : '已加载历史，将在发送时启动 CLI')
        : '发送首条消息时按需启动 Claude'

  els.inspectorOverview.innerHTML = `
    <div class="inspector-state is-${status.key}">
      <span class="inspector-state-icon" aria-hidden="true"><svg viewBox="0 0 20 20">${statusIconSvg(status.key)}</svg></span>
      <div><b>${escapeHtml(status.label)}</b><small>${escapeHtml(description)}</small></div>
      <i class="inspector-state-pulse" aria-hidden="true"></i>
    </div>
    <div class="inspector-card" style="margin-top:10px">
      <div class="inspector-card-head"><b>上下文窗口</b><small>${context ? `${percent}% USED` : 'WAITING FOR TURN'}</small></div>
      ${context
        ? `<div class="context-number"><b>${percent}%</b><span>${formatTokens(used)} / ${formatTokens(windowSize)} tokens</span></div>
           <div class="context-bar"><i style="width:${percent}%"></i></div>
           <div class="context-caption"><span>输入 ${formatTokens(context.inputTokens)}</span><span>缓存读取 ${formatTokens(context.cacheReadTokens)}</span></div>`
        : '<div class="inspector-note">完成一轮对话后，这里会显示 Claude 当前上下文窗口占用。</div>'}
    </div>
    <div class="inspector-card">
      <div class="inspector-card-head"><b>累计用量</b><small>SESSION TOTAL</small></div>
      <div class="usage-grid">
        <div class="usage-cell"><span>INPUT</span><b>${formatTokens(usage.inputTokens)}</b></div>
        <div class="usage-cell"><span>OUTPUT</span><b>${formatTokens(usage.outputTokens)}</b></div>
        <div class="usage-cell"><span>CACHE READ</span><b>${formatTokens(usage.cacheReadTokens)}</b></div>
        <div class="usage-cell"><span>REASONING</span><b>${formatTokens(usage.reasoningTokens)}</b></div>
      </div>
    </div>
    <div class="inspector-card">
      <div class="inspector-card-head"><b>当前运行参数</b><small>RUNTIME</small></div>
      <div class="inspector-kv">
        <div class="inspector-kv-row"><span>模型</span><b>${escapeHtml(modelDetailedLabel(modelValue))}</b></div>
        <div class="inspector-kv-row"><span>权限</span><b>${escapeHtml(modeDisplayLabel())}</b></div>
        <div class="inspector-kv-row"><span>思考强度</span><b>${escapeHtml(effortDisplayLabel().replace('强度 ', ''))}</b></div>
        <div class="inspector-kv-row"><span>后台任务</span><b>${state.live.activeTaskCount ?? session.managed?.activeTaskCount ?? 0} 个</b></div>
        ${state.live.goal?.condition || state.activeSession?.managed?.goal?.condition ? `<div class="inspector-kv-row"><span>目标</span><b>${escapeHtml(state.live.goal?.condition || session.managed.goal.condition)}</b></div>` : ''}
      </div>
    </div>
    ${state.approvals.length ? `<div class="inspector-note">审批请求来自本机 CLI；允许或拒绝后会立即回传给正在运行的会话。</div>` : ''}`

  const orderedTools = [...tools].reverse()
  if (!orderedTools.length) {
    els.inspectorTools.innerHTML = `<div class="inspector-empty"><svg viewBox="0 0 24 24"><path d="m5 8 5 4-5 4M12.5 16.5H19"/></svg><b>还没有工具调用</b><small>Claude 执行命令、读写文件或搜索代码后，会在这里形成可跳转的工具轨迹。</small></div>`
  } else {
    els.inspectorTools.innerHTML = `<div class="inspector-card-head" style="padding:3px 3px 2px"><b>工具轨迹</b><small>${orderedTools.length} CALLS</small></div>
      <div class="tool-traces">${orderedTools.map((tool) => {
        const stateKey = tool.resultError ? 'error' : tool.pending ? 'running' : 'done'
        const stateLabel = stateKey === 'error' ? '失败' : stateKey === 'running' ? '运行中' : '完成'
        return `<button type="button" class="tool-trace-btn is-${stateKey}" data-tool-jump="${escapeHtml(tool.id)}">
          <span class="tool-trace-ic" aria-hidden="true"><svg viewBox="0 0 20 20"><path d="m4.5 6.5 3.7 3.5-3.7 3.5M10 13.5h5"/></svg></span>
          <span class="tool-trace-main"><b>${escapeHtml(tool.name)}</b><small>${escapeHtml(tool.summary)}</small></span>
          <span class="tool-trace-state">${stateLabel}</span>
        </button>`
      }).join('')}</div>`
  }

  const metaRows = [
    ['工作目录', session.cwd || '未设置', 'mono wrap'],
    ['项目', projectName(session.cwd), ''],
    ['分支', session.gitBranch || session.branch || '—', 'mono'],
    ['来源', session.backend === 'codex' ? 'Codex' : 'Claude', ''],
    ['会话 ID', session.sessionId || 'new', 'mono wrap'],
    ['会话键', session.key, 'mono wrap'],
    ['最后更新', session.mtime ? formatRelativeTime(session.mtime) : '—', ''],
    ['文件大小', session.sizeBytes ? `${(session.sizeBytes / 1024).toFixed(1)} KB` : '—', 'mono'],
  ]
  const slashCommands = Array.isArray(state.live.slashCommands) ? state.live.slashCommands : (Array.isArray(session.managed?.slashCommands) ? session.managed.slashCommands : [])
  els.inspectorMeta.innerHTML = `
    <div class="inspector-card">
      <div class="inspector-card-head"><b>会话信息</b><small>METADATA</small></div>
      <div class="inspector-kv">${metaRows.map(([key, value, cls]) => `<div class="inspector-kv-row"><span>${escapeHtml(key)}</span><b class="${cls}">${escapeHtml(value)}</b></div>`).join('')}</div>
      <button type="button" class="inspector-copy-btn" data-copy-cwd>复制工作目录</button>
    </div>
    ${slashCommands.length ? `<div class="inspector-card"><div class="inspector-card-head"><b>可用斜杠命令</b><small>${slashCommands.length} COMMANDS</small></div><div class="slash-list">${slashCommands.slice(0, 10).map((command) => `<div class="slash-item"><code>/${escapeHtml(command.name || command)}</code><span>${escapeHtml(command.description || 'Claude 命令')}</span></div>`).join('')}</div></div>` : ''}
    <div class="inspector-card"><div class="inspector-note">本地引擎直接驱动本机 Claude Code / Codex CLI，仅监听 127.0.0.1。</div></div>`
}

function scheduleInspectorRender() {
  if (state.inspectorFrame) return
  state.inspectorFrame = requestAnimationFrame(() => {
    state.inspectorFrame = 0
    renderInspector()
  })
}

function inspectorThumb(index, direction = 1) {
  const tabs = $$('.u416-tab', els.inspectorTabs)
  const tab = tabs[index]
  if (!tab || !els.inspectorThumb) return
  const width = els.inspectorTabs.clientWidth
  els.inspectorThumb.style.setProperty('--tl', direction > 0 ? '0.62s' : '0.38s')
  els.inspectorThumb.style.setProperty('--tr', direction > 0 ? '0.38s' : '0.62s')
  els.inspectorThumb.style.setProperty('--l', `${tab.offsetLeft}px`)
  els.inspectorThumb.style.setProperty('--r', `${width - tab.offsetLeft - tab.offsetWidth}px`)
}

function selectInspectorTab(index, focus = false) {
  const tabs = $$('.u416-tab', els.inspectorTabs)
  const panels = [els.inspectorOverview, els.inspectorTools, els.inspectorMeta]
  const target = (index + tabs.length) % tabs.length
  const direction = target >= state.inspectorTab ? 1 : -1
  const oldPanel = panels[state.inspectorTab]
  const newPanel = panels[target]
  if (oldPanel && target !== state.inspectorTab) {
    oldPanel.style.setProperty('--d', String(-direction))
    oldPanel.classList.remove('is-on')
    newPanel.style.transition = 'none'
    newPanel.style.setProperty('--d', String(direction))
    void newPanel.offsetWidth
    newPanel.style.transition = ''
    newPanel.classList.add('is-on')
  }
  tabs.forEach((tab, tabIndex) => {
    tab.setAttribute('aria-selected', String(tabIndex === target))
    tab.tabIndex = tabIndex === target ? 0 : -1
  })
  state.inspectorTab = target
  inspectorThumb(target, direction)
  if (focus) tabs[target]?.focus({ preventScroll: true })
}

// ---------------------------------------------------------------------------
// Conversation rendering
// ---------------------------------------------------------------------------

function captureOpenDetails() {
  $$('details[data-block-key]', els.messageList).forEach((details) => {
    const key = details.dataset.blockKey
    if (details.open) state.expandedBlocks.add(key)
    else state.expandedBlocks.delete(key)
  })
}

function detailIsOpen(key, defaultValue = false) {
  return state.expandedBlocks.has(key) || defaultValue
}

function formatMessageTimestamp(value) {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const time = date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
  const datePart = `${date.getMonth() + 1}月${date.getDate()}日`
  const today = new Date()
  return date.getFullYear() === today.getFullYear() ? `${datePart} ${time}` : `${date.getFullYear()}年${datePart} ${time}`
}

function formatElapsed(ms) {
  if (!Number.isFinite(ms) || ms < 0) return ''
  if (ms < 1000) return '不到 1 秒'
  const seconds = ms / 1000
  if (seconds < 10) return `${seconds.toFixed(1)} 秒`
  if (ms < 60000) return `${Math.round(seconds)} 秒`
  const total = Math.round(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60
  if (hours) return `${hours} 小时 ${minutes} 分 ${secs} 秒`
  return `${minutes} 分 ${secs} 秒`
}

function assistantTurnTiming(message) {
  if (!message?.timestamp) return null
  const end = Date.parse(message.timestamp)
  if (!Number.isFinite(end)) return null
  const messages = state.historyAcc.messages
  const index = messages.findIndex((item) => item.id === message.id)
  if (index <= 0) return null
  for (let i = index - 1; i >= 0; i -= 1) {
    const prev = messages[i]
    if (prev.role !== 'user' || !prev.timestamp) continue
    const start = Date.parse(prev.timestamp)
    if (!Number.isFinite(start) || end < start) return null
    return { ms: end - start, start, end }
  }
  return null
}

function renderUserMessage(message) {
  const allBlocks = message.blocks || []
  const images = allBlocks.filter((block) => block.kind === 'image' && block.src)
  const fileBlocks = allBlocks.filter((block) => block.kind === 'file')
  const textBlocks = allBlocks.filter((block) => block.kind === 'text')
  const cleaned = textBlocks.map((block) => cleanLiveUserText(block.text))
  const plain = cleaned.map((item) => item.plain).filter(Boolean).join('\n\n').trim()
  const tags = cleaned.flatMap((item) => item.tags)
  const fileTags = tags.filter((tag) => tag.kind === 'file')
  const otherTags = tags.filter((tag) => tag.kind !== 'file')
  const files = [...fileBlocks, ...fileTags]
  const interrupted = cleaned.some((item) => item.interrupted)
  if (!plain && !images.length && !files.length && !otherTags.length && !interrupted) return ''

  const copyText = cleaned.map((item) => item.plain).filter(Boolean).join('\n\n').trim()
  const imageHtml = images.length
    ? `<div class="msg-images">${images.map((image) => `<img src="${escapeHtml(image.src)}" alt="用户上传的图片" loading="lazy" />`).join('')}</div>`
    : ''
  const fileHtml = files.length
    ? `<div class="msg-files">${files.map(renderFileChip).join('')}</div>`
    : ''
  const tagHtml = otherTags.map((tag) => {
    if (tag.kind === 'command') return `<p><code class="inline-code">${escapeHtml(tag.text)}</code></p>`
    return `<pre class="user-command-output">${escapeHtml(tag.text)}</pre>`
  }).join('')
  const bodyHtml = `${imageHtml}${fileHtml}${plain ? renderMarkdown(plain) : ''}${tagHtml}${interrupted ? '<div class="system-row"><span class="system-chip"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5 5 15"/></svg>已中断</span></div>' : ''}`
  const timeText = message.timestamp ? formatMessageTimestamp(message.timestamp) : ''
  const fullTime = message.timestamp ? new Date(message.timestamp).toLocaleString('zh-CN', { hour12: false }) : ''
  const timeHtml = timeText ? `<span class="msg-time" title="${escapeHtml(fullTime)}">${escapeHtml(timeText)}</span>` : ''
  return `<div class="msg-row user-row" data-message-id="${escapeHtml(message.id)}">
    <div class="msg-user-card">
      <div class="msg-user-top"><span class="msg-role">Zeng</span>${timeHtml}${copyText ? `<button type="button" class="msg-copy-btn" data-copy-message="${escapeHtml(message.id)}" aria-label="复制消息"><svg viewBox="0 0 20 20" aria-hidden="true"><rect x="7" y="7" width="9" height="9" rx="2"/><path d="M13 7V5.5A1.5 1.5 0 0 0 11.5 4h-6A1.5 1.5 0 0 0 4 5.5v6A1.5 1.5 0 0 0 5.5 13H7"/></svg>复制</button>` : ''}</div>
      <div class="markdown-body">${bodyHtml}</div>
    </div>
  </div>`
}

function renderToolBlock(block, messageId, index) {
  const key = `tool:${block.id}`
  const pending = block.pending !== false && block.resultText == null
  const isError = block.resultError === true
  const stateClass = isError ? 'is-error' : pending ? 'is-running' : 'is-done'
  const stateTitle = isError ? '执行失败' : pending ? '正在运行' : '执行完成'
  const open = state.expandedBlocks.has(key)
  const inputText = formatToolInput(block.name || '?', block.input)
  const resultText = block.resultText == null ? '' : String(block.resultText)
  const clippedResult = resultText.length > 30_000 ? `${resultText.slice(0, 30_000)}\n\n…（结果较长，已截断显示）` : resultText
  const resultSection = pending
    ? '<div class="tool-result-empty">工具正在执行，等待返回结果…</div>'
    : resultText
      ? `<div class="tool-section${isError ? ' is-error' : ''}"><span>${isError ? '错误输出' : '执行结果'}</span><pre>${escapeHtml(clippedResult || '(空)')}</pre></div>`
      : '<div class="tool-result-empty">工具已返回，没有文本输出。</div>'
  const stateIcon = stateClass === 'is-running'
    ? ''
    : stateClass === 'is-error'
      ? '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5 5 15"/></svg>'
      : '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4.2 10.2 7.8 14l8-8.2"/></svg>'
  return `<details class="tool-card${isError ? ' is-error' : ''}" data-block-key="${escapeHtml(key)}" data-tool-id="${escapeHtml(block.id)}"${open ? ' open' : ''}>
    <summary>
      <span class="tool-state ${stateClass}" title="${stateTitle}" aria-label="${stateTitle}">${stateIcon}</span>
      <span class="tool-head-main"><span class="tool-name" title="${escapeHtml(block.name || '?')}">${escapeHtml(toolDisplayName(block.name || '?'))}</span><span class="tool-summary">${escapeHtml(summarizeTool(block.name || '?', block.input))}</span></span>
    </summary>
    <div class="tool-body">
      <div class="tool-section"><span>输入</span><pre>${escapeHtml(inputText || '{}')}</pre></div>
      ${resultSection}
    </div>
  </details>`
}

function renderAssistantMessage(message, options = {}) {
  const draft = options.draft === true
  const isCodex = state.activeSession?.backend === 'codex'
  const assistantName = isCodex ? 'Codex' : 'Claude'
  const htmlBlocks = []
  const blocks = message.blocks || []
  blocks.forEach((block, index) => {
    if (block.kind === 'thinking') {
      const key = `${message.id}:thinking:${index}`
      const open = detailIsOpen(key, false)
      const isLiveThinking = draft && !open && index === blocks.length - 1
      const title = isLiveThinking ? '思考中' : '思考过程'
      htmlBlocks.push(`<details class="thinking-card${isLiveThinking ? ' is-live' : ''}" data-block-key="${escapeHtml(key)}"${open ? ' open' : ''}>
        <summary><span class="thinking-ic" aria-hidden="true">✦</span><span class="thinking-title">${title}</span></summary>
        <pre class="thinking-body">${escapeHtml(block.text)}</pre>
      </details>`)
    } else if (block.kind === 'tool') {
      htmlBlocks.push(renderToolBlock(block, message.id, index))
    } else if (block.kind === 'image' && block.src) {
      htmlBlocks.push(`<img class="assistant-image" src="${escapeHtml(block.src)}" alt="会话图片" loading="lazy" />`)
    } else if (block.kind === 'text' && block.text) {
      const isStreamingText = draft && index === blocks.length - 1
      htmlBlocks.push(`<div class="markdown-body${isStreamingText ? ' is-streaming' : ''}">${renderMarkdown(block.text)}${isStreamingText ? '<span class="stream-caret" aria-hidden="true"></span>' : ''}</div>`)
    }
  })
  if (!htmlBlocks.length) return ''
  const hasAnswer = blocks.some((block) => (block.kind === 'text' && block.text) || (block.kind === 'image' && block.src))
  const timing = hasAnswer && !draft ? assistantTurnTiming(message) : null
  const answerText = blocks.filter((block) => block.kind === 'text' && block.text).map((block) => block.text).join('\n\n').trim()
  const outputTime = message.timestamp ? formatMessageTimestamp(message.timestamp) : ''
  const footParts = []
  const pushFoot = (html) => {
    if (footParts.length) footParts.push('<span class="assistant-foot-sep" aria-hidden="true">·</span>')
    footParts.push(html)
  }
  if (timing) {
    pushFoot(`<span class="assistant-duration" title="开始 ${escapeHtml(formatMessageTimestamp(timing.start))} · 完成 ${escapeHtml(formatMessageTimestamp(timing.end))}"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="M10 6.4V10l2.5 1.6"/></svg>用时 ${escapeHtml(formatElapsed(timing.ms))}</span>`)
  }
  const turnTokens = hasAnswer && !draft ? assistantTurnTokens(message) : 0
  if (turnTokens > 0) {
    pushFoot(`<span class="assistant-tokens" title="本轮生成 token">${escapeHtml(formatTokenTotal(turnTokens))}</span>`)
  }
  if (outputTime) pushFoot(`<span class="assistant-time" title="输出完成时间">${escapeHtml(outputTime)}</span>`)
  if (answerText) {
    footParts.push(`<button type="button" class="msg-copy-btn assistant-copy" data-copy-message="${escapeHtml(message.id)}" aria-label="复制回答"><svg viewBox="0 0 20 20" aria-hidden="true"><rect x="7" y="7" width="9" height="9" rx="2"/><path d="M13 7V5.5A1.5 1.5 0 0 0 11.5 4h-6A1.5 1.5 0 0 0 4 5.5v6A1.5 1.5 0 0 0 5.5 13H7"/></svg>复制</button>`)
  }
  const durationHtml = hasAnswer && !draft && footParts.length ? `<div class="assistant-foot">${footParts.join('')}</div>` : ''
  return `<div class="msg-row assistant-row${hasAnswer ? '' : ' is-activity'}" data-message-id="${escapeHtml(message.id)}" aria-label="${escapeHtml(assistantName)} 回复">
    <div class="assistant-body">
      <div class="assistant-blocks">${htmlBlocks.join('')}</div>
      ${durationHtml}
    </div>
  </div>`
}

function renderSystemMessage(message) {
  if (message.systemKind === 'divider') {
    const meta = message.compactMeta || {}
    const label = meta.preTokens ? `上下文已压缩 · 压缩前 ${formatTokens(meta.preTokens)} tokens` : '上下文已压缩'
    return `<div class="turn-divider" data-message-id="${escapeHtml(message.id)}"><span>${escapeHtml(label)}</span></div>`
  }
  if (message.systemKind === 'compactSummary') {
    const text = (message.blocks || []).map((block) => block.text || '').join('\n')
    return `<details class="compact-summary" data-block-key="${escapeHtml(message.id)}:compact"><summary><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 5.5h12M4 10h12M4 14.5h8"/></svg>上下文压缩摘要</summary><div class="compact-text">${escapeHtml(text)}</div></details>`
  }
  const text = (message.blocks || []).map((block) => block.text || '').join('\n').trim()
  if (!text) return ''
  const kind = message.systemKind === 'error' ? 'is-error' : message.systemKind === 'info' ? 'is-info' : ''
  const icon = message.systemKind === 'error'
    ? '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3.5 17 16H3L10 3.5Z"/><path d="M10 7.8v3.5M10 13.7h.01"/></svg>'
    : '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="6"/><path d="M10 9v4M10 6.7h.01"/></svg>'
  return `<div class="system-row" data-message-id="${escapeHtml(message.id)}"><span class="system-chip ${kind}">${icon}${escapeHtml(text)}</span></div>`
}

function isActivityOnlyMessage(message) {
  if (!message || message.role !== 'assistant') return false
  const blocks = message.blocks || []
  if (!blocks.length) return false
  let hasActivity = false
  for (const block of blocks) {
    if (block.kind === 'thinking' && block.text) {
      hasActivity = true
      continue
    }
    if (block.kind === 'tool') {
      hasActivity = true
      continue
    }
    return false
  }
  return hasActivity
}

function messageDayKey(message) {
  return message?.timestamp ? localDayKey(message.timestamp) : 'unknown'
}

function activitySummary(messages) {
  let thinking = 0
  let tools = 0
  let running = false
  for (const message of messages) {
    for (const block of message.blocks || []) {
      if (block.kind === 'thinking' && block.text) thinking += 1
      else if (block.kind === 'tool') {
        tools += 1
        if (block.pending !== false && block.resultText == null) running = true
      }
    }
  }
  const parts = []
  if (thinking) parts.push(`思考 ${thinking} 次`)
  if (tools) parts.push(`工具 ${tools} 次`)
  return { meta: parts.join(' · '), running }
}

function activityTiming(messages, running) {
  const first = messages[0]
  if (!first?.timestamp) return null
  const firstTs = Date.parse(first.timestamp)
  if (!Number.isFinite(firstTs)) return null
  let start = firstTs
  const list = state.historyAcc.messages
  const index = list.findIndex((message) => message.id === first.id)
  for (let i = index - 1; i >= 0; i -= 1) {
    const prev = list[i]
    if (prev.role !== 'user' || !prev.timestamp) continue
    const ts = Date.parse(prev.timestamp)
    if (Number.isFinite(ts) && ts <= firstTs) start = ts
    break
  }
  let lastTs = 0
  for (const message of messages) {
    const ts = Date.parse(message.timestamp || '')
    if (Number.isFinite(ts) && ts > lastTs) lastTs = ts
  }
  const end = running ? Date.now() : Math.max(lastTs, start)
  return { ms: Math.max(0, end - start), start, running }
}

function normalizeUsage(raw) {
  if (!raw || typeof raw !== 'object') return null
  const r = raw
  const details = r.output_tokens_details && typeof r.output_tokens_details === 'object' ? r.output_tokens_details : null
  const usage = {
    inputTokens: Number(r.input_tokens ?? r.inputTokens ?? 0) || 0,
    outputTokens: Number(r.output_tokens ?? r.outputTokens ?? 0) || 0,
    cacheReadTokens: Number(r.cache_read_input_tokens ?? r.cacheReadTokens ?? 0) || 0,
    cacheCreationTokens: Number(r.cache_creation_input_tokens ?? r.cacheCreationTokens ?? 0) || 0,
    reasoningTokens: Number(details?.thinking_tokens ?? r.reasoningTokens ?? 0) || 0,
  }
  return Object.values(usage).some((value) => value > 0) ? usage : null
}

function mergeUsage(current, incoming) {
  if (!incoming) return current || null
  if (!current) return incoming
  const pick = (key) => Math.max(Number(current[key]) || 0, Number(incoming[key]) || 0)
  const merged = {
    inputTokens: pick('inputTokens'),
    outputTokens: pick('outputTokens'),
    cacheReadTokens: pick('cacheReadTokens'),
    cacheCreationTokens: pick('cacheCreationTokens'),
    reasoningTokens: pick('reasoningTokens'),
  }
  return Object.values(merged).some((value) => value > 0) ? merged : null
}

function usageEquals(a, b) {
  if (!a || !b) return a === b
  return a.inputTokens === b.inputTokens &&
    a.outputTokens === b.outputTokens &&
    a.cacheReadTokens === b.cacheReadTokens &&
    a.cacheCreationTokens === b.cacheCreationTokens &&
    a.reasoningTokens === b.reasoningTokens
}

function uniqueOutputTokens(messages) {
  let total = 0
  const seen = new Set()
  for (const message of messages) {
    const usage = message?.usage
    if (!usage) continue
    const key = message.usageKey || message.messageId || message.id
    if (key && seen.has(key)) continue
    if (key) seen.add(key)
    total += Number(usage.outputTokens) || 0
  }
  return total
}

function formatTokenTotal(tokens) {
  if (!Number.isFinite(tokens) || tokens <= 0) return ''
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(tokens >= 10_000_000 ? 0 : 1)}M tokens`
  if (tokens >= 1000) return `${(tokens / 1000).toFixed(1)}K tokens`
  return `${Math.round(tokens)} tokens`
}

function assistantTurnTokens(message) {
  const messages = state.historyAcc.messages
  const index = messages.findIndex((item) => item.id === message.id)
  if (index < 0) return 0
  const seen = new Set()
  let total = 0
  for (let i = index; i >= 0; i -= 1) {
    const item = messages[i]
    if (item.role === 'user') break
    if (item.role !== 'assistant' || !item.usage) continue
    const key = item.usageKey || item.messageId || item.id
    if (key && seen.has(key)) continue
    if (key) seen.add(key)
    total += Number(item.usage.outputTokens) || 0
  }
  return total
}

function activityLiveDetail(messages) {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const blocks = messages[i].blocks || []
    for (let j = blocks.length - 1; j >= 0; j -= 1) {
      const block = blocks[j]
      if (block.kind === 'thinking' && block.text) return '思考中'
      if (block.kind === 'tool') {
        const name = block.name || '工具'
        const summary = summarizeTool(name, block.input)
        return summary ? `${toolDisplayName(name)} ${summary}` : toolDisplayName(name)
      }
    }
  }
  return '处理中'
}

function activityStatsHtml(messages, running) {
  const timing = activityTiming(messages, running)
  const tokens = uniqueOutputTokens(messages)
  const items = []
  if (timing && timing.ms >= 1000) {
    items.push(`<span class="activity-duration"${running ? ` data-start="${timing.start}"` : ''} title="处理用时">${escapeHtml(formatElapsed(timing.ms))}</span>`)
  }
  if (tokens > 0) items.push(`<span class="activity-tokens" title="本轮已生成 token">${escapeHtml(formatTokenTotal(tokens))}</span>`)
  const detail = running ? activityLiveDetail(messages) : activitySummary(messages).meta
  if (detail) items.push(`<span class="activity-detail">${escapeHtml(detail)}</span>`)
  if (!items.length) return ''
  return `<span class="activity-meta">${items.join('<span class="activity-foot-sep" aria-hidden="true">·</span>')}</span>`
}

function renderActivityGroup(messages) {
  const first = messages[0]
  const key = `activity:${first.id}`
  const open = detailIsOpen(key, false)
  const { running } = activitySummary(messages)
  const title = running ? '正在处理' : '工作过程'
  const inner = messages.map((message) => renderAssistantMessage(message)).join('')
  return `<div class="activity-group" data-activity-group="${escapeHtml(first.id)}">
    <details class="activity-card${running ? ' is-running' : ''}" data-block-key="${escapeHtml(key)}"${open ? ' open' : ''}>
      <summary>
        <span class="thinking-ic" aria-hidden="true">✦</span>
        <span class="activity-title">${title}</span>
        ${activityStatsHtml(messages, running)}
      </summary>
      <div class="activity-body">${inner}</div>
    </details>
  </div>`
}

function syncActivityStats(card, messages, running) {
  if (!card) return
  const old = $('.activity-meta', card)
  const title = $('.activity-title', card)
  if (old) old.remove()
  const html = activityStatsHtml(messages, running)
  if (html && title) title.insertAdjacentHTML('afterend', html)
}

function refreshActivityGroupHeader(groupEl) {
  const firstId = groupEl?.dataset.activityGroup
  if (!firstId) return
  const messages = state.historyAcc.messages
  const start = messages.findIndex((message) => message.id === firstId)
  if (start < 0) return
  const dayKey = messageDayKey(messages[start])
  let end = start
  while (end < messages.length && isActivityOnlyMessage(messages[end]) && messageDayKey(messages[end]) === dayKey) end += 1
  const card = $('.activity-card', groupEl)
  if (!card) return
  const groupMessages = messages.slice(start, end)
  const { running } = activitySummary(groupMessages)
  card.classList.toggle('is-running', running)
  const title = $('.activity-title', card)
  if (title) title.textContent = running ? '正在处理' : '工作过程'
  syncActivityStats(card, groupMessages, running)
}

function updateActivityGroupElement(groupEl, groupMessages) {
  const card = $('.activity-card', groupEl)
  if (!card) return false
  const { running } = activitySummary(groupMessages)
  card.classList.toggle('is-running', running)
  const title = $('.activity-title', card)
  if (title) title.textContent = running ? '正在处理' : '工作过程'
  syncActivityStats(card, groupMessages, running)
  const body = $('.activity-body', card)
  if (!body) return false
  const existingIds = new Set($$('[data-message-id]', body).map((item) => item.dataset.messageId))
  for (const message of groupMessages) {
    if (existingIds.has(message.id)) continue
    body.insertAdjacentHTML('beforeend', renderAssistantMessage(message))
  }
  return true
}

function buildMessageHtml(messages, startIndex = 0, initialDay = '') {
  const parts = []
  let lastDay = initialDay

  for (let index = startIndex; index < messages.length; index += 1) {
    const message = messages[index]
    if (message.timestamp) {
      const key = localDayKey(message.timestamp)
      if (key !== 'unknown' && key !== lastDay && (message.role === 'user' || message.role === 'assistant')) {
        parts.push(`<div class="day-divider"><span>${escapeHtml(dayLabel(message.timestamp))}</span></div>`)
        lastDay = key
      }
    }
    if (isActivityOnlyMessage(message)) {
      const dayKey = messageDayKey(message)
      const group = [message]
      let next = index + 1
      while (next < messages.length && isActivityOnlyMessage(messages[next]) && messageDayKey(messages[next]) === dayKey) {
        group.push(messages[next])
        next += 1
      }
      parts.push(renderActivityGroup(group))
      index = next - 1
      continue
    }
    if (message.role === 'system') parts.push(renderSystemMessage(message))
    else if (message.role === 'user') parts.push(renderUserMessage(message))
    else parts.push(renderAssistantMessage(message))
  }

  return { html: parts.join(''), lastDay }
}

function createViewElement(key) {
  const el = document.createElement('div')
  el.className = 'message-list-view'
  el.dataset.viewKey = key || ''
  return el
}

function attachFreshViewElement(key) {
  const viewKey = key || ''
  state.viewEl = createViewElement(viewKey)
  state.viewKey = viewKey
  state.viewRenderedCount = 0
  state.viewLastDay = ''
  els.messageList.replaceChildren(state.viewEl)
  return state.viewEl
}

function ensureActiveViewElement() {
  const viewKey = state.activeKey || ''
  if (!state.viewEl || state.viewKey !== viewKey) return attachFreshViewElement(viewKey)
  if (state.viewEl.parentNode !== els.messageList) els.messageList.replaceChildren(state.viewEl)
  return state.viewEl
}

function refreshMessageChrome() {
  const messages = state.historyAcc.messages
  els.historyTop.hidden = messages.length === 0 && !state.historyMeta.hasMore
  els.loadOlderBtn.hidden = !state.historyMeta.hasMore
  els.historyCount.textContent = messages.length
    ? `已加载 ${messages.length} 条消息${state.historyMeta.hasMore ? ' · 可继续向上翻页' : ''}`
    : ''
  renderApprovals()
  renderDraftOnly({ skipScroll: true, skipEmpty: true })
  updateEmptyState()
  updateComposerState()
  renderInspector()
}

function renderAllMessages(options = {}) {
  const { preserveScroll = false, forceBottom = false, rebuild = false } = options
  captureOpenDetails()
  const previousHeight = els.messagesScroll.scrollHeight
  const previousTop = els.messagesScroll.scrollTop
  const messages = state.historyAcc.messages
  const viewEl = ensureActiveViewElement()
  const canAppend = !rebuild && state.viewRenderedCount <= messages.length

  if (canAppend) {
    if (state.viewRenderedCount < messages.length) {
      const from = state.viewRenderedCount
      let start = from
      if (
        from > 0
        && isActivityOnlyMessage(messages[from - 1])
        && isActivityOnlyMessage(messages[from])
        && messageDayKey(messages[from - 1]) === messageDayKey(messages[from])
      ) {
        const dayKey = messageDayKey(messages[from])
        let groupStart = from - 1
        while (groupStart > 0 && isActivityOnlyMessage(messages[groupStart - 1]) && messageDayKey(messages[groupStart - 1]) === dayKey) groupStart -= 1
        let end = from
        while (end < messages.length && isActivityOnlyMessage(messages[end]) && messageDayKey(messages[end]) === dayKey) end += 1
        const lastEl = viewEl.lastElementChild
        if (
          lastEl
          && lastEl.classList.contains('activity-group')
          && lastEl.dataset.activityGroup === messages[groupStart].id
          && updateActivityGroupElement(lastEl, messages.slice(groupStart, end))
        ) {
          start = end
        }
      }
      if (start < messages.length) {
        const { html, lastDay } = buildMessageHtml(messages, start, state.viewLastDay)
        if (html) viewEl.insertAdjacentHTML('beforeend', html)
        state.viewLastDay = lastDay
      }
      state.viewRenderedCount = messages.length
    }
  } else {
    const { html, lastDay } = buildMessageHtml(messages, 0, '')
    viewEl.innerHTML = html
    state.viewRenderedCount = messages.length
    state.viewLastDay = lastDay
  }

  refreshMessageChrome()

  if (preserveScroll && !forceBottom) {
    requestAnimationFrame(() => {
      els.messagesScroll.scrollTop = previousTop + (els.messagesScroll.scrollHeight - previousHeight)
    })
  } else if (forceBottom || state.followBottom) {
    afterNewContent(true)
  } else {
    markAwayContent()
  }
}

function renderApprovals() {
  const approvals = state.approvals
  els.approvalList.hidden = approvals.length === 0
  els.approvalList.innerHTML = approvals.map((approval, index) => {
    const uiState = approval.uiState || 'ask'
    const preview = approvalPreview(approval)
    const toolName = approval.toolName || '工具调用'
    const lineText = uiState === 'no' ? '已拒绝该操作' : `正在${toolName}处理你的裁决…`
    const warning = approval.outsidePath
      ? `<div class="approval-warning"><span aria-hidden="true">⚠</span><span>此操作触及工作目录之外：<code>${escapeHtml(approval.outsidePath)}</code></span></div>`
      : ''
    return `<div class="ux u455 approval-card" data-approval-id="${escapeHtml(approval.requestId)}">
      <div class="u455-c" data-s="${escapeHtml(uiState)}" role="group" aria-label="审批 ${escapeHtml(toolName)}">
        <div class="u455-full"${uiState !== 'ask' ? ' inert' : ''}>
          <div class="u455-hd">
            <span class="u455-tl" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m6.5 8 4 4-4 4M12.5 16.5h5"/></svg></span>
            <span class="u455-tt"><b>允许 Claude 使用 ${escapeHtml(toolName)}？</b><small>Claude 请求在本机执行此操作</small></span>
            <span class="approval-queue-state">${approvals.length > 1 ? `${index + 1} / ${approvals.length}` : '等待裁决'}</span>
          </div>
          <div class="u455-cd"><span aria-hidden="true">$</span><code>${escapeHtml(preview || `${toolName}(${JSON.stringify(approval.input || {})})`)}</code></div>
          ${warning}
          <div class="u455-ft">
            <label class="u455-al"><input type="checkbox" class="u455-cb"${approval.checked ? ' checked' : ''}><span class="u455-bx" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m6 12.5 4 4 8-9"/></svg></span>本会话始终允许 ${escapeHtml(toolName)}</label>
            <button type="button" class="u455-b u455-no" data-approval-action="deny" data-request-id="${escapeHtml(approval.requestId)}">拒绝</button>
            <button type="button" class="u455-b u455-ok" data-approval-action="allow" data-request-id="${escapeHtml(approval.requestId)}">允许</button>
          </div>
        </div>
        <p class="u455-line" role="status">
          <span class="u455-li" aria-hidden="true"><i class="u455-sp"></i><span class="u455-ck"><svg viewBox="0 0 24 24"><path d="m6 12.5 4 4 8-9"/></svg></span><span class="u455-xx"><svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7 7 17"/></svg></span></span>
          <code class="u455-lc">${escapeHtml(preview.split('\n')[0].slice(0, 68) || toolName)}</code><span class="u455-lt">${escapeHtml(lineText)}</span><span class="u455-tag"${approval.checked && uiState !== 'no' ? '' : ' hidden'}>本会话允许</span>
        </p>
      </div>
    </div>`
  }).join('')
  updateEmptyState()
  updateComposerState()
}

function renderDraftOnly(options = {}) {
  const draftMessage = getDraftMessage()
  els.draftList.innerHTML = draftMessage ? renderAssistantMessage(draftMessage, { draft: true }) : ''
  if (!options.skipEmpty) updateEmptyState()
  updateComposerState()
  scheduleInspectorRender()
  if (!options.skipScroll && draftMessage) {
    const lastBlock = draftMessage.blocks[draftMessage.blocks.length - 1]
    const index = draftMessage.blocks.length - 1
    const quietThinking = lastBlock?.kind === 'thinking' && !state.expandedBlocks.has(`draft:thinking:${index}`)
    if (!quietThinking) afterNewContent(false)
  }
}

function scheduleDraftRender() {
  if (state.draftFrame) return
  state.draftFrame = requestAnimationFrame(() => {
    state.draftFrame = 0
    renderDraftOnly()
  })
}

function findMessageById(id) {
  return state.historyAcc.messages.find((message) => message.id === id)
}

function snapshotToolBlocks() {
  const snapshot = new Map()
  for (const message of state.historyAcc.messages) {
    for (const block of message.blocks || []) {
      if (block.kind === 'tool' && block.id) snapshot.set(block.id, block)
    }
  }
  return snapshot
}

function changedToolBlocks(snapshot) {
  const changed = []
  const seen = new Set()
  for (const message of state.historyAcc.messages) {
    for (const block of message.blocks || []) {
      if (block.kind !== 'tool' || !block.id || seen.has(block.id) || !snapshot.has(block.id)) continue
      if (snapshot.get(block.id) !== block) {
        seen.add(block.id)
        changed.push(block.id)
      }
    }
  }
  return changed
}

function findToolBlockById(toolId) {
  const messages = state.historyAcc.messages
  for (let messageIndex = messages.length - 1; messageIndex >= 0; messageIndex -= 1) {
    const blocks = messages[messageIndex].blocks || []
    for (let blockIndex = blocks.length - 1; blockIndex >= 0; blockIndex -= 1) {
      const block = blocks[blockIndex]
      if (block.kind === 'tool' && block.id === toolId) return { message: messages[messageIndex], block }
    }
  }
  return null
}

function refreshToolCard(toolId) {
  const found = findToolBlockById(toolId)
  const viewEl = state.viewEl
  if (!found || !viewEl) return false
  const card = $$('details[data-tool-id]', viewEl).find((item) => item.dataset.toolId === toolId)
  if (!card) return false
  const key = `tool:${toolId}`
  if (card.open) state.expandedBlocks.add(key)
  else state.expandedBlocks.delete(key)
  const template = document.createElement('template')
  template.innerHTML = renderToolBlock(found.block, found.message.id, 0).trim()
  const next = template.content.firstElementChild
  if (!next) return false
  card.replaceWith(next)
  const group = next.closest('.activity-group')
  if (group) refreshActivityGroupHeader(group)
  return true
}

function scheduleToolCardRefresh(toolIds) {
  for (const id of toolIds) if (id) state.pendingToolCards.add(String(id))
  if (state.toolRefreshFrame || !state.pendingToolCards.size) return
  state.toolRefreshFrame = requestAnimationFrame(() => {
    state.toolRefreshFrame = 0
    const ids = [...state.pendingToolCards]
    state.pendingToolCards.clear()
    let failed = false
    for (const id of ids) {
      if (!refreshToolCard(id)) failed = true
    }
    if (failed) renderAllMessages({ rebuild: true })
  })
}

function updateMessageIdInDom(message, previousId) {
  if (!state.viewEl || !previousId || previousId === message.id) return
  const row = $$('[data-message-id]', state.viewEl).find((item) => item.dataset.messageId === previousId)
  if (!row) return
  row.dataset.messageId = message.id
  const copyButton = $('[data-copy-message]', row)
  if (copyButton) copyButton.dataset.copyMessage = message.id
}

function scrollToTool(toolId) {
  const key = `tool:${toolId}`
  state.expandedBlocks.add(key)
  const cards = $$('[data-tool-id]', els.messagesScroll)
  const card = cards.find((item) => item.dataset.toolId === toolId)
  if (!card) {
    showToast('该工具调用不在当前已加载的消息窗口内', { type: 'error' })
    return
  }
  const group = card.closest('details.activity-card')
  if (group) {
    group.open = true
    const groupKey = group.dataset.blockKey
    if (groupKey) state.expandedBlocks.add(groupKey)
  }
  card.open = true
  if (!desktopInspectorQuery.matches) closeInspectorDrawer()
  requestAnimationFrame(() => {
    card.scrollIntoView({ block: 'center', behavior: reducedMotion.matches ? 'auto' : 'smooth' })
    card.classList.remove('flash')
    void card.offsetWidth
    card.classList.add('flash')
  })
}

// ---------------------------------------------------------------------------
// Live WebSocket protocol
// ---------------------------------------------------------------------------

function addSeenKeys(keys) {
  for (const key of keys) if (key) state.seen.add(String(key))
}

function messageKeys(message) {
  const keys = []
  if (!message) return keys
  if (message.id) keys.push(message.id)
  for (const block of message.blocks || []) {
    if (block.kind === 'tool' && block.id) keys.push(`tool:${block.id}`)
  }
  return keys
}

function registerSeenMessages(messages) {
  for (const message of messages || []) addSeenKeys(messageKeys(message))
}

function resetDraft() {
  if (state.draftFrame) cancelAnimationFrame(state.draftFrame)
  state.draftFrame = 0
  state.draft = null
  els.draftList.innerHTML = ''
}

function ensureDraft() {
  if (!state.draft) state.draft = { msgId: null, uuid: null, blocks: [] }
  return state.draft
}

function ensureDraftBlock(index, kind, payload = {}) {
  const draft = ensureDraft()
  let block = draft.blocks.find((item) => item.idx === index)
  if (!block) {
    block = {
      idx: index,
      kind,
      text: '',
      toolId: payload.toolId,
      name: payload.name,
      jsonBuf: kind === 'tool' ? '' : undefined,
      finalized: false,
    }
    draft.blocks.push(block)
    draft.blocks.sort((a, b) => a.idx - b.idx)
  } else {
    if (kind) block.kind = kind
    if (payload.toolId) block.toolId = payload.toolId
    if (payload.name) block.name = payload.name
    if (block.kind === 'tool' && block.jsonBuf == null) block.jsonBuf = ''
  }
  return block
}

function commitDraft(extraKeys = []) {
  const draft = state.draft
  if (!draft) return null
  const blocks = draftBlocksForRender()
  const msgId = draft.msgId
  const keys = [
    ...extraKeys,
    ...(draft.uuid ? [draft.uuid] : []),
    ...(msgId ? [`msg:${msgId}`] : []),
    ...blocks.filter((block) => block.kind === 'tool' && block.id).map((block) => `tool:${block.id}`),
  ]
  resetDraft()
  if (!blocks.length) {
    updateEmptyState()
    updateComposerState()
    return null
  }
  if (keys.some((key) => state.seen.has(key))) {
    updateEmptyState()
    updateComposerState()
    return null
  }
  addSeenKeys(keys)
  const message = {
    id: draft.uuid || draft.msgId || makeId('assistant'),
    role: 'assistant',
    blocks,
    timestamp: new Date().toISOString(),
    streamed: true,
    messageId: draft.streamMsgId || draft.msgId || undefined,
    usage: draft.usage || undefined,
  }
  state.historyAcc.messages.push(message)
  renderAllMessages()
  return message
}

function finalizeDraftFromAssistantEvent(cliMessage, content) {
  const draft = state.draft
  if (!draft) return false
  if (cliMessage.message?.id && draft.msgId && cliMessage.message.id !== draft.msgId) return false
  for (const item of content) {
    if (!item || typeof item !== 'object') continue
    if (item.type === 'tool_use') {
      const block = draft.blocks.find((entry) => entry.kind === 'tool' && entry.toolId === item.id)
        || draft.blocks.find((entry) => entry.kind === 'tool' && !entry.finalized)
      if (block) {
        block.finalized = true
        block.name = item.name || block.name
        block.toolId = item.id || block.toolId
        block.jsonBuf = item.input != null ? JSON.stringify(item.input) : block.jsonBuf
      }
    } else if (item.type === 'text' || item.type === 'thinking') {
      const kind = item.type === 'thinking' ? 'thinking' : 'text'
      const text = kind === 'thinking' ? item.thinking : item.text
      if (!text) continue
      const block = draft.blocks.find((entry) => entry.kind === kind && !entry.finalized)
        || draft.blocks.find((entry) => entry.kind === kind)
      if (block) {
        block.finalized = true
        block.text = text
      } else {
        draft.blocks.push({ idx: draft.blocks.length, kind, text, finalized: true })
        draft.blocks.sort((a, b) => a.idx - b.idx)
      }
    }
  }
  if (cliMessage.uuid) draft.uuid = cliMessage.uuid
  const usage = normalizeUsage(cliMessage.message?.usage)
  if (usage) draft.usage = mergeUsage(draft.usage, usage) || draft.usage
  return Boolean(commitDraft())
}

function applyLiveStreamUsage(usage) {
  if (!usage) return false
  if (state.draft) state.draft.usage = mergeUsage(state.draft.usage, usage) || state.draft.usage
  const msgId = state.liveStreamMsgId
  if (!msgId) return false
  let changed = false
  for (const message of state.historyAcc.messages) {
    if (message.role !== 'assistant' || message.messageId !== msgId) continue
    const merged = mergeUsage(message.usage, usage)
    if (merged && !usageEquals(message.usage, merged)) {
      message.usage = merged
      changed = true
    }
  }
  return changed
}

function handleStreamEvent(cliMessage) {
  const event = cliMessage.event
  if (!event?.type) return
  if (event.type === 'message_start') {
    state.liveNotice = null
    const initialUsage = normalizeUsage(event.message?.usage)
    state.liveStreamMsgId = event.message?.id ? String(event.message.id) : null
    state.draft = {
      msgId: state.liveStreamMsgId,
      streamMsgId: state.liveStreamMsgId,
      uuid: null,
      blocks: [],
      usage: initialUsage || undefined,
    }
    scheduleDraftRender()
    return
  }
  if (event.type === 'content_block_start') {
    const raw = event.content_block || {}
    const kind = raw.type === 'thinking' ? 'thinking' : raw.type === 'tool_use' ? 'tool' : 'text'
    const draft = ensureDraft()
    if (state.liveStreamMsgId) draft.streamMsgId = state.liveStreamMsgId
    const index = event.index ?? draft.blocks.length
    ensureDraftBlock(index, kind, { toolId: raw.id, name: raw.name })
    if (raw.type === 'text' && raw.text) {
      const block = ensureDraftBlock(index, 'text')
      block.text = raw.text
    }
    scheduleDraftRender()
    return
  }
  if (event.type === 'content_block_delta') {
    const delta = event.delta || {}
    if (delta.type === 'signature_delta') return
    const draft = ensureDraft()
    if (state.liveStreamMsgId) draft.streamMsgId = state.liveStreamMsgId
    const index = event.index ?? Math.max(0, draft.blocks.length - 1)
    let block = draft.blocks.find((item) => item.idx === index)
    if (!block) block = ensureDraftBlock(index, delta.type === 'thinking_delta' ? 'thinking' : delta.type === 'input_json_delta' ? 'tool' : 'text')
    if (delta.type === 'thinking_delta') {
      block.kind = 'thinking'
      block.text += String(delta.thinking ?? '')
    } else if (delta.type === 'input_json_delta') {
      block.kind = 'tool'
      block.jsonBuf = `${block.jsonBuf || ''}${String(delta.partial_json ?? '')}`
    } else if (delta.text != null) {
      if (block.kind !== 'thinking') block.kind = 'text'
      block.text += String(delta.text)
    }
    scheduleDraftRender()
    return
  }
  if (event.type === 'message_delta' && event.usage) {
    if (applyLiveStreamUsage(normalizeUsage(event.usage))) scheduleMessageRerender()
    return
  }
  if (event.type === 'message_stop') {
    commitDraft()
    state.liveStreamMsgId = null
  }
}

function pushSystemMessage(text, kind = 'info', options = {}) {
  if (!text) return
  state.historyAcc.messages.push({
    id: options.id || makeId('system'),
    role: 'system',
    systemKind: kind,
    blocks: [{ kind: 'text', text: String(text) }],
    timestamp: new Date().toISOString(),
  })
}

function handleAssistantMessage(cliMessage) {
  if (cliMessage.parent_tool_use_id) return
  state.liveNotice = null
  const contentRaw = cliMessage.message?.content
  const content = Array.isArray(contentRaw) ? contentRaw : []
  const msgId = cliMessage.message?.id
  const uuid = cliMessage.uuid

  if (state.draft && (!state.draft.msgId || state.draft.msgId === msgId || (uuid && state.draft.uuid === uuid))) {
    if (finalizeDraftFromAssistantEvent(cliMessage, content)) return
  }

  const toolIds = content.filter((item) => item?.type === 'tool_use' && item.id).map((item) => String(item.id))
  const keys = [
    ...(uuid ? [uuid] : []),
    ...(msgId ? [`msg:${msgId}`] : []),
    ...toolIds.map((id) => `tool:${id}`),
  ]
  if (keys.some((key) => state.seen.has(key))) {
    addSeenKeys(keys)
    const existing = state.historyAcc.messages.find((message) =>
      message.role === 'assistant' && (
        (uuid && message.id === uuid) ||
        (msgId && (message.messageId === msgId || message.id === msgId || message.id === `msg:${msgId}`))
      ),
    )
    if (existing) {
      let changed = false
      if (msgId && !existing.messageId) {
        existing.messageId = msgId
        changed = true
      }
      const incomingUsage = normalizeUsage(cliMessage.message?.usage)
      const merged = mergeUsage(existing.usage, incomingUsage)
      if (merged && !usageEquals(existing.usage, merged)) {
        existing.usage = merged
        changed = true
      }
      if (uuid && msgId && existing.id !== uuid) {
        const previousId = existing.id
        existing.id = uuid
        updateMessageIdInDom(existing, previousId)
      }
      if (changed) renderAllMessages({ rebuild: true })
    }
    return
  }

  const blocks = []
  for (const item of content) {
    if (!item || typeof item !== 'object') continue
    if (item.type === 'text' && item.text?.trim()) blocks.push({ kind: 'text', text: item.text })
    else if (item.type === 'thinking' && item.thinking?.trim()) blocks.push({ kind: 'thinking', text: item.thinking })
    else if (item.type === 'tool_use') blocks.push({ kind: 'tool', id: item.id || makeId('tool'), name: item.name || '?', input: item.input, pending: true })
  }
  if (!blocks.length) return
  addSeenKeys(keys)
  state.historyAcc.messages.push({
    id: uuid || (msgId ? `msg:${msgId}` : makeId('assistant')),
    role: 'assistant',
    blocks,
    timestamp: cliMessage.timestamp || new Date().toISOString(),
    messageId: msgId || undefined,
    usage: normalizeUsage(cliMessage.message?.usage) || undefined,
  })
  markSessionActivity(state.activeKey)
  renderAllMessages()
}

function toolResultTextOf(content) {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content.map((item) => (item?.type === 'text' ? String(item.text ?? '') : '')).join('')
  }
  return ''
}

function scheduleMessageRerender() {
  if (state.messageFrame) return
  state.messageFrame = requestAnimationFrame(() => {
    state.messageFrame = 0
    renderAllMessages({ rebuild: true })
  })
}

function handleUserMessage(cliMessage) {
  if (cliMessage.isMeta) return
  const contentRaw = cliMessage.message?.content
  const content = Array.isArray(contentRaw) ? contentRaw : typeof contentRaw === 'string' ? [{ type: 'text', text: contentRaw }] : []
  const pairedToolIds = []

  for (const item of content) {
    if (item?.type !== 'tool_result') continue
    const id = item.tool_use_id
    const text = toolResultTextOf(item.content)
    const append = cliMessage.partial === true && cliMessage.append === true
    const updated = updateToolResult(state.historyAcc.messages, id, text, item.is_error === true, append)
    if (updated.paired) {
      state.historyAcc.messages = updated.messages
      if (id) pairedToolIds.push(String(id))
    } else if (id && cliMessage.partial !== true) {
      state.historyAcc.pendingResults.set(id, { text, isError: item.is_error === true })
    }
  }
  if (cliMessage.partial === true) {
    if (pairedToolIds.length) scheduleToolCardRefresh(pairedToolIds)
    return
  }

  const textBlocks = []
  for (const item of content) {
    if (item?.type !== 'text' || !item.text?.trim()) continue
    if (item.text.startsWith('Stop hook feedback:')) continue
    textBlocks.push({ kind: 'text', text: item.text })
  }
  if (!textBlocks.length) {
    if (pairedToolIds.length) scheduleToolCardRefresh(pairedToolIds)
    return
  }

  const keys = [cliMessage.uuid, cliMessage.message?.id ? `msg:${cliMessage.message.id}` : null].filter(Boolean)
  if (keys.some((key) => state.seen.has(key))) {
    if (pairedToolIds.length) scheduleToolCardRefresh(pairedToolIds)
    return
  }
  const incomingComparable = userMessageComparable({ role: 'user', blocks: textBlocks })
  const echoIndex = findPendingLocalEchoIndex(state.historyAcc.messages, incomingComparable)
  if (echoIndex >= 0) {
    const existing = state.historyAcc.messages[echoIndex]
    addSeenKeys(keys)
    if (cliMessage.uuid) {
      const previousId = existing.id
      existing.id = cliMessage.uuid
      updateMessageIdInDom(existing, previousId)
    }
    delete existing.localEcho
    if (pairedToolIds.length) scheduleToolCardRefresh(pairedToolIds)
    return
  }
  addSeenKeys(keys)
  state.historyAcc.messages.push({
    id: cliMessage.uuid || makeId('user'),
    role: 'user',
    blocks: textBlocks,
    timestamp: cliMessage.timestamp || new Date().toISOString(),
  })
  if (pairedToolIds.length) scheduleToolCardRefresh(pairedToolIds)
  renderAllMessages()
}

function handleSystemMessage(cliMessage, replay = false) {
  const subtype = cliMessage.subtype
  if (subtype === 'init') {
    state.initInfo = {
      ...state.initInfo,
      model: cliMessage.model || state.initInfo.model,
      slashCommands: Array.isArray(cliMessage.slash_commands) ? cliMessage.slash_commands : state.initInfo.slashCommands,
    }
    if (typeof cliMessage.permissionMode === 'string') state.permMode = cliMessage.permissionMode
    state.live.model = cliMessage.model || state.live.model
    updateComposerState()
    renderInspector()
    return
  }
  if (subtype === 'status') {
    if (typeof cliMessage.permissionMode === 'string') state.permMode = cliMessage.permissionMode
    if (typeof cliMessage.status === 'string') state.cliStatus = cliMessage.status
    const statusText = typeof cliMessage.text === 'string' ? cliMessage.text.trim() : ''
    if (statusText) {
      state.liveNotice = { text: statusText, at: Date.now() }
      if (!replay && cliMessage.status === 'failed') {
        pushSystemMessage(statusText, 'error')
        renderAllMessages()
      }
    }
    updateComposerState()
    renderRunStatus()
    return
  }
  if (subtype === 'api_error') {
    const err = cliMessage.error && typeof cliMessage.error === 'object' ? cliMessage.error : {}
    const detail = String(err.formatted || err.message || cliMessage.message || cliMessage.text || '上游请求失败').trim()
    const attempt = Number(cliMessage.retryAttempt) || 0
    const maxRetries = Number(cliMessage.maxRetries) || 0
    const prefix = attempt > 0 ? `上游请求失败（第 ${attempt}${maxRetries ? `/${maxRetries}` : ''} 次重试）` : '上游请求失败'
    state.liveNotice = { text: `⚠ ${prefix}：${detail.slice(0, 240)}`, at: Date.now() }
    updateComposerState()
    renderRunStatus()
    return
  }
  if (subtype === 'thinking_tokens') return
  if (subtype === 'task_started') return
  if (subtype === 'task_progress' || subtype === 'task_updated') return
  if (subtype === 'task_notification') {
    if (!replay && cliMessage.status === 'failed') {
      const summary = typeof cliMessage.summary === 'string' ? cliMessage.summary.slice(0, 180) : ''
      pushSystemMessage(`后台任务失败${summary ? `：${summary}` : ''}`, 'error')
      renderAllMessages()
    }
    return
  }
  if (subtype === 'compact_boundary') {
    if (replay) return
    const meta = cliMessage.compact_metadata || cliMessage.compactMetadata || {}
    const id = cliMessage.uuid || makeId('compact')
    if (state.seen.has(id)) return
    addSeenKeys([id])
    state.historyAcc.messages.push({
      id,
      role: 'system',
      systemKind: 'divider',
      compactMeta: {
        trigger: meta.trigger,
        preTokens: meta.pre_tokens ?? meta.preTokens,
        postTokens: meta.post_tokens ?? meta.postTokens,
      },
      blocks: [],
      timestamp: cliMessage.timestamp || new Date().toISOString(),
    })
    renderAllMessages()
  }
}

function applyCodexResultMeta(cliMessage) {
  if (state.activeSession?.backend !== 'codex') return false
  const usage = normalizeUsage(cliMessage.usage)
  if (!usage) return false
  const messages = state.historyAcc.messages
  let lastUserIndex = -1
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i].role === 'user') {
      lastUserIndex = i
      break
    }
  }
  if (lastUserIndex < 0) return false
  const turnId = typeof cliMessage.turn_id === 'string' && cliMessage.turn_id ? cliMessage.turn_id : ''
  const usageKey = turnId
    ? `codex-turn:${turnId}`
    : `codex-turn-local:${messages[lastUserIndex].id}`
  let changed = false
  for (let i = lastUserIndex + 1; i < messages.length; i += 1) {
    const message = messages[i]
    if (message.role !== 'assistant') continue
    if (message.usageKey !== usageKey || !message.usage) {
      message.usageKey = usageKey
      message.usage = usage
      changed = true
    }
  }
  return changed
}

function applyClaudeResultMeta(cliMessage) {
  if (state.activeSession?.backend === 'codex') return false
  const usage = normalizeUsage(cliMessage.usage)
  if (!usage || !(Number(usage.outputTokens) > 0)) return false
  const messages = state.historyAcc.messages
  let lastUserIndex = -1
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i].role === 'user') {
      lastUserIndex = i
      break
    }
  }
  if (lastUserIndex < 0) return false
  const turnMessages = messages.slice(lastUserIndex + 1).filter((message) => message.role === 'assistant')
  if (!turnMessages.length) return false
  if (turnMessages.some((message) => Number(message.usage?.outputTokens) > 0)) return false
  const usageKey = `claude-turn-local:${messages[lastUserIndex].id}`
  let changed = false
  for (const message of turnMessages) {
    if (message.usageKey !== usageKey || !usageEquals(message.usage, usage)) {
      message.usageKey = usageKey
      message.usage = usage
      changed = true
    }
  }
  return changed
}

function handleResultMessage(cliMessage, replay = false) {
  commitDraft()
  state.liveStreamMsgId = null
  const codexMetaChanged = applyCodexResultMeta(cliMessage)
  const claudeMetaChanged = applyClaudeResultMeta(cliMessage)
  const metaChanged = codexMetaChanged || claudeMetaChanged
  const wasInterruptRequested = state.interruptRequested
    || (state.interruptRequestedAt > 0 && Date.now() - state.interruptRequestedAt < 300_000)
  const errorText = typeof cliMessage.result === 'string' ? cliMessage.result.trim() : ''
  const interrupted = cliMessage.is_error === true && (
    wasInterruptRequested
    || (cliMessage.subtype === 'error_during_execution' && (!errorText || /interrupted|中断|interrupt/i.test(errorText)))
  )
  state.localBusy = false
  state.localBusySince = 0
  state.phase = undefined
  state.interruptRequested = false
  state.interruptRequestedAt = 0
  state.liveNotice = null
  state.lastActivityAt = Date.now()
  if (cliMessage.is_error === true) {
    if (interrupted) {
      const detail = errorText && !/^error_during_execution$/i.test(errorText) && !/^interrupted/i.test(errorText) ? errorText : ''
      state.runOutcome = { kind: 'interrupted', at: Date.now(), message: detail }
      if (!replay && detail) pushSystemMessage(`已中断本轮生成：${detail}`, 'info')
    } else {
      const message = errorText || String(cliMessage.subtype || '本轮执行出错')
      state.runOutcome = { kind: 'error', at: Date.now(), message }
      if (!replay) pushSystemMessage(message, 'error')
    }
  } else {
    state.runOutcome = { kind: 'completed', at: Date.now() }
  }
  if (state.runOutcome.kind !== 'completed' || metaChanged) {
    renderAllMessages(metaChanged ? { rebuild: true } : {})
  } else {
    updateComposerState()
    renderInspector()
  }
  renderHeader()
  renderSessionList()
  renderRunStatus()
  if (!replay) scheduleTurnSync(700)
  scheduleSessionsRefresh(450)
}

function handleCliMessage(cliMessage, replay = false) {
  if (!cliMessage?.type) return
  switch (cliMessage.type) {
    case 'stream_event':
      handleStreamEvent(cliMessage)
      break
    case 'control_response':
      if (cliMessage.response?.subtype === 'error') {
        pushSystemMessage(`控制请求失败：${cliMessage.response.error || '未知错误'}`, 'error')
        renderAllMessages()
      }
      break
    case 'assistant':
      handleAssistantMessage(cliMessage)
      break
    case 'user':
      handleUserMessage(cliMessage)
      break
    case 'system':
      handleSystemMessage(cliMessage, replay)
      break
    case 'result':
      handleResultMessage(cliMessage, replay)
      break
    default:
      break
  }
}

function registerHistoryTail(rawMessage) {
  if (!rawMessage) return
  if (rawMessage.uuid && state.seen.has(rawMessage.uuid)) return
  const hasToolResults = Array.isArray(rawMessage.blocks) && rawMessage.blocks.some((block) => block?.kind === 'tool_result')
  if (!hasToolResults && rawMessage.role === 'user') {
    const echoIndex = findPendingLocalEchoIndex(state.historyAcc.messages, userMessageComparable(rawMessage))
    if (echoIndex >= 0) {
      const existing = state.historyAcc.messages[echoIndex]
      const previousId = existing.id
      if (rawMessage.uuid) existing.id = rawMessage.uuid
      updateMessageIdInDom(existing, previousId)
      delete existing.localEcho
      addSeenKeys([rawMessage.uuid, ...messageKeys(existing)])
      return
    }
  }
  const toolSnapshot = hasToolResults ? snapshotToolBlocks() : null
  const beforeCount = state.historyAcc.messages.length
  const added = ingestHistoryPage(state.historyAcc, [rawMessage], { prepend: false })
  const newMessages = added > 0 ? state.historyAcc.messages.slice(beforeCount) : []
  registerSeenMessages(newMessages)
  if (rawMessage.uuid) state.seen.add(rawMessage.uuid)
  if (toolSnapshot) {
    const changed = changedToolBlocks(toolSnapshot)
    if (changed.length) scheduleToolCardRefresh(changed)
  }
  if (added > 0) {
    markSessionActivity(state.activeKey)
    renderAllMessages()
  }
}

function reconcileApprovalsFromStatus() {
  const allowed = new Set(state.live.pendingApprovalIds || [])
  if (!Array.isArray(state.live.pendingApprovalIds)) return
  const next = state.approvals.filter((approval) => allowed.has(approval.requestId))
  if (next.length !== state.approvals.length) {
    state.approvals = next
    renderApprovals()
  }
}

function handleStatusEvent(event) {
  const previous = state.live || {}
  const nextState = event.state || {}
  const hadBusy = state.localBusy || previous.busy === true
  state.live = { ...previous, ...nextState }
  reconcileApprovalsFromStatus()
  if (typeof nextState.model === 'string') state.initInfo.model = nextState.model
  if (typeof nextState.permissionMode === 'string') state.permMode = nextState.permissionMode
  if (typeof nextState.effort === 'string') state.effort = nextState.effort
  if (typeof nextState.lastActivityAt === 'number' && nextState.lastActivityAt > (Number(state.lastActivityAt) || 0)) {
    state.lastActivityAt = nextState.lastActivityAt
  }
  if (nextState.interrupting === true) state.interruptRequested = true
  if (nextState.exited) {
    if (hadBusy && !state.runOutcome) state.runOutcome = { kind: 'interrupted', at: Date.now(), message: '会话进程已退出' }
    state.localBusy = false
    state.localBusySince = 0
    state.interruptRequested = false
    state.liveNotice = null
  }
  if (state.activeSession && (nextState.spawned != null || nextState.exited)) {
    const spawned = nextState.exited ? false : nextState.spawned === true
    const managed = state.activeSession.managed || {}
    const nextManaged = {
      ...managed,
      spawned,
      busy: spawned && nextState.busy === true,
      waiting: spawned && nextState.waiting === true,
    }
    const nextLive = nextState.exited ? undefined : state.activeSession.live
    if (
      managed.spawned !== nextManaged.spawned
      || managed.busy !== nextManaged.busy
      || managed.waiting !== nextManaged.waiting
      || state.activeSession.live !== nextLive
    ) {
      state.activeSession = {
        ...state.activeSession,
        ...(nextState.exited ? { live: undefined } : {}),
        managed: nextManaged,
      }
    }
  }
  if (nextState.sessionState === 'idle' && !nextState.busy && !nextState.waiting) {
    state.localBusy = false
    state.localBusySince = 0
    state.liveNotice = null
    if (state.draft) commitDraft()
  }
  if (event.state?.goal) state.live.goal = event.state.goal
  if (hadBusy && !isBusy()) scheduleTurnSync(1000)
  renderHeader()
  updateComposerState()
  renderInspector()
  renderSessionList()
  renderRunStatus()
  if (event.state?.spawned && !state.historyReady && state.activeSession?.sessionId !== 'new') {
    scheduleInspectorRender()
  }
}

function handleMovedEvent(event) {
  const oldKey = state.activeKey
  const targetKey = event.targetKey
  if (!targetKey) return
  const oldSession = state.activeSession || getSessionByKey(oldKey)
  if (!oldSession) return
  const keyParts = String(targetKey).split('|')
  const movedSession = {
    ...oldSession,
    key: targetKey,
    slug: targetKey.startsWith('x|') ? 'codex' : (keyParts[1] || oldSession.slug),
    sessionId: event.targetSessionId || (targetKey.startsWith('x|') ? keyParts[1] : oldSession.sessionId),
    backend: targetKey.startsWith('x|') ? 'codex' : oldSession.backend || 'claude',
    status: oldSession.status === 'offline' ? 'idle' : oldSession.status,
    managed: { ...(oldSession.managed || {}), spawned: true },
  }
  if (state.modelSelections[oldKey] && !state.modelSelections[targetKey]) state.modelSelections[targetKey] = state.modelSelections[oldKey]
  if (state.modeSelections[oldKey] && !state.modeSelections[targetKey]) state.modeSelections[targetKey] = state.modeSelections[oldKey]
  if (state.effortSelections[oldKey] && !state.effortSelections[targetKey]) state.effortSelections[targetKey] = state.effortSelections[oldKey]
  state.sessions = [movedSession, ...state.sessions.filter((session) => session.key !== oldKey && session.key !== targetKey)]
  const movedOrder = state.sessionOrder.get(oldKey)
  state.sessionOrder.delete(oldKey)
  state.sessionMetaSignatures.delete(oldKey)
  if (!state.sessionOrder.has(targetKey)) state.sessionOrder.set(targetKey, movedOrder ?? Date.now())
  sessionViews.delete(oldKey)
  sessionViews.delete(targetKey)
  state.activeKey = targetKey
  state.activeSession = movedSession
  state.viewKey = targetKey
  if (state.viewEl) state.viewEl.dataset.viewKey = targetKey
  state.selectedModel = storedValueFor(state.modelSelections, targetKey) || state.selectedModel
  history.replaceState(null, '', `#session=${encodeURIComponent(targetKey)}`)
  if (event.reason === 'clear') {
    state.historyAcc = createHistoryAccumulator()
    state.seen = new Set()
    state.historyMeta = { hasMore: false, nextBefore: null, fileBytes: null, count: 0, loadedCount: 0 }
    state.pendingEvents = []
    state.pendingToolCards.clear()
    state.draft = null
    pushSystemMessage('会话已清空，新的上下文已从当前目录开始。', 'info')
  }
  renderSessionList()
  renderHeader()
  renderAllMessages({ forceBottom: true, rebuild: event.reason === 'clear' })
  announce('会话已同步为最新会话键')
  scheduleSessionsRefresh(250)
}

function handleWsEvent(event, epoch) {
  if (epoch !== state.socketEpoch) return
  if (typeof event.seq === 'number' && event.seq > state.lastSeq) state.lastSeq = event.seq
  if (event.kind === 'cli' || event.kind === 'tail') state.lastActivityAt = Date.now()
  if ((event.kind === 'cli' || event.kind === 'tail') && state.loadingHistory) {
    state.pendingEvents.push(event)
    return
  }

  switch (event.kind) {
    case 'status':
      handleStatusEvent(event)
      break
    case 'replay_reset':
      state.lastSeq = Number(event.seq) || 0
      state.socketResume = true
      break
    case 'session_ended':
      applySessionEnded(event.reason)
      break
    case 'approval_request': {
      if (!state.approvals.some((approval) => approval.requestId === event.requestId)) {
        state.approvals.push({
          requestId: event.requestId,
          toolName: event.toolName,
          input: event.input,
          outsidePath: event.outsidePath,
          uiState: 'ask',
          checked: false,
        })
        renderApprovals()
        afterNewContent(true)
        announce(`Claude 请求审批 ${event.toolName || '工具调用'}`)
      }
      break
    }
    case 'approval_resolved':
      state.approvals = state.approvals.filter((approval) => approval.requestId !== event.requestId)
      renderApprovals()
      renderInspector()
      break
    case 'approval_auto':
      break
    case 'error': {
      const errorText = String(event.message || '本地引擎返回错误')
      const wasBusy = isBusy()
      state.localBusy = false
      state.localBusySince = 0
      if (wasBusy) state.runOutcome = { kind: 'error', at: Date.now(), message: errorText }
      pushSystemMessage(errorText, 'error')
      renderAllMessages()
      showToast(errorText, { type: 'error' })
      break
    }
    case 'cli':
      handleCliMessage(event.msg, event.replay === true)
      break
    case 'tail':
      registerHistoryTail(event.msg)
      break
    case 'tail_reset':
      void recoverActiveHistory('历史文件已重置，正在重新载入…')
      break
    case 'replay_gap':
      void recoverActiveHistory('断线较久，正在补全会话记录…')
      break
    case 'moved':
      handleMovedEvent(event)
      break
    case 'btw_pending': {
      if (!state.historyAcc.messages.some((message) => message.btw === event.question && message.btwPending)) {
        state.historyAcc.messages.push({ id: makeId('btw'), role: 'assistant', btw: event.question, btwPending: true, blocks: [], timestamp: new Date().toISOString() })
        renderAllMessages()
      }
      break
    }
    case 'btw_delta': {
      const target = [...state.historyAcc.messages].reverse().find((message) => message.btw === event.question && message.btwPending)
      if (!target) break
      const kind = event.thinking ? 'thinking' : 'text'
      let block = target.blocks.find((item) => item.kind === kind)
      if (!block) {
        block = { kind, text: '' }
        target.blocks.push(block)
      }
      block.text += String(event.delta || '')
      scheduleMessageRerender()
      break
    }
    case 'btw_result': {
      const target = [...state.historyAcc.messages].reverse().find((message) => message.btw === event.question && message.btwPending)
      if (target) {
        target.btwPending = false
        const thinking = target.blocks.find((item) => item.kind === 'thinking')
        target.blocks = [
          ...(thinking ? [thinking] : []),
          { kind: 'text', text: event.ok ? String(event.text || '') : `⚠ ${String(event.text || '侧问失败')}` },
        ].filter((block) => block.text)
      } else {
        state.historyAcc.messages.push({ id: makeId('btw'), role: 'assistant', blocks: [{ kind: 'text', text: event.ok ? String(event.text || '') : `⚠ ${String(event.text || '侧问失败')}` }], timestamp: new Date().toISOString() })
      }
      renderAllMessages(target ? { rebuild: true } : {})
      break
    }
    case 'query_result':
      state.lastQueryResult = event
      break
    default:
      break
  }
  renderRunStatus()
}

function flushPendingEvents() {
  const pending = state.pendingEvents.splice(0)
  for (const event of pending) {
    if (event.kind === 'cli') handleCliMessage(event.msg, event.replay === true)
    else if (event.kind === 'tail') registerHistoryTail(event.msg)
  }
}

function closeSocket() {
  if (state.reconnectTimer) clearTimeout(state.reconnectTimer)
  state.reconnectTimer = 0
  const socket = state.ws
  state.ws = null
  state.wsConnected = false
  if (socket) {
    socket.onopen = null
    socket.onmessage = null
    socket.onclose = null
    socket.onerror = null
    try {
      socket.close()
    } catch {}
  }
}

function scheduleReconnect(epoch) {
  if (epoch !== state.socketEpoch || state.reconnectTimer) return
  const delay = Math.min(5000, 600 + state.reconnectAttempt * 650)
  state.reconnectAttempt += 1
  state.reconnectTimer = setTimeout(() => {
    state.reconnectTimer = 0
    if (epoch === state.socketEpoch && state.activeKey) connectSocket(epoch)
  }, delay)
}

function connectSocket(epoch = state.socketEpoch) {
  if (!state.activeKey || epoch !== state.socketEpoch) return
  closeSocket()
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
  let socket
  try {
    socket = new WebSocket(`${protocol}//${location.host}/ws/sessions/${encodeURIComponent(state.activeKey)}`)
  } catch (error) {
    setBackendAvailability(false, '无法创建实时连接')
    scheduleReconnect(epoch)
    return
  }
  state.ws = socket
  socket.onopen = () => {
    if (epoch !== state.socketEpoch || state.ws !== socket) return
    state.wsConnected = true
    state.reconnectAttempt = 0
    setBackendAvailability(true)
    const attachFrame = { kind: 'attach' }
    if (state.activeSession?.mode) attachFrame.mode = state.activeSession.mode
    const attachMode = selectedModeValue()
    if (attachMode) attachFrame.permissionMode = attachMode
    const attachModel = selectedModelValue()
    if (attachModel) attachFrame.model = attachModel
    const attachEffort = selectedEffortValue()
    if (attachEffort) attachFrame.effort = attachEffort
    if (state.lastSeq > 0) attachFrame.fromSeq = state.lastSeq
    else if (state.socketResume) attachFrame.fromSeq = 0
    socket.send(JSON.stringify(attachFrame))
    if (state.historyReady && state.historyMeta.fileBytes != null && state.activeSession?.managed?.capabilities?.tailer !== false) {
      socket.send(JSON.stringify({ kind: 'tail_subscribe', from: state.historyMeta.fileBytes }))
    }
    renderHeader()
    updateComposerState()
    renderSessionList()
  }
  socket.onmessage = (messageEvent) => {
    if (epoch !== state.socketEpoch || state.ws !== socket) return
    let event
    try {
      event = JSON.parse(messageEvent.data)
    } catch {
      return
    }
    handleWsEvent(event, epoch)
  }
  socket.onerror = () => {
    if (epoch !== state.socketEpoch) return
    state.wsConnected = false
    renderHeader()
    updateComposerState()
  }
  socket.onclose = () => {
    if (epoch !== state.socketEpoch || state.ws !== socket) return
    state.wsConnected = false
    renderHeader()
    updateComposerState()
    scheduleReconnect(epoch)
  }
}

// ---------------------------------------------------------------------------
// History loading and session selection
// ---------------------------------------------------------------------------

function historyUrl(session, { before = null, limit = 300 } = {}) {
  if (!session) return null
  if (!session.sessionId || session.sessionId === 'new') return null
  if (session.backend === 'codex') {
    return before == null ? `/api/codex/history/${encodeURIComponent(session.sessionId)}` : null
  }
  const params = new URLSearchParams({ limit: String(limit) })
  if (before != null) params.set('before', String(before))
  return `/api/history/${encodeURIComponent(session.slug || '')}/${encodeURIComponent(session.sessionId)}?${params}`
}

async function loadHistory({ before = null, limit = 300 } = {}) {
  const session = state.activeSession
  const sessionKey = session?.key
  const epoch = state.historyEpoch
  if (!session || !sessionKey) return
  const url = historyUrl(session, { before, limit })
  if (!url) {
    state.loadingHistory = false
    state.historyReady = true
    updateEmptyState()
    updateComposerState()
    renderHeader()
    renderInspector()
    return
  }

  if (before == null) {
    state.loadingHistory = true
    state.historyReady = false
    state.historyAcc = createHistoryAccumulator()
    state.historyMeta = { hasMore: false, nextBefore: null, fileBytes: null, count: 0, loadedCount: 0 }
    state.seen = new Set()
    state.pendingEvents = []
    resetDraft()
    updateEmptyState()
    updateComposerState()
  }

  try {
    const data = await api(url, { timeoutMs: 30_000 })
    if (epoch !== state.historyEpoch || state.activeKey !== sessionKey || state.activeSession?.key !== sessionKey) return
    const rawMessages = Array.isArray(data?.messages) ? data.messages : []
    if (before == null) {
      const accumulator = createHistoryAccumulator()
      ingestHistoryPage(accumulator, rawMessages, { prepend: false })
      state.historyAcc = accumulator
      state.seen = new Set()
      registerSeenMessages(accumulator.messages)
      state.historyMeta = {
        hasMore: data?.hasMore === true,
        nextBefore: data?.nextBefore ?? null,
        fileBytes: data?.fileBytes ?? null,
        count: rawMessages.length,
        loadedCount: accumulator.messages.length,
      }
      state.loadingHistory = false
      state.historyReady = true
      renderAllMessages({ forceBottom: true, rebuild: true })
      if (state.ws?.readyState === WebSocket.OPEN && data?.fileBytes != null && state.activeSession?.managed?.capabilities?.tailer !== false) {
        state.ws.send(JSON.stringify({ kind: 'tail_subscribe', from: data.fileBytes }))
      }
      flushPendingEvents()
      return
    }

    const previousLength = state.historyAcc.messages.length
    ingestHistoryPage(state.historyAcc, rawMessages, { prepend: true })
    const prepended = state.historyAcc.messages.slice(0, Math.max(0, state.historyAcc.messages.length - previousLength))
    registerSeenMessages(prepended)
    state.loadingHistory = false
    state.historyReady = true
    state.historyMeta = {
      ...state.historyMeta,
      hasMore: data?.hasMore === true,
      nextBefore: data?.nextBefore ?? null,
      count: (state.historyMeta.count || 0) + rawMessages.length,
      loadedCount: state.historyAcc.messages.length,
    }
    renderAllMessages({ preserveScroll: true, rebuild: true })
  } catch (error) {
    if (epoch !== state.historyEpoch || state.activeKey !== sessionKey) return
    state.loadingHistory = false
    pushSystemMessage(`加载历史失败：${error.message || error}`, 'error')
    renderAllMessages({ forceBottom: true })
  } finally {
    if (epoch === state.historyEpoch && state.activeKey === sessionKey) {
      els.loadOlderBtn.disabled = false
      $('span', els.loadOlderBtn).textContent = '加载更早的消息'
    }
  }
}

async function loadOlderHistory() {
  if (state.loadingHistory || !state.historyMeta.hasMore || state.historyMeta.nextBefore == null) return
  els.loadOlderBtn.disabled = true
  $('span', els.loadOlderBtn).textContent = '正在载入更早消息…'
  const epoch = state.historyEpoch
  const sessionKey = state.activeKey
  state.loadingHistory = true
  await loadHistory({ before: state.historyMeta.nextBefore })
  if (epoch === state.historyEpoch && state.activeKey === sessionKey) state.loadingHistory = false
}

async function reloadHistory(options = {}) {
  if (!state.activeSession) return
  state.historyEpoch += 1
  state.historyReady = false
  state.loadingHistory = true
  state.pendingEvents = []
  state.historyAcc = createHistoryAccumulator()
  state.seen = new Set()
  state.approvals = []
  if (state.toolRefreshFrame) cancelAnimationFrame(state.toolRefreshFrame)
  state.toolRefreshFrame = 0
  state.pendingToolCards.clear()
  resetDraft()
  if (options.toastMessage) showToast(options.toastMessage, { duration: 2600 })
  renderAllMessages({ forceBottom: true })
  await loadHistory()
}

function cancelSessionFrames() {
  if (state.messageFrame) cancelAnimationFrame(state.messageFrame)
  if (state.inspectorFrame) cancelAnimationFrame(state.inspectorFrame)
  if (state.draftFrame) cancelAnimationFrame(state.draftFrame)
  if (state.toolRefreshFrame) cancelAnimationFrame(state.toolRefreshFrame)
  state.messageFrame = 0
  state.inspectorFrame = 0
  state.draftFrame = 0
  state.toolRefreshFrame = 0
  state.pendingToolCards.clear()
}

function clearActiveSocket() {
  state.socketEpoch += 1
  closeSocket()
  state.wsConnected = false
}

function saveActiveSessionView() {
  const key = state.activeKey
  if (!key || !state.activeSession) return
  if (!state.historyReady || !state.viewEl || !state.sessions.some((session) => session.key === key)) {
    sessionViews.delete(key)
    return
  }
  captureOpenDetails()
  const snapshot = {
    historyAcc: state.historyAcc,
    historyMeta: { ...state.historyMeta },
    seen: state.seen,
    approvals: state.approvals,
    live: { ...state.live },
    initInfo: { ...state.initInfo },
    permMode: state.permMode,
    effort: state.effort,
    selectedModel: state.selectedModel,
    localBusy: state.localBusy,
    localBusySince: state.localBusySince,
    lastActivityAt: state.lastActivityAt,
    runOutcome: state.runOutcome,
    interruptRequested: state.interruptRequested,
    interruptRequestedAt: state.interruptRequestedAt,
    liveNotice: state.liveNotice,
    phase: state.phase,
    lastSeq: state.lastSeq,
    cliStatus: state.cliStatus,
    historyReady: true,
    draft: state.draft,
    expandedBlocks: new Set(state.expandedBlocks),
    followBottom: state.followBottom,
    awayContent: state.awayContent,
    inputValue: els.promptInput.value,
    attachments: [...state.attachments],
    viewEl: state.viewEl,
    viewRenderedCount: state.viewRenderedCount,
    viewLastDay: state.viewLastDay,
    scrollTop: els.messagesScroll.scrollTop,
  }
  sessionViews.delete(key)
  sessionViews.set(key, snapshot)
  while (sessionViews.size > SESSION_VIEW_LIMIT) {
    const oldestKey = sessionViews.keys().next().value
    const evicted = sessionViews.get(oldestKey)
    sessionViews.delete(oldestKey)
    if (evicted?.viewEl) evicted.viewEl.replaceChildren()
  }
}

function leaveActiveSessionRuntime() {
  cancelSessionFrames()
  clearActiveSocket()
  state.historyEpoch += 1
}

function resetSessionRuntime(session) {
  cancelSessionFrames()
  clearActiveSocket()
  state.historyEpoch += 1
  if (state.turnSyncTimer) clearTimeout(state.turnSyncTimer)
  state.turnSyncTimer = 0
  state.liveStreamMsgId = null
  state.live = { spawned: false, busy: false, waiting: false, pendingApprovalIds: [] }
  state.approvals = []
  state.initInfo = {}
  state.permMode = storedValueFor(state.modeSelections, session.key)
  state.effort = storedValueFor(state.effortSelections, session.key)
  state.selectedModel = storedValueFor(state.modelSelections, session.key)
  state.localBusy = false
  state.localBusySince = 0
  state.lastActivityAt = 0
  state.runOutcome = null
  state.interruptRequested = false
  state.interruptRequestedAt = 0
  state.liveNotice = null
  state.phase = undefined
  delete state.cliStatus
  state.lastSeq = 0
  state.reconnectAttempt = 0
  state.historyAcc = createHistoryAccumulator()
  state.seen = new Set()
  state.pendingEvents = []
  state.expandedBlocks = new Set()
  state.historyMeta = { hasMore: false, nextBefore: null, fileBytes: null, count: 0, loadedCount: 0 }
  state.historyReady = false
  state.loadingHistory = Boolean(session.sessionId && session.sessionId !== 'new')
  state.socketResume = false
  resetDraft()
  state.attachments = []
  renderAttachments()
  closeComposerMenu()
  closeSessionSearch()
  els.sessionSearch.value = ''
  els.promptInput.value = ''
  growPromptInput()
  els.loadOlderBtn.disabled = false
  $('span', els.loadOlderBtn).textContent = '加载更早的消息'
  state.followBottom = true
  state.awayContent = false
  els.scrollBottomBtn.hidden = true
  attachFreshViewElement(session.key)
}

function restoreSessionView(snapshot, session) {
  cancelSessionFrames()
  clearActiveSocket()
  state.historyEpoch += 1
  if (state.turnSyncTimer) clearTimeout(state.turnSyncTimer)
  state.turnSyncTimer = 0
  state.historyAcc = snapshot.historyAcc
  state.historyMeta = { ...snapshot.historyMeta }
  state.seen = snapshot.seen
  state.approvals = snapshot.approvals
  state.live = snapshot.live
  state.initInfo = snapshot.initInfo || {}
  state.permMode = snapshot.permMode ?? storedValueFor(state.modeSelections, session.key)
  state.effort = snapshot.effort ?? storedValueFor(state.effortSelections, session.key)
  state.selectedModel = snapshot.selectedModel ?? storedValueFor(state.modelSelections, session.key)
  state.localBusy = snapshot.localBusy === true
  state.localBusySince = snapshot.localBusySince || 0
  state.lastActivityAt = snapshot.lastActivityAt || 0
  state.runOutcome = snapshot.runOutcome || null
  state.interruptRequested = snapshot.interruptRequested === true
  state.interruptRequestedAt = snapshot.interruptRequestedAt || 0
  state.liveNotice = snapshot.liveNotice || null
  state.phase = snapshot.phase
  if (snapshot.cliStatus !== undefined) state.cliStatus = snapshot.cliStatus
  else delete state.cliStatus
  state.lastSeq = snapshot.lastSeq || 0
  state.reconnectAttempt = 0
  state.historyReady = true
  state.loadingHistory = false
  state.pendingEvents = []
  state.socketResume = true
  state.draft = snapshot.draft || null
  state.expandedBlocks = snapshot.expandedBlocks || new Set()
  state.followBottom = snapshot.followBottom !== false
  state.awayContent = snapshot.awayContent === true
  state.attachments = snapshot.attachments ? [...snapshot.attachments] : []
  const followBottom = state.followBottom

  state.viewEl = snapshot.viewEl
  state.viewKey = session.key
  state.viewRenderedCount = snapshot.viewRenderedCount
  state.viewLastDay = snapshot.viewLastDay
  state.viewEl.dataset.viewKey = session.key
  state.viewEl.classList.add('is-restored')
  els.messageList.replaceChildren(state.viewEl)

  els.promptInput.value = snapshot.inputValue || ''
  growPromptInput()
  renderAttachments()
  closeComposerMenu()
  closeSessionSearch()
  els.sessionSearch.value = ''
  els.loadOlderBtn.disabled = false
  $('span', els.loadOlderBtn).textContent = '加载更早的消息'
  els.scrollBottomBtn.hidden = !(state.awayContent && !state.followBottom)
  refreshMessageChrome()
  requestAnimationFrame(() => {
    if (state.activeKey !== session.key) return
    if (followBottom) setScrollInstant(els.messagesScroll.scrollHeight)
    else setScrollInstant(snapshot.scrollTop || 0)
  })
}

function messageFingerprint(message) {
  return JSON.stringify([
    message.id,
    message.role,
    message.systemKind || '',
    message.timestamp || '',
    message.compactMeta || null,
    message.blocks || [],
    message.messageId || '',
    message.usageKey || '',
    message.usage || null,
  ])
}

function isLocalSyntheticMessage(message) {
  if (!message) return false
  if (message.btw != null) return true
  return message.role === 'system'
    && typeof message.id === 'string'
    && (message.id.startsWith('system-') || message.id.startsWith('compact-'))
}

function refreshMessageRow(message, previousId = null) {
  const viewEl = state.viewEl
  if (!viewEl || !message) return false
  const row = $$('[data-message-id]', viewEl).find((item) => item.dataset.messageId === message.id
    || (previousId != null && item.dataset.messageId === previousId))
  if (!row) return false
  const html = message.role === 'system'
    ? renderSystemMessage(message)
    : message.role === 'user'
      ? renderUserMessage(message)
      : renderAssistantMessage(message)
  if (!html.trim()) return false
  const template = document.createElement('template')
  template.innerHTML = html.trim()
  const next = template.content.firstElementChild
  if (!next) return false
  row.replaceWith(next)
  return true
}

function updateHistoryMetaFromServer(data, rawCount, loadedCount) {
  state.historyMeta = {
    hasMore: data?.hasMore === true,
    nextBefore: data?.nextBefore ?? null,
    fileBytes: data?.fileBytes ?? state.historyMeta.fileBytes ?? null,
    count: rawCount,
    loadedCount,
  }
}

function subscribeTailFromServer(fileBytes, session) {
  if (fileBytes == null || session?.managed?.capabilities?.tailer === false) return
  if (state.ws?.readyState !== WebSocket.OPEN) return
  state.ws.send(JSON.stringify({ kind: 'tail_subscribe', from: fileBytes }))
}

async function reconcileHistoryFromServer(session) {
  const epoch = state.historyEpoch
  const url = historyUrl(session)
  if (!url) return 'stale'
  let data
  try {
    data = await api(url, { timeoutMs: 30_000 })
  } catch {
    return false
  }
  if (epoch !== state.historyEpoch || state.activeSession?.key !== session.key) return 'stale'
  const rawMessages = Array.isArray(data?.messages) ? data.messages : []
  const accumulator = createHistoryAccumulator()
  ingestHistoryPage(accumulator, rawMessages, { prepend: false })
  const incoming = accumulator.messages
  const current = state.historyAcc.messages
  const comparable = current.filter((message) => !isLocalSyntheticMessage(message))
  const matchesIncoming = (message, candidate) => {
    if (!candidate) return false
    if (message.id === candidate.id) return true
    if (message.localEcho !== true || message.role !== 'user' || candidate.role !== 'user') return false
    const left = userMessageComparable(message)
    const right = userMessageComparable(candidate)
    return left.text === right.text && left.files === right.files
  }
  let aligned = true
  let cursor = 0
  for (const message of comparable) {
    const candidate = incoming[cursor]
    if (!matchesIncoming(message, candidate)) {
      aligned = false
      break
    }
    cursor += 1
  }
  if (aligned) {
    let mergeCursor = 0
    const merged = []
    const changed = []
    for (const message of current) {
      if (isLocalSyntheticMessage(message)) {
        merged.push(message)
        continue
      }
      const replacement = incoming[mergeCursor]
      mergeCursor += 1
      if (message.id === replacement.id && messageFingerprint(message) === messageFingerprint(replacement)) {
        merged.push(message)
      } else {
        merged.push(replacement)
        changed.push({ previous: message, next: replacement })
      }
    }
    const appended = incoming.slice(comparable.length)
    merged.push(...appended)
    state.historyAcc.messages = merged
    state.historyAcc.pendingResults = accumulator.pendingResults
    state.seen = new Set()
    registerSeenMessages(incoming)
    updateHistoryMetaFromServer(data, rawMessages.length, merged.length)
    let rebuild = false
    if (changed.length) captureOpenDetails()
    for (const { previous, next } of changed) {
      if (localDayKey(previous.timestamp) !== localDayKey(next.timestamp)) rebuild = true
      if (!refreshMessageRow(next, previous.id)) rebuild = true
    }
    if (rebuild) renderAllMessages({ rebuild: true })
    else if (appended.length) renderAllMessages()
    subscribeTailFromServer(state.historyMeta.fileBytes, session)
    return appended.length || changed.length ? 'merged' : 'unchanged'
  }

  state.historyAcc = accumulator
  state.seen = new Set()
  registerSeenMessages(incoming)
  updateHistoryMetaFromServer(data, rawMessages.length, incoming.length)
  resetDraft()
  renderAllMessages({ rebuild: true })
  subscribeTailFromServer(state.historyMeta.fileBytes, session)
  return 'rebuilt'
}

async function recoverActiveHistory(toastMessage) {
  if (!state.activeSession) return
  if (toastMessage) showToast(toastMessage, { duration: 2600 })
  const status = await reconcileHistoryFromServer(state.activeSession)
  if (status === false) await reloadHistory()
}

async function refreshRestoredSession(session) {
  if (!session || session.sessionId === 'new') return
  const canTail = session.backend !== 'codex' && session.managed?.capabilities?.tailer !== false
  if (canTail && state.historyMeta.fileBytes != null) return
  if (session.backend === 'codex' && (session.live || session.managed?.spawned || session.status === 'busy')) return
  await reconcileHistoryFromServer(session)
}

function selectSession(key, options = {}) {
  const session = getSessionByKey(key) || options.session
  if (!session) return
  if (!state.sessions.some((item) => item.key === session.key)) state.sessions.unshift(session)
  if (state.activeKey === session.key && state.activeSession && state.viewKey === session.key) {
    state.activeSession = session
    if (options.closeMobile !== false) closeMobileSidebar()
    renderHeader()
    return
  }
  saveActiveSessionView()
  leaveActiveSessionRuntime()
  resetPromptHistoryNav()
  state.activeKey = session.key
  state.activeSession = session
  if (state.filter !== 'all' && session.backend !== state.filter) {
    state.filter = 'all'
    localStorage.setItem('agent-desktop.filter.v2', 'all')
  }
  history.replaceState(null, '', `#session=${encodeURIComponent(session.key)}`)
  if (options.closeMobile !== false) closeMobileSidebar()
  const cached = sessionViews.get(session.key)
  if (cached) {
    sessionViews.delete(session.key)
    restoreSessionView(cached, session)
    renderSessionList()
    renderHeader()
    connectSocket(state.socketEpoch)
    void refreshRestoredSession(session)
  } else {
    resetSessionRuntime(session)
    renderSessionList()
    renderHeader()
    renderAllMessages({ forceBottom: true })
    connectSocket(state.socketEpoch)
    void loadHistory()
  }
}

async function refreshSessions(options = {}) {
  const { silent = true, initial = false } = options
  try {
    const sessions = await api('/api/sessions', { timeoutMs: 15_000 })
    if (!Array.isArray(sessions)) throw new Error('会话列表格式不正确')
    state.sessionsLoadError = null
    state.backendReady = true
    setBackendAvailability(true)
    const activeSession = state.activeSession
    const activeMissing = activeSession && !sessions.some((session) => session.key === activeSession.key)
    const preserveActive = activeMissing && (
      activeSession.sessionId === 'new'
      || activeSession.managed?.spawned === true
      || activeSession.live != null
    )
    const virtual = preserveActive ? activeSession : null
    state.sessions = virtual ? [virtual, ...sessions] : sessions
    syncSessionOrder()
    state.appReady = true

    if (initial) {
      const hashKey = new URLSearchParams(location.hash.slice(1)).get('session')
      const preferred = getSessionByKey(hashKey)
        || [...state.sessions]
          .filter((session) => sessionMatches(session, 'all', ''))
          .sort((a, b) => {
            const score = (item) => (item.status === 'busy' ? 4 : item.live || item.managed?.spawned ? 3 : 1)
            return score(b) - score(a) || sessionOrderTime(b) - sessionOrderTime(a)
          })[0]
        || state.sessions[0]
      if (preferred) selectSession(preferred.key, { closeMobile: true })
      else {
        renderSessionList()
        renderHeader()
        renderAllMessages({ forceBottom: true })
      }
      return
    }

    const active = state.activeSession ? state.sessions.find((session) => session.key === state.activeSession.key) : null
    if (active) {
      const previousSignature = `${state.activeSession.title}|${state.activeSession.status}|${state.activeSession.mtime}`
      const nextSignature = `${active.title}|${active.status}|${active.mtime}`
      state.activeSession = active
      if (previousSignature !== nextSignature) renderHeader()
    } else if (state.activeKey && !state.activeSession?.sessionId?.startsWith('new')) {
      const next = filterSessions(state.sessions, state.filter, '').sort((a, b) => sessionOrderTime(b) - sessionOrderTime(a))[0] || state.sessions[0]
      if (next) selectSession(next.key)
    }
    renderSessionList()
    if (!silent) announce('会话列表已刷新')
  } catch (error) {
    state.sessionsLoadError = error.message || '会话列表读取失败'
    state.appReady = true
    setBackendAvailability(false, state.sessionsLoadError)
    if (!silent) showToast(error.message || '刷新会话失败', { type: 'error' })
    renderSessionList()
  }
}

function scheduleSessionsRefresh(delay = 400) {
  if (state.sessionsRefreshTimer) clearTimeout(state.sessionsRefreshTimer)
  state.sessionsRefreshTimer = setTimeout(() => {
    state.sessionsRefreshTimer = 0
    void refreshSessions({ silent: true })
  }, delay)
}

function refreshCurrentView(showFeedback = true) {
  void refreshSessions({ silent: true })
  if (state.activeSession && state.activeSession.sessionId !== 'new') {
    if (state.ws?.readyState !== WebSocket.OPEN) connectSocket(state.socketEpoch)
    void reloadHistory({ toastMessage: showFeedback ? '正在刷新会话记录…' : undefined })
  }
  if (showFeedback) showToast('已刷新会话与状态')
}

// ---------------------------------------------------------------------------
// Sending, stopping, images and approvals
// ---------------------------------------------------------------------------

const PROMPT_HISTORY_KEY = 'agent-desktop.promptHistory'
const PROMPT_HISTORY_LIMIT = 100

function readPromptHistoryMap() {
  const raw = readStoredJson(PROMPT_HISTORY_KEY, {})
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
}

function promptHistoryList() {
  const session = state.activeSession
  if (!session) return []
  const storedMap = readPromptHistoryMap()
  const stored = Array.isArray(storedMap[session.key]) ? storedMap[session.key] : []
  const fromHistory = state.historyAcc.messages
    .filter((message) => message.role === 'user')
    .map((message) => userTextOf(message).trim())
    .filter(Boolean)
  const seen = new Set()
  const merged = []
  for (const text of [...fromHistory, ...stored].reverse()) {
    if (!text || seen.has(text)) continue
    seen.add(text)
    merged.push(text)
  }
  return merged.reverse().slice(-PROMPT_HISTORY_LIMIT)
}

function rememberPromptInput(text) {
  const session = state.activeSession
  const clean = String(text || '').trim()
  if (!session || !clean) return
  const map = readPromptHistoryMap()
  const list = (Array.isArray(map[session.key]) ? map[session.key] : [])
    .filter((item) => typeof item === 'string' && item.trim() && item.trim() !== clean)
  list.push(clean)
  map[session.key] = list.slice(-PROMPT_HISTORY_LIMIT)
  writeStoredJson(PROMPT_HISTORY_KEY, map)
}

function resetPromptHistoryNav() {
  state.promptHistoryIndex = -1
  state.promptHistoryDraft = null
  state.promptHistoryCache = []
}

function applyPromptHistoryValue(value) {
  const input = els.promptInput
  input.value = value
  growPromptInput()
  updateComposerState()
  const end = input.value.length
  requestAnimationFrame(() => {
    try { input.setSelectionRange(end, end) } catch {}
  })
}

function navigatePromptHistory(direction, event) {
  if (state.composerMenu) return false
  const input = els.promptInput
  const value = input.value
  const start = input.selectionStart ?? 0
  const end = input.selectionEnd ?? 0
  const onFirstLine = !value.slice(0, start).includes('\n')
  const onLastLine = !value.slice(end).includes('\n')
  if (direction < 0) {
    if (!onFirstLine) return false
    if (state.promptHistoryIndex < 0) {
      const list = promptHistoryList()
      if (!list.length) return false
      state.promptHistoryCache = list
      state.promptHistoryDraft = value
      state.promptHistoryIndex = list.length
    }
    event.preventDefault()
    if (state.promptHistoryIndex > 0) {
      state.promptHistoryIndex -= 1
      applyPromptHistoryValue(state.promptHistoryCache[state.promptHistoryIndex])
    }
    return true
  }
  if (!onLastLine || state.promptHistoryIndex < 0) return false
  event.preventDefault()
  const list = state.promptHistoryCache
  state.promptHistoryIndex += 1
  if (state.promptHistoryIndex >= list.length) {
    const draft = state.promptHistoryDraft ?? ''
    resetPromptHistoryNav()
    applyPromptHistoryValue(draft)
  } else {
    applyPromptHistoryValue(list[state.promptHistoryIndex])
  }
  return true
}

function sendCurrentMessage(textOverride = null) {
  const session = state.activeSession
  if (!session) {
    showToast('请先选择或新建一个会话', { type: 'error' })
    return false
  }
  if (!state.wsConnected || !state.ws) {
    showToast('实时连接尚未就绪，请稍后重试', { type: 'error' })
    return false
  }
  if (session.dirExists === false) {
    showToast('当前工作目录已不存在，无法发送消息', { type: 'error' })
    return false
  }
  const usingOverride = typeof textOverride === 'string'
  const text = (usingOverride ? textOverride : els.promptInput.value).trim()
  const attachments = usingOverride ? [] : [...state.attachments]
  if (!text && attachments.length === 0) return false

  const wasBusy = isBusy()
  const blocks = [
    ...attachments.map((item) => item.kind === 'file'
      ? { kind: 'file', name: item.name, ext: item.ext, size: item.size }
      : { kind: 'image', src: item.dataUrl }),
    ...(text ? [{ kind: 'text', text }] : []),
  ]
  state.historyAcc.messages.push({
    id: makeId('local-user'),
    role: 'user',
    blocks,
    timestamp: new Date().toISOString(),
    localEcho: true,
  })
  if (!usingOverride) {
    els.promptInput.value = ''
    state.attachments = []
    growPromptInput()
    renderAttachments()
  }
  state.runOutcome = null
  state.liveNotice = null
  state.interruptRequested = false
  state.interruptRequestedAt = 0
  state.lastActivityAt = Date.now()
  if (!wasBusy) state.localBusySince = Date.now()
  state.localBusy = true
  state.phase = 'thinking'
  markSessionActivity(session.key)
  renderAllMessages({ forceBottom: true })

  const payload = {
    kind: 'user',
    text,
    ...(wasBusy ? { sendMode: 'queue' } : {}),
    ...(selectedModeValue() ? { permissionMode: selectedModeValue() } : {}),
    ...(selectedModelValue() ? { model: selectedModelValue() } : {}),
    ...(selectedEffortValue() ? { effort: selectedEffortValue() } : {}),
    ...(attachments.length
      ? { attachments: attachments.map((item) => ({ kind: item.kind === 'file' ? 'file' : 'image', name: item.name, mediaType: item.mediaType, dataBase64: item.dataBase64 })) }
      : {}),
  }
  try {
    state.ws.send(JSON.stringify(payload))
    if (text) rememberPromptInput(text)
    resetPromptHistoryNav()
  } catch (error) {
    state.localBusy = false
    state.localBusySince = 0
    pushSystemMessage(`发送失败：${error?.message || error}`, 'error')
    renderAllMessages()
    showToast('发送失败', { type: 'error' })
    return false
  }
  const agentName = session.backend === 'codex' ? 'Codex' : 'Claude'
  renderRunStatus()
  announce(wasBusy ? '消息已加入发送队列' : `消息已发送给 ${agentName}`)
  return true
}

function interruptCurrent() {
  if (!state.activeSession || !state.wsConnected || !state.ws) {
    showToast('当前没有可停止的生成任务', { type: 'error' })
    return
  }
  if (!isBusy()) return
  state.interruptRequested = true
  state.interruptRequestedAt = Date.now()
  state.liveNotice = null
  state.ws.send(JSON.stringify({ kind: 'control', subtype: 'interrupt' }))
  renderRunStatus()
  updateComposerState()
  showToast('已请求中断当前生成', { duration: 2600 })
  announce('已请求中断')
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('读取图片失败'))
    reader.readAsDataURL(file)
  })
}

const MAX_IMAGE_ATTACHMENTS = 4
const MAX_DOC_ATTACHMENTS = 6
const MAX_IMAGE_FILE_BYTES = 5 * 1024 * 1024
const MAX_DOC_FILE_BYTES = 20 * 1024 * 1024
const MAX_DOC_TOTAL_BYTES = 40 * 1024 * 1024
const IMAGE_MIME_BY_EXT = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' }
const DOC_EXTENSIONS = new Set([
  'md', 'markdown', 'txt', 'text', 'csv', 'tsv', 'json', 'jsonl', 'yaml', 'yml', 'xml', 'html', 'htm',
  'log', 'ini', 'toml', 'sql', 'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'py', 'java', 'go', 'rs', 'cs',
  'c', 'cpp', 'h', 'hpp', 'sh', 'ps1', 'bat', 'cmd', 'css', 'scss', 'less', 'vue', 'rb', 'php', 'kt',
  'swift', 'gradle', 'properties', 'rst', 'org', 'docx', 'xlsx', 'pdf',
])

async function addFiles(fileList) {
  const files = Array.from(fileList || [])
  if (!files.length) return
  let rejected = ''
  let docTotal = state.attachments.filter((item) => item.kind === 'file').reduce((sum, item) => sum + (Number(item.size) || 0), 0)
  for (const file of files) {
    const name = file.name || 'file'
    const ext = fileExtOf(name)
    const isImage = String(file.type || '').startsWith('image/') || ext in IMAGE_MIME_BY_EXT
    if (isImage) {
      const imageCount = state.attachments.filter((item) => item.kind !== 'file').length
      if (imageCount >= MAX_IMAGE_ATTACHMENTS) {
        rejected = `最多添加 ${MAX_IMAGE_ATTACHMENTS} 张图片`
        continue
      }
      let mediaType = String(file.type || '')
      if (!['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(mediaType)) mediaType = IMAGE_MIME_BY_EXT[ext] || ''
      if (!mediaType) {
        rejected = `不支持 ${name} 的图片格式`
        continue
      }
      if (file.size > MAX_IMAGE_FILE_BYTES) {
        rejected = `${name} 超过 5MB 限制`
        continue
      }
      try {
        const dataUrl = await readFileAsDataUrl(file)
        const comma = dataUrl.indexOf(',')
        const dataBase64 = dataUrl.slice(comma + 1)
        state.attachments.push({
          kind: 'image',
          name,
          mediaType,
          dataBase64,
          dataUrl: `data:${mediaType};base64,${dataBase64}`,
          size: file.size,
        })
      } catch (error) {
        rejected = error.message || '读取图片失败'
      }
      continue
    }
    if (DOC_EXTENSIONS.has(ext)) {
      const docCount = state.attachments.filter((item) => item.kind === 'file').length
      if (docCount >= MAX_DOC_ATTACHMENTS) {
        rejected = `最多添加 ${MAX_DOC_ATTACHMENTS} 个文件`
        continue
      }
      if (file.size > MAX_DOC_FILE_BYTES) {
        rejected = `${name} 超过 20MB 限制`
        continue
      }
      if (docTotal + file.size > MAX_DOC_TOTAL_BYTES) {
        rejected = '文档总大小超过 40MB 限制'
        continue
      }
      try {
        const dataUrl = await readFileAsDataUrl(file)
        const comma = dataUrl.indexOf(',')
        state.attachments.push({
          kind: 'file',
          name,
          ext,
          mediaType: file.type || 'application/octet-stream',
          dataBase64: dataUrl.slice(comma + 1),
          dataUrl,
          size: file.size,
        })
        docTotal += file.size
      } catch (error) {
        rejected = error.message || '读取文件失败'
      }
      continue
    }
    if (ext === 'doc' || ext === 'xls') {
      rejected = `暂不支持旧版 .${ext} 文件，请另存为 .${ext === 'doc' ? 'docx' : 'xlsx'} 或 .csv 后再添加（${name}）`
      continue
    }
    rejected = `不支持 ${name}（支持图片、md/txt/csv/json/docx/xlsx/pdf 等）`
  }
  els.imageInput.value = ''
  renderAttachments()
  updateComposerState()
  if (rejected) showToast(rejected, { type: 'error' })
}

function decideApproval(requestId, action) {
  const approval = state.approvals.find((item) => item.requestId === requestId)
  if (!approval || approval.uiState !== 'ask') return
  if (!state.wsConnected || !state.ws) {
    showToast('当前未连接，无法提交审批', { type: 'error' })
    return
  }
  const decision = approvalDecision(approval, action, approval.checked === true)
  approval.uiState = action === 'allow' ? 'run' : 'no'
  renderApprovals()
  try {
    state.ws.send(JSON.stringify({ kind: 'approval', requestId, decision }))
  } catch (error) {
    approval.uiState = 'ask'
    renderApprovals()
    showToast('审批提交失败', { type: 'error' })
    return
  }
  announce(action === 'allow' ? '已允许该操作' : '已拒绝该操作')
  scheduleInspectorRender()
}

// ---------------------------------------------------------------------------
// Session actions: rename, archive/undo, menus
// ---------------------------------------------------------------------------

function chooseNextSessionAfterRemoval(removedKey) {
  sessionViews.delete(removedKey)
  const next = filterSessions(state.sessions, state.filter, '')
    .sort((a, b) => sessionOrderTime(b) - sessionOrderTime(a))[0]
    || state.sessions[0]
  if (next) {
    selectSession(next.key)
    return
  }
  cancelSessionFrames()
  clearActiveSocket()
  state.historyEpoch += 1
  state.activeKey = null
  state.activeSession = null
  state.historyAcc = createHistoryAccumulator()
  state.seen = new Set()
  state.approvals = []
  state.historyMeta = { hasMore: false, nextBefore: null, fileBytes: null, count: 0, loadedCount: 0 }
  state.historyReady = false
  state.loadingHistory = false
  state.pendingEvents = []
  state.socketResume = false
  state.draft = null
  state.live = { spawned: false, busy: false, waiting: false, pendingApprovalIds: [] }
  state.localBusy = false
  state.localBusySince = 0
  state.lastActivityAt = 0
  state.runOutcome = null
  state.interruptRequested = false
  state.interruptRequestedAt = 0
  state.liveNotice = null
  state.phase = undefined
  state.lastSeq = 0
  delete state.cliStatus
  state.expandedBlocks = new Set()
  els.draftList.innerHTML = ''
  state.attachments = []
  renderAttachments()
  attachFreshViewElement('')
  history.replaceState(null, '', location.pathname + location.search)
  renderSessionList()
  renderHeader()
  renderAllMessages({ forceBottom: true, rebuild: true })
}

async function archiveSession(key) {
  const session = getSessionByKey(key)
  if (!session) return
  if (session.sessionId === 'new') {
    state.sessions = state.sessions.filter((item) => item.key !== key)
    sessionViews.delete(key)
    if (state.activeKey === key) chooseNextSessionAfterRemoval(key)
    else renderSessionList()
    showToast(`已移除未开始的会话「${getSessionTitle(session)}」`, {
      undoLabel: '撤销',
      undoText: '已恢复',
      onUndo: async () => {
        if (!state.sessions.some((item) => item.key === session.key)) state.sessions.unshift(session)
        renderSessionList()
        selectSession(session.key)
      },
    })
    return
  }
  try {
    await api('/api/sessions/archive', { method: 'POST', body: { key } })
  } catch (error) {
    showToast(error.message || '归档失败', { type: 'error' })
    return
  }
  state.sessions = state.sessions.filter((item) => item.key !== key)
  sessionViews.delete(key)
  if (state.activeKey === key) chooseNextSessionAfterRemoval(key)
  else renderSessionList()
  showToast(`已归档「${getSessionTitle(session)}」`, {
    undoLabel: '撤销',
    undoText: '正在恢复会话…',
    onUndo: async () => {
      await api('/api/sessions/restore', { method: 'POST', body: { key } })
      await refreshSessions({ silent: true })
      showToast('会话已恢复到历史列表')
    },
  })
}

function closeSessionMenu() {
  els.sessionMenu.hidden = true
  els.sessionMenuBtn.setAttribute('aria-expanded', 'false')
}

function isClaudeSessionOnline(session) {
  if (!session || session.backend !== 'claude' || session.sessionId === 'new') return false
  const live = session.key === state.activeKey ? state.live : {}
  return Boolean(
    session.live
    || session.managed?.spawned
    || live.spawned
    || (session.key === state.activeKey && state.wsConnected && resolveStatus(session, live).key !== 'offline')
  )
}

function updateSessionActionButtons(root, session) {
  const onlineClaude = isClaudeSessionOnline(session)
  const activeLive = session?.key === state.activeKey ? state.live : {}
  const managedOnline = Boolean(session?.managed?.spawned || activeLive.spawned || (session?.key === state.activeKey && isBusy()))
  $$('button[data-session-action], button[data-row-action]', root).forEach((button) => {
    const action = button.dataset.sessionAction || button.dataset.rowAction
    if (action === 'end') {
      button.disabled = !managedOnline
      button.title = managedOnline ? '结束当前会话进程，保留对话记录' : '当前没有由本应用启动的会话进程'
      return
    }
    if (action !== 'rename' && action !== 'archive') return
    button.disabled = onlineClaude
    button.title = onlineClaude ? 'Claude 会话仍在线，结束会话或等待 CLI 退出后才能执行此操作' : ''
  })
}

function toggleSessionMenu() {
  const open = els.sessionMenu.hidden
  els.sessionMenu.hidden = !open
  els.sessionMenuBtn.setAttribute('aria-expanded', String(open))
  if (open) updateSessionActionButtons(els.sessionMenu, state.activeSession)
}

function closeRowMenu() {
  els.rowMenu.hidden = true
  state.rowMenuKey = null
}

function openRowMenu(key, anchor) {
  closeSessionMenu()
  state.rowMenuKey = key
  updateSessionActionButtons(els.rowMenu, getSessionByKey(key))
  els.rowMenu.hidden = false
  const rect = anchor.getBoundingClientRect()
  const width = 148
  const height = 124
  const left = Math.max(8, Math.min(window.innerWidth - width - 8, rect.right - width))
  const top = Math.max(8, Math.min(window.innerHeight - height - 8, rect.bottom + 5))
  els.rowMenu.style.left = `${left}px`
  els.rowMenu.style.top = `${top}px`
  $('button', els.rowMenu)?.focus({ preventScroll: true })
}

function openRename(key = state.activeKey) {
  const session = getSessionByKey(key)
  if (!session) return
  closeSessionMenu()
  closeRowMenu()
  closeComposerMenu()
  state.renameKey = key
  els.renameInput.value = getSessionTitle(session)
  els.renameLayer.hidden = false
  requestAnimationFrame(() => {
    els.renameInput.focus()
    els.renameInput.select()
  })
}

function closeRename() {
  els.renameLayer.hidden = true
  state.renameKey = null
}

async function submitRename(event) {
  event?.preventDefault?.()
  const key = state.renameKey
  const session = getSessionByKey(key)
  const title = els.renameInput.value.trim()
  if (!session) return closeRename()
  if (!title) {
    showToast('会话名称不能为空', { type: 'error' })
    els.renameInput.focus()
    return
  }
  if (session.sessionId !== 'new') {
    try {
      await api('/api/sessions/rename', { method: 'POST', body: { key, title } })
    } catch (error) {
      showToast(error.message || '重命名失败', { type: 'error' })
      return
    }
  }
  session.title = title
  if (state.activeKey === key) state.activeSession = session
  closeRename()
  renderSessionList()
  renderHeader()
  showToast('会话已重命名')
  scheduleSessionsRefresh(500)
}

async function handleSessionMenuAction(action, key = state.activeKey) {
  closeSessionMenu()
  closeRowMenu()
  const session = key ? getSessionByKey(key) : null
  if ((action === 'rename' || action === 'archive') && isClaudeSessionOnline(session)) {
    showToast('该 Claude 会话仍在线，等待 CLI 退出后才能重命名或归档', { type: 'error' })
    return
  }
  if (action === 'rename') openRename(key)
  else if (action === 'copyPath') {
    if (session?.cwd) void copyText(session.cwd, '工作目录已复制')
  } else if (action === 'refresh') refreshCurrentView(true)
  else if (action === 'end' && session) await requestEndSession(session)
  else if (action === 'archive' && session) await archiveSession(key)
}

// ---------------------------------------------------------------------------
// New session modal and directory picker
// ---------------------------------------------------------------------------

function showNewSessionError(message) {
  els.newSessionError.hidden = !message
  els.newSessionError.textContent = message || ''
}

function renderNewSessionBackend() {
  const backend = state.newSession.backend === 'codex' ? 'codex' : 'claude'
  $$('.new-backend', els.newSessionModal).forEach((button) => {
    const selected = button.dataset.newBackend === backend
    button.classList.toggle('is-active', selected)
    button.setAttribute('aria-checked', String(selected))
  })
  const title = $('#newSessionTitle')
  if (title) title.textContent = backend === 'codex' ? '新建 Codex 会话' : '新建 Claude 会话'
  els.newSessionCreate.textContent = `在此目录新建 ${backend === 'codex' ? 'Codex' : 'Claude'} 会话`
}

function renderDirectoryQuick() {
  const candidates = []
  const seen = new Set()
  const add = (label, path) => {
    if (!path || seen.has(path)) return
    seen.add(path)
    candidates.push({ label, path })
  }
  if (state.activeSession?.cwd) add('当前会话目录', state.activeSession.cwd)
  const previous = localStorage.getItem('agent-desktop.lastCwd')
  if (previous && previous !== state.activeSession?.cwd) add('上次新建目录', previous)
  if (state.newSession.home) {
    add('用户目录', state.newSession.home)
    const sep = state.newSession.home.includes('\\') ? '\\' : '/'
    add('Downloads', `${state.newSession.home}${sep}Downloads`)
  }
  els.directoryQuick.innerHTML = candidates.map((item) => `<button type="button" data-quick-dir="${escapeHtml(item.path)}">${escapeHtml(item.label)}</button>`).join('')
}

function renderDirectoryBrowser() {
  const ns = state.newSession
  if (ns.loading) {
    els.directoryBrowser.innerHTML = '<div class="directory-message"><span class="spinner" aria-hidden="true"></span><b>正在读取目录…</b><span>数据来自本机目录接口</span></div>'
    return
  }
  const currentLabel = ns.browsePath || '此电脑'
  const entries = Array.isArray(ns.entries) ? ns.entries : []
  const listHtml = entries.length
    ? entries.map((entry) => {
      const selected = ns.selectedPath === entry.path
      return `<button type="button" class="directory-entry${selected ? ' is-selected' : ''}" data-dir-path="${escapeHtml(entry.path)}" data-dir-name="${escapeHtml(entry.name)}">
        <span class="directory-entry-icon" aria-hidden="true"><svg viewBox="0 0 20 20"><path d="M2.8 5.5h5l1.5 1.8h7.9v7.9a1.3 1.3 0 0 1-1.3 1.3H4.1a1.3 1.3 0 0 1-1.3-1.3z"/></svg></span>
        <span>${escapeHtml(entry.name)}</span><small>单击选择 · 双击打开</small>
      </button>`
    }).join('')
    : '<div class="directory-message"><b>这里没有子目录</b><span>可直接选择当前目录，或在上方粘贴其他路径。</span></div>'
  els.directoryBrowser.innerHTML = `<div class="directory-current">
      <button type="button" data-dir-parent ${ns.parent == null ? 'disabled' : ''} aria-label="返回上一级"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 4.5 7 10l5.5 5.5"/></svg></button>
      <code title="${escapeHtml(currentLabel)}">${escapeHtml(currentLabel)}</code>
    </div>${listHtml}`
}

async function browseDirectory(path) {
  const ns = state.newSession
  ns.loading = true
  showNewSessionError('')
  renderDirectoryBrowser()
  try {
    const data = await api(`/api/fs/list?path=${encodeURIComponent(path || '')}`)
    ns.loading = false
    ns.browsePath = data.path || ''
    ns.parent = data.parent ?? null
    ns.entries = Array.isArray(data.entries) ? data.entries : []
    ns.home = data.home || ns.home
    ns.selectedPath = ns.browsePath
    els.newSessionCwd.value = ns.browsePath
    els.newSessionHint.textContent = ns.browsePath
      ? `已选择：${ns.browsePath}。点击右下角即可创建会话。`
      : '请选择磁盘或目录，或直接在上方粘贴完整路径。'
    renderDirectoryBrowser()
    renderDirectoryQuick()
  } catch (error) {
    ns.loading = false
    els.directoryBrowser.innerHTML = `<div class="directory-message"><b>无法读取这个目录</b><span>${escapeHtml(error.message || '目录不存在或没有访问权限')}</span></div>`
    showNewSessionError(error.message || '无法读取目录')
  }
}

async function pickDirectoryWithDialog() {
  const ns = state.newSession
  if (ns.loadingPicker) return
  const initial = els.newSessionCwd.value.trim() || ns.browsePath || ''
  ns.loadingPicker = true
  els.directoryGoBtn.disabled = true
  els.directoryGoBtn.textContent = '选择中…'
  showNewSessionError('')
  try {
    const data = await api('/api/fs/pick-directory', { method: 'POST', body: { initial } })
    if (!state.newSession.open || data?.canceled) return
    const picked = typeof data?.path === 'string' ? data.path.trim() : ''
    if (!picked) return
    ns.selectedPath = picked
    els.newSessionCwd.value = picked
    els.newSessionHint.textContent = `已选择：${picked}。点击右下角即可创建会话。`
    await browseDirectory(picked)
  } catch (error) {
    if (state.newSession.open) showNewSessionError(error?.message || '无法打开目录选择窗口')
  } finally {
    ns.loadingPicker = false
    els.directoryGoBtn.disabled = false
    els.directoryGoBtn.textContent = '选择目录'
  }
}

function openNewSessionModal() {
  closeSessionMenu()
  closeRowMenu()
  closeComposerMenu()
  if (state.palette.open) closePalette(true)
  const ns = state.newSession
  ns.open = true
  ns.backend = state.activeSession?.backend
    || (state.filter !== 'all' ? state.filter : null)
    || localStorage.getItem('agent-desktop.lastBackend')
    || 'claude'
  if (ns.backend !== 'codex') ns.backend = 'claude'
  ns.selectedPath = ''
  ns.browsePath = ''
  ns.entries = []
  ns.parent = null
  ns.loading = false
  els.newSessionError.hidden = true
  els.newSessionCwd.value = ''
  els.newSessionModal.hidden = false
  renderNewSessionBackend()
  renderDirectoryQuick()
  const initial = localStorage.getItem('agent-desktop.lastCwd') || state.activeSession?.cwd || ''
  void browseDirectory(initial)
  requestAnimationFrame(() => {
    els.newSessionCwd.focus()
    els.newSessionCwd.select()
  })
}

function closeNewSessionModal() {
  if (!state.newSession.open) return
  state.newSession.open = false
  els.newSessionModal.hidden = true
  showNewSessionError('')
}

async function createNewSession() {
  const cwd = els.newSessionCwd.value.trim()
  const backend = state.newSession.backend === 'codex' ? 'codex' : 'claude'
  if (!cwd) {
    showNewSessionError('请填写或选择一个项目目录。')
    els.newSessionCwd.focus()
    return
  }
  els.newSessionCreate.disabled = true
  els.newSessionCreate.textContent = '正在准备会话…'
  showNewSessionError('')
  try {
    await api(`/api/fs/list?path=${encodeURIComponent(cwd)}`)
    const response = await api('/api/sessions', { method: 'POST', body: { cwd, backend } })
    if (!response?.key) throw new Error('本地引擎未返回会话键')
    localStorage.setItem('agent-desktop.lastCwd', cwd)
    localStorage.setItem('agent-desktop.lastBackend', backend)
    state.config.models = state.config.models || ['haiku', 'sonnet', 'opus', 'fable']
    const resolvedBackend = response.backend === 'codex' ? 'codex' : backend
    const isCodex = resolvedBackend === 'codex'
    const session = {
      key: response.key,
      slug: response.slug || (isCodex ? 'codex' : ''),
      backend: resolvedBackend,
      mode: response.mode === 'agent' ? 'agent' : 'desktop',
      sessionId: 'new',
      cwd,
      title: '新会话',
      lastPrompt: null,
      mtime: Date.now(),
      sizeBytes: 0,
      status: 'offline',
      gitBranch: undefined,
      managed: {
        spawned: false,
        busy: false,
        waiting: false,
        sessionState: 'idle',
        clients: 0,
        pendingApprovalIds: [],
        activeTaskCount: 0,
        activeTasks: [],
        slashCommands: [],
        capabilities: isCodex
          ? {
              fileCheckpoint: false,
              branch: false,
              tailer: false,
              aiTitle: true,
              externalGate: false,
              modelCatalog: true,
              queries: ['mcp_status'],
            }
          : {
              fileCheckpoint: true,
              branch: true,
              tailer: true,
              aiTitle: true,
              externalGate: true,
              modelCatalog: false,
              queries: ['get_context_usage', 'mcp_status', 'get_settings'],
            },
      },
    }
    state.sessions = [session, ...state.sessions.filter((item) => item.key !== session.key)]
    state.sessionOrder.set(session.key, Date.now())
    state.sessionMetaSignatures.set(session.key, `${session.title || ''}|${session.lastPrompt || ''}`)
    closeNewSessionModal()
    selectSession(session.key, { session })
    if (state.pendingPrompt) {
      els.promptInput.value = state.pendingPrompt
      state.pendingPrompt = ''
      growPromptInput()
      updateComposerState()
    }
    setTimeout(() => els.promptInput.focus(), 150)
    showToast(`新会话已就绪，输入第一条指令后启动 ${isCodex ? 'Codex' : 'Claude'}`)
  } catch (error) {
    showNewSessionError(error.message || '无法在该目录新建会话')
  } finally {
    els.newSessionCreate.disabled = false
    renderNewSessionBackend()
  }
}

// ---------------------------------------------------------------------------
// #046 Command palette
// ---------------------------------------------------------------------------

const PALETTE_ICONS = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  moon: '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z"/>',
  panel: '<rect x="3.5" y="4" width="17" height="16" rx="3"/><path d="M14 4v16"/>',
  side: '<rect x="3.5" y="4" width="17" height="16" rx="3"/><path d="M8.5 4v16"/>',
  refresh: '<path d="M19 8a7.5 7.5 0 1 0 .2 7.2"/><path d="M19 3v5h-5"/>',
  archive: '<path d="M4 7h16v13H4zM3 4h18v3H3zM9 11h6"/>',
}

function paletteCommands() {
  const commands = [
    { type: 'action', action: 'new', group: '命令', label: '新建 AI 会话', sub: '选择 Claude 或 Codex 及工作目录', icon: 'plus', color: 'linear-gradient(140deg,#df8a6b,#bd6046)', shortcut: 'Ctrl N', keywords: 'new session create 新建 会话 ccode codex' },
    { type: 'action', action: 'theme', group: '命令', label: state.theme === 'dark' ? '切换到浅色主题' : '切换到深色主题', sub: '仅影响桌面端外观', icon: 'moon', plain: true, keywords: 'theme dark light 主题 明暗' },
    { type: 'action', action: 'inspector', group: '命令', label: '切换会话详情面板', sub: '上下文占用、工具轨迹与会话信息', icon: 'panel', plain: true, keywords: 'inspector panel 详情 工具' },
    { type: 'action', action: 'sidebar', group: '命令', label: '展开或收起历史侧栏', sub: '在完整列表与图标栏之间切换', icon: 'side', plain: true, shortcut: 'Ctrl B', keywords: 'sidebar history 历史 侧栏' },
    { type: 'action', action: 'refresh', group: '命令', label: '刷新会话与状态', sub: '重新读取历史、连接和运行状态', icon: 'refresh', plain: true, keywords: 'refresh reload 刷新' },
  ]
  if (state.activeSession) {
    commands.push({ type: 'action', action: 'rename', group: '命令', label: '重命名当前会话', sub: getSessionTitle(state.activeSession), icon: 'plus', plain: true, keywords: 'rename 重命名' })
    commands.push({ type: 'action', action: 'archive', group: '命令', label: '归档当前会话', sub: getSessionTitle(state.activeSession), icon: 'archive', plain: true, keywords: 'archive delete 归档' })
  }
  return commands
}

function buildPaletteItems(query) {
  const q = query.trim().toLowerCase()
  const sessionItems = state.sessions
    .filter((session) => sessionMatches(session, state.filter, ''))
    .filter((session) => !q || [getSessionTitle(session), session.cwd, session.lastPrompt, session.sessionId, projectName(session.cwd)].filter(Boolean).some((value) => String(value).toLowerCase().includes(q)))
    .sort((a, b) => sessionOrderTime(b) - sessionOrderTime(a))
    .slice(0, q ? 7 : 6)
    .map((session) => ({
      type: 'session',
      key: session.key,
      group: '历史会话',
      label: getSessionTitle(session),
      sub: `${session.key === state.activeKey ? '当前 · ' : ''}${projectName(session.cwd)} · ${formatRelativeTime(sessionOrderTime(session))}`,
      initial: sessionInitial(session),
      keywords: '',
    }))
  const commands = paletteCommands().filter((item) => !q || `${item.label} ${item.sub} ${item.keywords}`.toLowerCase().includes(q))
  return [...sessionItems, ...commands]
}

function paletteHighlight(text, query) {
  return highlightMatch(text, query)
}

function paintPaletteSelection(instant = false) {
  const options = $$('.u046-op', els.paletteList)
  const highlight = $('.u046-hl', els.commandPalette)
  if (!options.length) {
    els.paletteInput.removeAttribute('aria-activedescendant')
    highlight.style.opacity = '0'
    return
  }
  state.palette.active = (state.palette.active + options.length) % options.length
  options.forEach((option, index) => option.setAttribute('aria-selected', String(index === state.palette.active)))
  els.paletteInput.setAttribute('aria-activedescendant', options[state.palette.active].id)
  if (instant) highlight.style.transition = 'none'
  const option = options[state.palette.active]
  const top = option.offsetTop + 6
  highlight.style.opacity = '1'
  highlight.style.setProperty('--y', `${top}px`)
  if (instant) {
    void highlight.offsetWidth
    highlight.style.transition = ''
  }
  const body = $('.u046-body', els.commandPalette)
  if (top + option.offsetHeight > body.scrollTop + body.clientHeight) {
    body.scrollTo({ top: top + option.offsetHeight - body.clientHeight + 6, behavior: instant || reducedMotion.matches ? 'auto' : 'smooth' })
  } else if (top < body.scrollTop + 30) {
    body.scrollTo({ top: state.palette.active === 0 ? 0 : top - 30, behavior: instant || reducedMotion.matches ? 'auto' : 'smooth' })
  }
}

function renderPalette() {
  const query = els.paletteInput.value
  state.palette.items = buildPaletteItems(query)
  state.palette.active = state.palette.items.length ? 0 : -1
  let html = ''
  let currentGroup = ''
  let index = 0
  for (const item of state.palette.items) {
    if (item.group !== currentGroup) {
      currentGroup = item.group
      html += `<li class="u046-g" role="presentation">${escapeHtml(currentGroup)}</li>`
    }
    const icon = item.initial
      ? `<span class="u046-ic plain" aria-hidden="true">${escapeHtml(item.initial)}</span>`
      : `<span class="u046-ic${item.plain ? ' plain' : ''}"${item.color ? ` style="--c:${item.color}"` : ''} aria-hidden="true"><svg viewBox="0 0 24 24">${PALETTE_ICONS[item.icon] || PALETTE_ICONS.plus}</svg></span>`
    html += `<li class="u046-op" role="option" id="palette-op-${index}" data-palette-index="${index}" style="--i:${index}" aria-selected="false">
      ${icon}
      <span class="u046-op-label">${paletteHighlight(item.label, query)}<small>${escapeHtml(item.sub || '')}</small></span>
      ${item.shortcut ? `<kbd class="u046-kbd">${escapeHtml(item.shortcut)}</kbd>` : ''}
    </li>`
    index += 1
  }
  if (!index) {
    html = `<li class="u046-empty" role="presentation"><b>没有找到“${escapeHtml(query.trim())}”</b>换一个关键词，或从左侧新建会话</li>`
  }
  els.paletteList.innerHTML = html
  const options = $$('.u046-op', els.paletteList)
  options.forEach((option, optionIndex) => {
    option.addEventListener('pointermove', () => {
      if (state.palette.active !== optionIndex) {
        state.palette.active = optionIndex
        paintPaletteSelection(false)
      }
    })
    option.addEventListener('click', () => {
      state.palette.active = optionIndex
      paintPaletteSelection(false)
      runPaletteSelection()
    })
  })
  requestAnimationFrame(() => paintPaletteSelection(true))
}

function openPalette() {
  if (state.palette.open) return
  closeComposerMenu()
  closeSessionMenu()
  closeRowMenu()
  clearTimeout(state.palette.closeTimer)
  clearTimeout(state.palette.doneTimer)
  clearTimeout(state.palette.actionTimer)
  state.palette.open = true
  state.palette.pendingAction = null
  els.paletteDone.classList.remove('show')
  els.paletteLayer.hidden = false
  els.commandPalette.classList.add('is-closed')
  els.paletteInput.value = ''
  els.paletteInput.setAttribute('aria-expanded', 'true')
  renderPalette()
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      els.commandPalette.classList.remove('is-closed')
      els.paletteInput.focus()
    })
  })
}

function closePalette(immediate = false, preserveAction = false) {
  clearTimeout(state.palette.closeTimer)
  clearTimeout(state.palette.doneTimer)
  if (!preserveAction) {
    clearTimeout(state.palette.actionTimer)
    state.palette.pendingAction = null
  }
  state.palette.open = false
  els.paletteInput.setAttribute('aria-expanded', 'false')
  els.commandPalette.classList.add('is-closed')
  const hide = () => {
    if (!state.palette.open) {
      els.paletteLayer.hidden = true
      els.paletteDone.classList.remove('show')
    }
  }
  if (immediate || reducedMotion.matches) hide()
  else state.palette.closeTimer = setTimeout(hide, 480)
}

function executePaletteItem(item) {
  if (!item) return
  if (item.type === 'session') {
    selectSession(item.key)
    return
  }
  switch (item.action) {
    case 'new': openNewSessionModal(); break
    case 'theme': toggleTheme(); break
    case 'inspector': toggleInspector(); break
    case 'sidebar': toggleSidebar(); break
    case 'refresh': refreshCurrentView(true); break
    case 'rename': openRename(); break
    case 'archive': if (state.activeSession) void archiveSession(state.activeKey); break
    default: break
  }
}

function runPaletteSelection() {
  const item = state.palette.items[state.palette.active]
  if (!item) return
  const option = $$('.u046-op', els.paletteList)[state.palette.active]
  if (option?.animate && !reducedMotion.matches) {
    option.animate([{ transform: 'scale(.97)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' })
  }
  els.paletteDone.textContent = `执行 · ${item.label}`
  els.paletteDone.classList.add('show')
  closePalette(false, true)
  state.palette.pendingAction = item
  state.palette.actionTimer = setTimeout(() => {
    const pending = state.palette.pendingAction
    state.palette.pendingAction = null
    if (pending) executePaletteItem(pending)
  }, reducedMotion.matches ? 40 : 180)
}

// ---------------------------------------------------------------------------
// Layout: sidebar rail, inspector drawer, backdrop and breakpoints
// ---------------------------------------------------------------------------

function syncSidebarRailClass() {
  const mobileOpen = els.app.classList.contains('is-sidebar-open')
  if (mobileSidebarQuery.matches && mobileOpen) {
    els.sidebarRoot.classList.remove('is-rail')
    els.sidebarToggle.setAttribute('aria-expanded', 'true')
    els.sidebarToggle.setAttribute('aria-label', '收起侧边栏')
    return
  }
  els.sidebarRoot.classList.toggle('is-rail', state.sidebarRail)
  els.sidebarToggle.setAttribute('aria-expanded', String(!state.sidebarRail))
  els.sidebarToggle.setAttribute('aria-label', state.sidebarRail ? '展开侧边栏' : '收起侧边栏')
}

function updateDrawerBackdrop() {
  const sidebarOpen = els.app.classList.contains('is-sidebar-open')
  const inspectorOpen = !desktopInspectorQuery.matches && els.workspace.classList.contains('is-inspector-open')
  els.drawerBackdrop.hidden = !(sidebarOpen || inspectorOpen)
  els.drawerBackdrop.dataset.mode = sidebarOpen ? 'sidebar' : inspectorOpen ? 'inspector' : ''
}

function toggleSidebar() {
  if (mobileSidebarQuery.matches) {
    const open = els.app.classList.toggle('is-sidebar-open')
    if (open) closeInspectorDrawer()
    syncSidebarRailClass()
    updateDrawerBackdrop()
    requestAnimationFrame(updateSessionHighlight)
    return
  }
  state.sidebarRail = !state.sidebarRail
  localStorage.setItem('agent-desktop.sidebarRail', state.sidebarRail ? '1' : '0')
  syncSidebarRailClass()
  updateDrawerBackdrop()
  requestAnimationFrame(updateSessionHighlight)
}

function closeMobileSidebar() {
  els.app.classList.remove('is-sidebar-open')
  syncSidebarRailClass()
  updateDrawerBackdrop()
  requestAnimationFrame(updateSessionHighlight)
}

function syncInspectorButton() {
  const open = desktopInspectorQuery.matches
    ? !els.workspace.classList.contains('is-inspector-closed')
    : els.workspace.classList.contains('is-inspector-open')
  state.inspectorOpen = open
  els.inspectorToggle.setAttribute('aria-expanded', String(open))
  els.inspectorToggle.classList.toggle('is-active', open)
  els.inspectorToggle.setAttribute('aria-label', open ? '关闭会话详情' : '打开会话详情')
  els.inspectorToggle.title = open ? '关闭会话详情' : '打开会话详情'
}

function closeInspectorDrawer() {
  if (desktopInspectorQuery.matches) return
  els.workspace.classList.remove('is-inspector-open')
  syncInspectorButton()
  updateDrawerBackdrop()
}

function toggleInspector(force = null) {
  if (desktopInspectorQuery.matches) {
    const currentlyClosed = els.workspace.classList.contains('is-inspector-closed')
    const shouldOpen = force == null ? currentlyClosed : force
    els.workspace.classList.toggle('is-inspector-closed', !shouldOpen)
    syncInspectorButton()
    updateDrawerBackdrop()
    if (shouldOpen) requestAnimationFrame(() => inspectorThumb(state.inspectorTab, 1))
    return
  }
  const currentlyOpen = els.workspace.classList.contains('is-inspector-open')
  const shouldOpen = force == null ? !currentlyOpen : force
  els.workspace.classList.toggle('is-inspector-open', shouldOpen)
  if (shouldOpen) {
    closeMobileSidebar()
    requestAnimationFrame(() => inspectorThumb(state.inspectorTab, 1))
  }
  syncInspectorButton()
  updateDrawerBackdrop()
}

function handleBreakpointChange() {
  if (desktopInspectorQuery.matches) {
    els.workspace.classList.remove('is-inspector-open')
    els.workspace.classList.remove('is-inspector-closed')
  } else {
    els.workspace.classList.remove('is-inspector-closed')
    els.workspace.classList.remove('is-inspector-open')
  }
  if (!mobileSidebarQuery.matches) els.app.classList.remove('is-sidebar-open')
  syncSidebarRailClass()
  syncInspectorButton()
  updateDrawerBackdrop()
  requestAnimationFrame(() => {
    inspectorThumb(state.inspectorTab, 1)
    updateSessionHighlight()
  })
}

function closeTopmostOverlay() {
  if (state.composerMenu) {
    closeComposerMenu()
    return true
  }
  if (state.palette.open) {
    closePalette()
    return true
  }
  if (state.newSession.open) {
    closeNewSessionModal()
    return true
  }
  if (!els.renameLayer.hidden) {
    closeRename()
    return true
  }
  if (!els.rowMenu.hidden) {
    closeRowMenu()
    return true
  }
  if (!els.sessionMenu.hidden) {
    closeSessionMenu()
    return true
  }
  if (els.app.classList.contains('is-sidebar-open')) {
    closeMobileSidebar()
    return true
  }
  if (els.workspace.classList.contains('is-inspector-open')) {
    closeInspectorDrawer()
    return true
  }
  return false
}

function focusSessionSearch() {
  if (mobileSidebarQuery.matches && !els.app.classList.contains('is-sidebar-open')) {
    els.app.classList.add('is-sidebar-open')
    closeInspectorDrawer()
    syncSidebarRailClass()
    updateDrawerBackdrop()
  }
  els.sessionSearch.focus()
  els.sessionSearch.select()
}

// ---------------------------------------------------------------------------
// Event wiring
// ---------------------------------------------------------------------------

function isTypingTarget(target) {
  if (!(target instanceof Element)) return false
  return Boolean(target.closest('input, textarea, select, [contenteditable="true"]'))
}

function bindEvents() {
  els.sidebarToggle.addEventListener('click', toggleSidebar)
  els.mobileSidebarBtn.addEventListener('click', () => {
    const open = !els.app.classList.contains('is-sidebar-open')
    els.app.classList.toggle('is-sidebar-open', open)
    if (open) closeInspectorDrawer()
    syncSidebarRailClass()
    updateDrawerBackdrop()
    requestAnimationFrame(updateSessionHighlight)
  })
  els.railNewSession.addEventListener('click', openNewSessionModal)
  els.newSessionBtn.addEventListener('click', openNewSessionModal)
  els.emptyNewSession.addEventListener('click', openNewSessionModal)

  els.sessionSearch.addEventListener('input', renderSessionSearchAutocomplete)
  els.sessionSearch.addEventListener('click', () => {
    if (els.sessionSearch.value.trim()) renderSessionSearchAutocomplete()
  })
  els.sessionSearch.addEventListener('keydown', (event) => {
    const open = els.sessionSearchRoot.classList.contains('is-open')
    if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && state.searchList.length) {
      event.preventDefault()
      if (!open) {
        renderSessionSearchAutocomplete()
        return
      }
      state.searchActive = (state.searchActive + (event.key === 'ArrowDown' ? 1 : -1) + state.searchList.length) % state.searchList.length
      paintSessionSearch()
    } else if (event.key === 'Enter' && open && state.searchActive >= 0) {
      event.preventDefault()
      chooseSessionSearchResult(state.searchActive)
    } else if (event.key === 'Escape' && open) {
      event.preventDefault()
      event.stopPropagation()
      closeSessionSearch()
    }
  })
  els.sessionSearchResults.addEventListener('pointermove', (event) => {
    const option = event.target.closest('.u429-o')
    if (!option) return
    const index = Number(option.dataset.searchIndex)
    if (Number.isFinite(index) && index !== state.searchActive) {
      state.searchActive = index
      paintSessionSearch()
    }
  })
  els.sessionSearchResults.addEventListener('click', (event) => {
    const option = event.target.closest('.u429-o')
    if (option) chooseSessionSearchResult(Number(option.dataset.searchIndex))
  })

  $$('.u417-filter button', els.sidebarRoot).forEach((button) => {
    button.addEventListener('click', () => {
      const next = button.dataset.sessionFilter
      state.filter = ['all', 'claude', 'codex'].includes(next) ? next : 'all'
      localStorage.setItem('agent-desktop.filter.v2', state.filter)
      filterSessionsFromSidebar()
    })
  })
  els.sessionList.addEventListener('click', (event) => {
    const more = event.target.closest('[data-session-more]')
    if (more) {
      event.stopPropagation()
      openRowMenu(more.dataset.sessionMore, more)
      return
    }
    const select = event.target.closest('[data-session-select]')
    if (select) selectSession(select.dataset.sessionSelect)
  })
  els.sessionList.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    const current = event.target.closest('[data-session-select]')
    if (!current) return
    const all = $$('[data-session-select]', els.sessionList)
    const index = all.indexOf(current)
    const next = all[index + (event.key === 'ArrowDown' ? 1 : -1)]
    if (next) {
      event.preventDefault()
      next.focus()
    }
  })

  els.sessionTitleBtn.addEventListener('click', () => openRename())
  els.paletteBtn.addEventListener('click', openPalette)
  els.emptyOpenPalette.addEventListener('click', openPalette)
  els.themeBtn.addEventListener('click', toggleTheme)
  els.themeBtnRail.addEventListener('click', toggleTheme)
  els.inspectorToggle.addEventListener('click', () => toggleInspector())
  els.inspectorClose.addEventListener('click', closeInspectorDrawer)
  els.sessionMenuBtn.addEventListener('click', (event) => {
    event.stopPropagation()
    toggleSessionMenu()
  })
  els.sessionMenu.addEventListener('click', (event) => {
    const button = event.target.closest('[data-session-action]')
    if (button) void handleSessionMenuAction(button.dataset.sessionAction)
  })
  els.rowMenu.addEventListener('click', (event) => {
    const button = event.target.closest('[data-row-action]')
    if (!button) return
    const key = state.rowMenuKey
    closeRowMenu()
    void handleSessionMenuAction(button.dataset.rowAction, key)
  })

  els.messagesScroll.addEventListener('scroll', handleMessagesScroll, { passive: true })
  els.scrollBottomBtn.addEventListener('click', () => scrollToBottom(true))
  els.loadOlderBtn.addEventListener('click', loadOlderHistory)
  els.messagesScroll.addEventListener('click', (event) => {
    const copyButton = event.target.closest('.u008-btn')
    if (copyButton) {
      const wrapper = copyButton.closest('.u008')
      const code = $('.u008-code > code', wrapper)
      const text = code?.textContent || ''
      void copyText(text, '代码已复制').then((ok) => {
        if (!ok) return
        clearTimeout(wrapper.copyTimer)
        wrapper.classList.remove('is-copied')
        void wrapper.offsetWidth
        wrapper.classList.add('is-copied')
        const tip = $('.u008-tip', wrapper)
        if (tip) tip.textContent = '已复制'
        wrapper.copyTimer = setTimeout(() => {
          if (!wrapper.isConnected) return
          wrapper.classList.remove('is-copied')
          if (tip) tip.textContent = ''
        }, 1800)
      })
      return
    }
    const msgCopy = event.target.closest('[data-copy-message]')
    if (msgCopy) {
      const message = findMessageById(msgCopy.dataset.copyMessage)
      if (message) {
        const text = message.role === 'assistant'
          ? (message.blocks || []).filter((block) => block.kind === 'text' && block.text).map((block) => block.text).join('\n\n').trim()
          : userTextOf(message)
        if (text) void copyText(text, '消息已复制')
      }
      return
    }
    const link = event.target.closest('a[href]')
    if (link && !/^https?:|^mailto:/i.test(link.getAttribute('href') || '')) event.preventDefault()
  })
  els.messagesScroll.addEventListener('toggle', () => {
    // Native <details> keeps its own state; React-free rendering reads it before each rerender.
  }, true)

  els.approvalList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-approval-action]')
    if (button) {
      decideApproval(button.dataset.requestId, button.dataset.approvalAction)
    }
  })
  els.approvalList.addEventListener('change', (event) => {
    if (!event.target.classList.contains('u455-cb')) return
    const card = event.target.closest('[data-approval-id]')
    const approval = state.approvals.find((item) => item.requestId === card?.dataset.approvalId)
    if (approval) approval.checked = event.target.checked
  })
  els.jumpApprovalBtn.addEventListener('click', () => {
    const first = $('.u455.approval-card', els.approvalList)
    if (!first) return
    first.scrollIntoView({ block: 'center', behavior: reducedMotion.matches ? 'auto' : 'smooth' })
    $('.u455-ok', first)?.focus({ preventScroll: true })
  })

  els.promptInput.addEventListener('input', () => {
    resetPromptHistoryNav()
    growPromptInput()
    updateComposerState()
  })
  els.promptInput.addEventListener('keydown', (event) => {
    if (event.isComposing || event.keyCode === 229) return
    if ((event.key === 'ArrowUp' || event.key === 'ArrowDown') && !event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey) {
      if (navigatePromptHistory(event.key === 'ArrowUp' ? -1 : 1, event)) return
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      const hasInput = Boolean(els.promptInput.value.trim() || state.attachments.length)
      if (isBusy()) {
        if (hasInput) sendCurrentMessage()
        else interruptCurrent()
      } else {
        sendCurrentMessage()
      }
    } else if (event.key === 'Escape' && isBusy()) {
      event.preventDefault()
      event.stopPropagation()
      interruptCurrent()
    }
  })
  els.composerBox.addEventListener('mousedown', (event) => {
    if (event.target === els.composerBox && !els.promptInput.disabled) {
      event.preventDefault()
      els.promptInput.focus({ preventScroll: true })
    }
  })
  els.sendBtn.addEventListener('click', () => {
    const hasInput = Boolean(els.promptInput.value.trim() || state.attachments.length)
    if (isBusy() && !hasInput) interruptCurrent()
    else sendCurrentMessage()
  })
  els.attachBtn.addEventListener('click', () => els.imageInput.click())
  els.imageInput.addEventListener('change', () => void addFiles(els.imageInput.files))
  els.promptInput.addEventListener('paste', (event) => {
    const data = event.clipboardData
    if (!data) return
    const files = []
    for (const item of Array.from(data.items || [])) {
      if (item.kind === 'file') {
        const file = item.getAsFile()
        if (file) files.push(file)
      }
    }
    if (!files.length) {
      for (const file of Array.from(data.files || [])) {
        if (file) files.push(file)
      }
    }
    if (!files.length) return
    event.preventDefault()
    void addFiles(files)
  })
  let dragDepth = 0
  const dragHasFiles = (event) => Array.from(event.dataTransfer?.types || []).includes('Files')
  const setDropActive = (active) => {
    if (els.dropOverlay) els.dropOverlay.hidden = !active
  }
  window.addEventListener('dragenter', (event) => {
    if (!dragHasFiles(event)) return
    event.preventDefault()
    dragDepth += 1
    setDropActive(true)
  })
  window.addEventListener('dragover', (event) => {
    if (!dragHasFiles(event)) return
    event.preventDefault()
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
  })
  window.addEventListener('dragleave', (event) => {
    if (!dragHasFiles(event)) return
    dragDepth = Math.max(0, dragDepth - 1)
    if (dragDepth === 0) setDropActive(false)
  })
  window.addEventListener('drop', (event) => {
    if (!dragHasFiles(event)) return
    event.preventDefault()
    dragDepth = 0
    setDropActive(false)
    if (!state.activeSession || state.activeSession.dirExists === false) {
      showToast('请先选择或新建一个会话，再添加文件', { type: 'error' })
      return
    }
    void addFiles(event.dataTransfer?.files)
  })
  els.attachmentTray.addEventListener('click', (event) => {
    const button = event.target.closest('[data-remove-attachment]')
    if (!button) return
    state.attachments.splice(Number(button.dataset.removeAttachment), 1)
    renderAttachments()
    updateComposerState()
    els.promptInput.focus()
  })
  els.modelPill.addEventListener('click', (event) => {
    event.stopPropagation()
    openComposerMenu('model')
  })
  els.modePill.addEventListener('click', (event) => {
    event.stopPropagation()
    openComposerMenu('mode')
  })
  els.effortPill.addEventListener('click', (event) => {
    event.stopPropagation()
    openComposerMenu('effort')
  })
  els.composerMenu.addEventListener('click', (event) => {
    event.stopPropagation()
    const button = event.target.closest('[data-menu-value]')
    if (button) chooseComposerMenuValue(button.dataset.menuValue)
  })

  els.quickPrompts.addEventListener('click', (event) => {
    const button = event.target.closest('[data-prompt]')
    if (!button) return
    const prompt = button.dataset.prompt || ''
    if (!state.activeSession) {
      state.pendingPrompt = prompt
      openNewSessionModal()
      return
    }
    els.promptInput.value = prompt
    growPromptInput()
    updateComposerState()
    els.promptInput.focus()
    els.promptInput.setSelectionRange(prompt.length, prompt.length)
  })

  els.inspectorTabs.addEventListener('click', (event) => {
    const tab = event.target.closest('.u416-tab')
    if (tab) selectInspectorTab($$('.u416-tab', els.inspectorTabs).indexOf(tab))
  })
  els.inspectorTabs.addEventListener('keydown', (event) => {
    const tabs = $$('.u416-tab', els.inspectorTabs)
    const current = tabs.indexOf(document.activeElement)
    if (current < 0) return
    const target = event.key === 'ArrowRight' ? current + 1
      : event.key === 'ArrowLeft' ? current - 1
        : event.key === 'Home' ? 0
          : event.key === 'End' ? tabs.length - 1
            : null
    if (target == null) return
    event.preventDefault()
    selectInspectorTab((target + tabs.length) % tabs.length, true)
  })
  els.inspectorWrap.addEventListener('click', (event) => {
    const toolButton = event.target.closest('[data-tool-jump]')
    if (toolButton) {
      scrollToTool(toolButton.dataset.toolJump)
      return
    }
    if (event.target.closest('[data-copy-cwd]')) {
      if (state.activeSession?.cwd) void copyText(state.activeSession.cwd, '工作目录已复制')
    }
  })

  els.newSessionClose.addEventListener('click', closeNewSessionModal)
  els.newSessionCancel.addEventListener('click', closeNewSessionModal)
  els.newSessionModal.addEventListener('click', (event) => {
    const button = event.target.closest('[data-new-backend]')
    if (!button) return
    state.newSession.backend = button.dataset.newBackend === 'codex' ? 'codex' : 'claude'
    localStorage.setItem('agent-desktop.lastBackend', state.newSession.backend)
    renderNewSessionBackend()
  })
  els.newSessionModal.addEventListener('mousedown', (event) => {
    if (event.target === els.newSessionModal) closeNewSessionModal()
  })
  els.directoryGoBtn.addEventListener('click', () => void pickDirectoryWithDialog())
  els.newSessionCwd.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      if ((event.ctrlKey || event.metaKey) && !event.shiftKey) void createNewSession()
      else void browseDirectory(els.newSessionCwd.value.trim())
    }
  })
  els.newSessionCwd.addEventListener('input', () => {
    state.newSession.selectedPath = els.newSessionCwd.value.trim()
    showNewSessionError('')
  })
  els.newSessionCreate.addEventListener('click', () => void createNewSession())
  els.directoryQuick.addEventListener('click', (event) => {
    const button = event.target.closest('[data-quick-dir]')
    if (button) void browseDirectory(button.dataset.quickDir)
  })
  els.directoryBrowser.addEventListener('click', (event) => {
    if (event.target.closest('[data-dir-parent]')) {
      if (state.newSession.parent != null) void browseDirectory(state.newSession.parent)
      return
    }
    const entry = event.target.closest('[data-dir-path]')
    if (!entry) return
    const path = entry.dataset.dirPath
    state.newSession.selectedPath = path
    els.newSessionCwd.value = path
    els.newSessionHint.textContent = `已选择：${path}。点击右下角即可创建会话。`
    $$('.directory-entry', els.directoryBrowser).forEach((item) => item.classList.toggle('is-selected', item === entry))
    showNewSessionError('')
  })
  els.directoryBrowser.addEventListener('dblclick', (event) => {
    const entry = event.target.closest('[data-dir-path]')
    if (entry) void browseDirectory(entry.dataset.dirPath)
  })
  els.directoryBrowser.addEventListener('keydown', (event) => {
    const entry = event.target.closest('[data-dir-path]')
    if (entry && event.key === 'Enter' && event.ctrlKey) void browseDirectory(entry.dataset.dirPath)
  })

  els.renameForm.addEventListener('submit', submitRename)
  els.renameCancel.addEventListener('click', closeRename)
  els.renameLayer.addEventListener('mousedown', (event) => {
    if (event.target === els.renameLayer) closeRename()
  })

  els.paletteLayer.addEventListener('mousedown', (event) => {
    if (event.target === els.paletteLayer) closePalette()
  })
  els.paletteInput.addEventListener('input', renderPalette)
  els.paletteInput.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!state.palette.items.length) return
      state.palette.active += event.key === 'ArrowDown' ? 1 : -1
      paintPaletteSelection(false)
    } else if (event.key === 'Enter' && !event.isComposing && event.keyCode !== 229) {
      event.preventDefault()
      runPaletteSelection()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      closePalette()
    }
  })

  els.drawerBackdrop.addEventListener('click', () => {
    if (els.drawerBackdrop.dataset.mode === 'sidebar') closeMobileSidebar()
    else closeInspectorDrawer()
  })
  els.connectionRetry.addEventListener('click', () => void retryBackend())

  document.addEventListener('click', (event) => {
    if (!event.target.closest('#composer')) closeComposerMenu()
    if (!event.target.closest('.menu-anchor')) closeSessionMenu()
    if (!event.target.closest('#rowMenu') && !event.target.closest('[data-session-more]')) closeRowMenu()
    if (!event.target.closest('#sessionSearchRoot')) closeSessionSearch()
  })

  document.addEventListener('keydown', (event) => {
    const mod = event.ctrlKey || event.metaKey
    if (event.key === 'Escape') {
      if (closeTopmostOverlay()) {
        event.preventDefault()
      }
      return
    }
    if (mod && !event.altKey && event.key.toLowerCase() === 'k') {
      if (state.newSession.open) return
      event.preventDefault()
      if (state.palette.open) closePalette()
      else openPalette()
      return
    }
    if (mod && !event.altKey && event.key.toLowerCase() === 'n') {
      event.preventDefault()
      openNewSessionModal()
      return
    }
    if (mod && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'b') {
      event.preventDefault()
      toggleSidebar()
      return
    }
    if (event.key === 'F2' && state.activeSession && !isTypingTarget(event.target)) {
      event.preventDefault()
      openRename()
      return
    }
    if (event.key === '/' && !isTypingTarget(event.target) && !state.palette.open && !state.newSession.open && els.renameLayer.hidden) {
      event.preventDefault()
      focusSessionSearch()
      return
    }
    if (mod && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'r' && !isTypingTarget(event.target)) {
      event.preventDefault()
      refreshCurrentView(true)
    }
  })

  window.addEventListener('resize', () => {
    if (!els.composerMenu.hidden) closeComposerMenu()
    handleBreakpointChange()
  })
  window.addEventListener('hashchange', () => {
    const key = new URLSearchParams(location.hash.slice(1)).get('session')
    if (key && key !== state.activeKey && getSessionByKey(key)) selectSession(key)
  })
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && state.appReady) {
      void refreshSessions({ silent: true })
      if (state.activeSession && !state.wsConnected) connectSocket(state.socketEpoch)
    }
  })
  window.addEventListener('beforeunload', () => {
    state.socketEpoch += 1
    closeSocket()
  })
}

// ---------------------------------------------------------------------------
// Boot and background synchronization
// ---------------------------------------------------------------------------

let sessionPollTimer = 0
let backendPollTimer = 0

function setBannerConnecting() {
  els.connectionBanner.hidden = false
  els.connectionBanner.classList.remove('is-offline')
  els.connectionBannerText.textContent = '正在连接本地引擎…'
}

async function loadBackendStatus() {
  const [models, backends, codexModels] = await Promise.allSettled([
    api('/api/claude/model-names', { timeoutMs: 10_000 }),
    api('/api/backends/status', { timeoutMs: 10_000 }),
    api('/api/codex/models', { timeoutMs: 10_000 }),
  ])
  if (models.status === 'fulfilled' && models.value?.models && typeof models.value.models === 'object') state.modelNames = models.value.models
  if (backends.status === 'fulfilled' && backends.value && typeof backends.value === 'object') state.backends = backends.value
  if (codexModels.status === 'fulfilled' && Array.isArray(codexModels.value?.models)) state.codexModels = codexModels.value.models
  updateBackendFooter()
  updateComposerState()
}

async function bootstrap(options = {}) {
  const { initial = false } = options
  setBannerConnecting()
  const [healthResult, configResult, modelsResult, backendsResult, codexModelsResult] = await Promise.allSettled([
    api('/__desk/health', { timeoutMs: 10_000 }),
    api('/api/config', { timeoutMs: 10_000 }),
    api('/api/claude/model-names', { timeoutMs: 10_000 }),
    api('/api/backends/status', { timeoutMs: 10_000 }),
    api('/api/codex/models', { timeoutMs: 10_000 }),
  ])
  if (healthResult.status === 'fulfilled' && healthResult.value) {
    state.deskVersion = healthResult.value.deskVersion || state.deskVersion
    state.adapterFor = healthResult.value.adapterFor || state.adapterFor
    state.backendStale = typeof healthResult.value.codeStamp !== 'string' || !healthResult.value.codeStamp
  }
  if (configResult.status !== 'fulfilled') {
    state.appReady = true
    setBackendAvailability(false, configResult.reason?.message || '本地引擎尚未就绪')
    renderSessionList()
    renderHeader()
    renderAllMessages({ forceBottom: true })
    return false
  }
  state.config = { ...state.config, ...(configResult.value || {}) }
  if (modelsResult.status === 'fulfilled' && modelsResult.value?.models) state.modelNames = modelsResult.value.models
  if (backendsResult.status === 'fulfilled' && backendsResult.value) state.backends = backendsResult.value
  if (codexModelsResult.status === 'fulfilled' && Array.isArray(codexModelsResult.value?.models)) state.codexModels = codexModelsResult.value.models
  setBackendAvailability(true)
  updateBackendFooter()
  await refreshSessions({ initial: initial && !state.activeSession })
  return true
}

async function retryBackend() {
  els.connectionRetry.disabled = true
  els.connectionBannerText.textContent = '正在重新连接…'
  const ok = await bootstrap({ initial: !state.activeSession })
  els.connectionRetry.disabled = false
  if (ok) {
    if (state.activeKey && !state.wsConnected) connectSocket(state.socketEpoch)
    showToast('已重新连接本地引擎')
  } else {
    showToast('本地引擎仍未就绪，请检查 Agent-Desktop 服务', { type: 'error' })
  }
}

function setupPaneResizers() {
  const root = document.documentElement
  const savedSidebar = Number(localStorage.getItem('agent-desktop.sidebarWidth'))
  if (Number.isFinite(savedSidebar) && savedSidebar >= 200) {
    root.style.setProperty('--sidebar-w', `${Math.min(440, savedSidebar)}px`)
  }
  const savedInspector = Number(localStorage.getItem('agent-desktop.inspectorWidth'))
  if (Number.isFinite(savedInspector) && savedInspector >= 260) {
    root.style.setProperty('--inspector-w', `${Math.min(560, savedInspector)}px`)
  }
  const bind = (handle, kind) => {
    if (!handle) return
    handle.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return
      if (kind === 'sidebar' && mobileSidebarQuery.matches) return
      if (kind === 'inspector' && !desktopInspectorQuery.matches) return
      const target = kind === 'sidebar' ? els.sidebar : els.inspectorWrap
      const startX = event.clientX
      const startWidth = target.getBoundingClientRect().width
      if (!startWidth) return
      event.preventDefault()
      handle.setPointerCapture?.(event.pointerId)
      document.body.classList.add('is-resizing-pane')
      handle.classList.add('is-dragging')
      const onMove = (moveEvent) => {
        const delta = moveEvent.clientX - startX
        if (kind === 'sidebar') {
          const next = Math.max(200, Math.min(440, Math.round(startWidth + delta)))
          root.style.setProperty('--sidebar-w', `${next}px`)
        } else {
          const next = Math.max(260, Math.min(560, Math.round(startWidth - delta)))
          root.style.setProperty('--inspector-w', `${next}px`)
        }
      }
      const onUp = () => {
        window.removeEventListener('pointermove', onMove)
        window.removeEventListener('pointerup', onUp)
        window.removeEventListener('pointercancel', onUp)
        document.body.classList.remove('is-resizing-pane')
        handle.classList.remove('is-dragging')
        if (kind === 'sidebar') {
          localStorage.setItem('agent-desktop.sidebarWidth', String(Math.round(els.sidebar.getBoundingClientRect().width)))
          requestAnimationFrame(updateSessionHighlight)
        } else {
          localStorage.setItem('agent-desktop.inspectorWidth', String(Math.round(els.inspectorWrap.getBoundingClientRect().width)))
        }
      }
      window.addEventListener('pointermove', onMove)
      window.addEventListener('pointerup', onUp)
      window.addEventListener('pointercancel', onUp)
    })
  }
  bind($('#sidebarResizer'), 'sidebar')
  bind($('#inspectorResizer'), 'inspector')
}

function setupActivityTicker() {
  setInterval(() => {
    $$('.activity-card.is-running .activity-duration[data-start]').forEach((el) => {
      const start = Number(el.dataset.start)
      if (!Number.isFinite(start)) return
      const next = formatElapsed(Date.now() - start)
      if (next && el.textContent !== next) el.textContent = next
    })
    if (state.activeSession && (isBusy() || state.runOutcome)) renderRunStatus()
  }, 1000)
}

async function init() {
  setupNativeShell()
  setupPaneResizers()
  setupActivityTicker()
  setTheme(initialTheme, false)
  bindEvents()
  syncSidebarRailClass()
  syncInspectorButton()
  updateDrawerBackdrop()
  renderAttachments()
  growPromptInput()
  renderSessionList()
  renderHeader()
  renderAllMessages({ forceBottom: true })
  requestAnimationFrame(() => {
    inspectorThumb(state.inspectorTab, 1)
    updateSessionHighlight()
  })
  await bootstrap({ initial: true })

  sessionPollTimer = window.setInterval(() => {
    if (!document.hidden && state.appReady) void refreshSessions({ silent: true })
  }, 30_000)
  backendPollTimer = window.setInterval(() => {
    if (!document.hidden && state.backendReady) void loadBackendStatus()
  }, 180_000)
}

window.__agentDesktop = {
  version: '1.0.4',
  adapterFor: 'local engine (claude + codex)',
  state,
  selectSession,
  refresh: () => refreshCurrentView(false),
  openPalette,
  openNewSessionModal,
}

void init()
