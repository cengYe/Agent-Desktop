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
  resolveStatus,
  sessionInitial,
  sessionMatches,
  statusDescription,
  summarizeTool,
  updateToolResult,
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
  adapterFor: 'anyplane 0.3.x',
  backendReady: false,
  sessions: [],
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
  historyAcc: createHistoryAccumulator(),
  historyMeta: { hasMore: false, nextBefore: null, fileBytes: null, count: 0, loadedCount: 0 },
  historyEpoch: 0,
  historyReady: false,
  loadingHistory: false,
  pendingEvents: [],
  seen: new Set(),
  draft: null,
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
  sessionsRefreshTimer: 0,
  inspectorHydrateTimer: 0,
  toast: { toasts: [], open: false, paused: false },
  appReady: false,
}

let toastSequence = 0

function announce(message) {
  els.appLive.textContent = ''
  setTimeout(() => {
    els.appLive.textContent = message
  }, 20)
}

async function api(path, options = {}) {
  const init = { ...options, headers: new Headers(options.headers || {}) }
  if (init.body != null && !(init.body instanceof FormData) && typeof init.body !== 'string') {
    init.headers.set('content-type', 'application/json')
    init.body = JSON.stringify(init.body)
  }
  let response
  try {
    response = await fetch(path, init)
  } catch (error) {
    setBackendAvailability(false, '无法连接桌面服务')
    throw new Error(error?.message || '网络连接失败')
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
    if (response.status === 503) setBackendAvailability(false, 'Anyplane 服务未启动')
    throw new Error(String(message))
  }
  return payload
}

function getSessionTitle(session) {
  if (!session) return '选择或新建一个会话'
  if (session.title && String(session.title).trim()) return String(session.title).trim()
  const prompt = String(session.lastPrompt || '').trim().split(/\r?\n/)[0]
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
  return state.live.permissionMode || state.permMode || storedValueFor(state.modeSelections, key) || ''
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
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', state.theme === 'dark' ? '#0c0d0f' : '#f7f5ef')
  if (persist) localStorage.setItem('agent-desktop.theme', state.theme)
}

function toggleTheme() {
  setTheme(state.theme === 'dark' ? 'light' : 'dark')
  showToast(state.theme === 'dark' ? '已切换到深色主题' : '已切换到浅色主题')
}

function setBackendAvailability(ready, message = '') {
  state.backendReady = ready
  if (ready) {
    els.connectionBanner.hidden = true
    els.connectionBanner.classList.remove('is-offline')
    els.backendDot.className = 'service-dot is-ok'
  } else {
    els.connectionBanner.hidden = false
    els.connectionBanner.classList.add('is-offline')
    els.connectionBannerText.textContent = message || '无法连接 Anyplane，正在等待服务恢复…'
    els.backendDot.className = 'service-dot is-error'
    els.backendLabel.textContent = 'Anyplane 未连接'
    els.backendSub.textContent = message || '检查服务是否运行在 7480'
  }
}

function updateBackendFooter() {
  if (!state.backendReady) return
  els.backendDot.className = 'service-dot is-ok'
  els.backendLabel.textContent = 'Anyplane'
  const claudeState = state.backends?.claude?.state
  const stateText = claudeState === 'token' || claudeState === 'logged-in' || claudeState === 'ready'
    ? 'CCode 已就绪'
    : claudeState === 'custom-provider'
      ? '自定义模型已就绪'
      : claudeState === 'unauthenticated'
        ? 'CCode 待登录'
        : '本地代理已连接'
  els.backendSub.textContent = `${stateText} · 与手机端同步`
}

function scrollToBottom(smooth = false) {
  state.followBottom = true
  state.awayContent = false
  els.scrollBottomBtn.hidden = true
  const top = els.messagesScroll.scrollHeight
  if (smooth && !reducedMotion.matches) els.messagesScroll.scrollTo({ top, behavior: 'smooth' })
  else els.messagesScroll.scrollTop = top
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
    requestAnimationFrame(() => scrollToBottom(false))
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
    .sort((a, b) => (Number(b.mtime) || 0) - (Number(a.mtime) || 0))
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

function renderSessionList() {
  const visible = filterSessions(state.sessions, state.filter, state.query)
    .sort((a, b) => (Number(b.mtime) || 0) - (Number(a.mtime) || 0))
  const groups = groupSessions(visible)

  let html = '<li class="u417-pl" aria-hidden="true"></li>'
  for (const group of groups) {
    html += `<li class="u417-group" role="presentation">${escapeHtml(group.label)}</li>`
    for (const session of group.items) {
      const active = session.key === state.activeKey
      const liveForRow = active ? state.live : {}
      const status = resolveStatus(session, liveForRow)
      const title = getSessionTitle(session)
      const statusClass = status.key === 'busy' ? ' is-busy' : status.key === 'idle' ? ' is-live' : ''
      const runningHint = status.key === 'busy' ? ' · 工作中' : status.key === 'waiting' ? ' · 待审批' : ''
      html += `<li class="u417-session-li" data-session-item="${escapeHtml(session.key)}">
        <div class="u417-session-row"${active ? ' aria-current="page"' : ''}>
          <button type="button" class="u417-session-main" data-session-select="${escapeHtml(session.key)}" aria-current="${active ? 'page' : 'false'}" title="${escapeHtml(title)}">
            <span class="u417-av" aria-hidden="true">${sessionInitial(session)}<i class="u417-av-dot${statusClass}"></i></span>
            <span class="u417-srow u417-lb">
              <span class="u417-stitle">${escapeHtml(title)}</span>
              <span class="u417-smeta"><span>${escapeHtml(projectName(session.cwd))}</span><i></i><span>${escapeHtml(formatRelativeTime(session.mtime))}${runningHint}</span></span>
            </span>
          </button>
          <button type="button" class="u417-more u417-lb" data-session-more="${escapeHtml(session.key)}" aria-label="会话操作" title="会话操作">
            <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="4" cy="10" r="1.2"/><circle cx="10" cy="10" r="1.2"/><circle cx="16" cy="10" r="1.2"/></svg>
          </button>
        </div>
      </li>`
    }
  }
  els.sessionList.innerHTML = html
  els.sessionListLoading.hidden = state.appReady
  els.sessionListEmpty.hidden = !(state.appReady && visible.length === 0)
  $$('.u417-filter button', els.sidebarRoot).forEach((button) => {
    const selected = button.dataset.sessionFilter === state.filter
    button.classList.toggle('is-active', selected)
    button.setAttribute('aria-selected', String(selected))
  })
  requestAnimationFrame(updateSessionHighlight)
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
  els.sessionStatusPill.dataset.state = status.key
  $('span', els.sessionStatusPill).textContent = status.label
}

function updateEmptyState() {
  const session = state.activeSession
  const hasContent = state.historyAcc.messages.length > 0 || state.draft || state.approvals.length > 0
  const show = !session || !hasContent
  els.sessionEmpty.hidden = !show
  if (!show) return

  if (!session) {
    els.emptyTitle.textContent = '从一个清晰的指令开始'
    els.emptyDescription.textContent = '选择左侧历史会话继续工作，或新建 CCode / Codex 会话。实时输出、工具调用与审批会显示在这里。'
    els.emptyNewSession.textContent = '新建会话'
    els.quickPrompts.hidden = false
    return
  }

  if (state.loadingHistory) {
    els.emptyTitle.textContent = '正在载入历史会话…'
    els.emptyDescription.textContent = `正在从 Anyplane 读取 ${projectName(session.cwd)} 的会话记录。`
    els.emptyNewSession.textContent = '新建其他会话'
    els.quickPrompts.hidden = true
    return
  }

  if (session.dirExists === false) {
    els.emptyTitle.textContent = '工作目录已不存在'
    els.emptyDescription.textContent = `无法在 ${session.cwd || '原目录'} 启动 ${session.backend === 'codex' ? 'Codex' : 'CCode'}。请新建一个指向有效目录的会话，或回到 Anyplane 归档此会话。`
    els.emptyNewSession.textContent = '新建会话'
    els.quickPrompts.hidden = true
    return
  }

  els.emptyTitle.textContent = session.sessionId === 'new' ? '新会话已就绪' : '从下一条指令继续'
  const agentName = session.backend === 'codex' ? 'Codex' : 'CCode'
  els.emptyDescription.textContent = session.sessionId === 'new'
    ? `当前目录：${session.cwd}。输入第一条指令后，${agentName} 会启动并把会话同步到 Anyplane。`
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

function renderAttachments() {
  const attachments = state.attachments
  els.attachmentTray.hidden = attachments.length === 0
  els.attachmentTray.innerHTML = attachments.map((item, index) => `
    <div class="attachment-chip">
      <img src="${item.dataUrl}" alt="${escapeHtml(item.name)}" />
      <button type="button" data-remove-attachment="${index}" aria-label="移除 ${escapeHtml(item.name)}">
        <svg viewBox="0 0 12 12" aria-hidden="true"><path d="m3 3 6 6M9 3 3 9"/></svg>
      </button>
    </div>`).join('')
}

function updateComposerState() {
  const session = state.activeSession
  const agentName = session?.backend === 'codex' ? 'Codex' : 'CCode'
  const disabled = !session || session.dirExists === false
  const busy = Boolean(session) && isBusy()
  const hasInput = Boolean(els.promptInput.value.trim() || state.attachments.length > 0)
  els.promptInput.disabled = disabled
  els.attachBtn.disabled = disabled
  els.composer.classList.toggle('is-gen', busy)
  els.modelPill.disabled = disabled
  els.modePill.disabled = disabled
  els.effortPill.disabled = disabled

  let sendDisabled
  let sendLabel
  if (busy) {
    sendDisabled = false
    sendLabel = '停止生成'
  } else {
    sendDisabled = disabled || !hasInput || !state.wsConnected
    sendLabel = '发送'
  }
  els.sendBtn.setAttribute('aria-disabled', String(sendDisabled))
  els.sendBtn.setAttribute('aria-label', sendLabel)
  els.sendBtn.title = sendLabel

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
    els.sendModeHint.textContent = '本机执行 · 与手机端实时同步'
  } else if (session.dirExists === false) {
    els.promptInput.placeholder = '工作目录不存在，无法发送消息'
    els.sendModeHint.textContent = '请新建有效目录会话'
  } else if (busy) {
    els.promptInput.placeholder = '生成中，可继续输入并回车排队；留空按 Enter 或点击方块停止…'
    els.sendModeHint.textContent = '实时操作 · 手机端同步显示'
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
    const detail = info?.id || info?.name || 'CCode 模型档位'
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
    auto: '按 Anyplane 自动策略执行',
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
        ? (state.live.spawned ? 'CCode 进程在线，可立即继续' : '已加载历史，将在发送时启动 CLI')
        : '发送首条消息时按需启动 CCode'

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
        : '<div class="inspector-note">完成一轮对话后，这里会显示 CCode 当前上下文窗口占用。</div>'}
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
    ${state.approvals.length ? `<div class="inspector-note">桌面端与手机端共享审批状态；任意一端处理后，另一端会同步撤下审批卡片。</div>` : ''}`

  const orderedTools = [...tools].reverse()
  if (!orderedTools.length) {
    els.inspectorTools.innerHTML = `<div class="inspector-empty"><svg viewBox="0 0 24 24"><path d="m5 8 5 4-5 4M12.5 16.5H19"/></svg><b>还没有工具调用</b><small>CCode 执行命令、读写文件或搜索代码后，会在这里形成可跳转的工具轨迹。</small></div>`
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
    ['来源', session.backend === 'codex' ? 'Codex' : 'CCode', ''],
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
    ${slashCommands.length ? `<div class="inspector-card"><div class="inspector-card-head"><b>可用斜杠命令</b><small>${slashCommands.length} COMMANDS</small></div><div class="slash-list">${slashCommands.slice(0, 10).map((command) => `<div class="slash-item"><code>/${escapeHtml(command.name || command)}</code><span>${escapeHtml(command.description || 'CCode 命令')}</span></div>`).join('')}</div></div>` : ''}
    <div class="inspector-card"><div class="inspector-note">桌面端只代理并展示 Anyplane 的公开接口。Anyplane 升级后，原手机端与 CLI 配置保持不变。</div></div>`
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

function renderUserMessage(message) {
  const images = (message.blocks || []).filter((block) => block.kind === 'image' && block.src)
  const textBlocks = (message.blocks || []).filter((block) => block.kind === 'text')
  const cleaned = textBlocks.map((block) => cleanLiveUserText(block.text))
  const plain = cleaned.map((item) => item.plain).filter(Boolean).join('\n\n').trim()
  const tags = cleaned.flatMap((item) => item.tags)
  const interrupted = cleaned.some((item) => item.interrupted)
  if (!plain && !images.length && !tags.length && !interrupted) return ''

  const copyText = userTextOf(message)
  const imageHtml = images.length
    ? `<div class="msg-images">${images.map((image) => `<img src="${escapeHtml(image.src)}" alt="用户上传的图片" loading="lazy" />`).join('')}</div>`
    : ''
  const tagHtml = tags.map((tag) => {
    if (tag.kind === 'command') return `<p><code class="inline-code">${escapeHtml(tag.text)}</code></p>`
    return `<pre class="user-command-output">${escapeHtml(tag.text)}</pre>`
  }).join('')
  const bodyHtml = `${imageHtml}${plain ? renderMarkdown(plain) : ''}${tagHtml}${interrupted ? '<div class="system-row"><span class="system-chip"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5 5 15"/></svg>已中断</span></div>' : ''}`
  return `<div class="msg-row user-row" data-message-id="${escapeHtml(message.id)}">
    <div class="msg-user-card">
      <div class="msg-user-top"><span class="msg-role">YOU</span><span class="msg-time">${escapeHtml(formatClock(message.timestamp))}</span>${copyText ? `<button type="button" class="msg-copy-btn" data-copy-message="${escapeHtml(message.id)}" aria-label="复制消息"><svg viewBox="0 0 20 20" aria-hidden="true"><rect x="7" y="7" width="9" height="9" rx="2"/><path d="M13 7V5.5A1.5 1.5 0 0 0 11.5 4h-6A1.5 1.5 0 0 0 4 5.5v6A1.5 1.5 0 0 0 5.5 13H7"/></svg>复制</button>` : ''}</div>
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
  const open = detailIsOpen(key, pending || isError)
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
      <span class="tool-head-main"><span class="tool-name">${escapeHtml(block.name || '?')}</span><span class="tool-summary">${escapeHtml(summarizeTool(block.name || '?', block.input))}</span></span>
      <span class="tool-chip">${pending ? 'RUN' : isError ? 'ERR' : 'DONE'}</span>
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
  const assistantName = isCodex ? 'Codex' : 'CCode'
  const htmlBlocks = []
  const blocks = message.blocks || []
  blocks.forEach((block, index) => {
    if (block.kind === 'thinking') {
      const key = `${message.id}:thinking:${index}`
      const open = detailIsOpen(key, false)
      htmlBlocks.push(`<details class="thinking-card" data-block-key="${escapeHtml(key)}"${open ? ' open' : ''}>
        <summary><span class="thinking-ic" aria-hidden="true">✦</span><span class="thinking-title">思考过程</span><span class="thinking-count">${block.text.length.toLocaleString('zh-CN')} 字符</span></summary>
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
  return `<div class="msg-row assistant-row" data-message-id="${escapeHtml(message.id)}">
    <span class="assistant-avatar${isCodex ? ' is-codex' : ''}" aria-hidden="true">${isCodex ? '<span class="assistant-codex-mark">&gt;_</span>' : '<svg viewBox="0 0 24 24"><path d="M6 7.2A8.8 8.8 0 0 1 21 14c0 4.7-3.7 7.8-8 7.8-3.4 0-6.2-1.9-7.5-4.8"/><path d="M3.7 13.8 6.2 16.5l3.7-2.8M5.8 16.3A8.8 8.8 0 0 1 5.6 13"/></svg>'}</span>
    <div class="assistant-body">
      <div class="assistant-head"><b>${assistantName}</b><small>${draft ? '正在实时生成' : escapeHtml(formatClock(message.timestamp))}</small></div>
      <div class="assistant-blocks">${htmlBlocks.join('')}</div>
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

function renderAllMessages(options = {}) {
  const { preserveScroll = false, forceBottom = false } = options
  captureOpenDetails()
  const previousHeight = els.messagesScroll.scrollHeight
  const previousTop = els.messagesScroll.scrollTop
  const messages = state.historyAcc.messages
  const parts = []
  let lastDay = ''

  for (let index = 0; index < messages.length; index += 1) {
    const message = messages[index]
    if (message.timestamp) {
      const key = localDayKey(message.timestamp)
      if (key !== 'unknown' && key !== lastDay && (message.role === 'user' || message.role === 'assistant')) {
        parts.push(`<div class="day-divider"><span>${escapeHtml(dayLabel(message.timestamp))}</span></div>`)
        lastDay = key
      }
    }
    if (message.role === 'system') parts.push(renderSystemMessage(message))
    else if (message.role === 'user') parts.push(renderUserMessage(message))
    else parts.push(renderAssistantMessage(message))
  }

  els.messageList.innerHTML = parts.join('')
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
            <span class="u455-tt"><b>允许 CCode 使用 ${escapeHtml(toolName)}？</b><small>CCode 请求在本机执行此操作</small></span>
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
  if (!options.skipScroll && draftMessage) afterNewContent(false)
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

function scrollToTool(toolId) {
  const key = `tool:${toolId}`
  state.expandedBlocks.add(key)
  const cards = $$('[data-tool-id]', els.messagesScroll)
  const card = cards.find((item) => item.dataset.toolId === toolId)
  if (!card) {
    showToast('该工具调用不在当前已加载的消息窗口内', { type: 'error' })
    return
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
  return Boolean(commitDraft())
}

function handleStreamEvent(cliMessage) {
  const event = cliMessage.event
  if (!event?.type) return
  if (event.type === 'message_start') {
    state.draft = { msgId: event.message?.id || null, uuid: null, blocks: [] }
    scheduleDraftRender()
    return
  }
  if (event.type === 'content_block_start') {
    const raw = event.content_block || {}
    const kind = raw.type === 'thinking' ? 'thinking' : raw.type === 'tool_use' ? 'tool' : 'text'
    const index = event.index ?? ensureDraft().blocks.length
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
  if (event.type === 'message_stop') {
    commitDraft()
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
    if (uuid && msgId) {
      const existing = state.historyAcc.messages.find((message) => message.id === msgId || message.id === `msg:${msgId}`)
      if (existing && existing.id !== uuid) existing.id = uuid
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
  })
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
    renderAllMessages()
  })
}

function handleUserMessage(cliMessage) {
  if (cliMessage.isMeta) return
  const contentRaw = cliMessage.message?.content
  const content = Array.isArray(contentRaw) ? contentRaw : typeof contentRaw === 'string' ? [{ type: 'text', text: contentRaw }] : []
  let pairedAny = false

  for (const item of content) {
    if (item?.type !== 'tool_result') continue
    const id = item.tool_use_id
    const text = toolResultTextOf(item.content)
    const append = cliMessage.partial === true && cliMessage.append === true
    const updated = updateToolResult(state.historyAcc.messages, id, text, item.is_error === true, append)
    if (updated.paired) {
      state.historyAcc.messages = updated.messages
      pairedAny = true
    } else if (id && cliMessage.partial !== true) {
      state.historyAcc.pendingResults.set(id, { text, isError: item.is_error === true })
    }
  }
  if (cliMessage.partial === true) {
    if (pairedAny) scheduleMessageRerender()
    return
  }

  const textBlocks = []
  for (const item of content) {
    if (item?.type !== 'text' || !item.text?.trim()) continue
    if (item.text.startsWith('Stop hook feedback:')) {
      pushSystemMessage(`目标评估：${item.text.replace(/^Stop hook feedback:\s*/, '').slice(0, 300)}`, 'info')
      continue
    }
    textBlocks.push({ kind: 'text', text: item.text })
  }
  if (!textBlocks.length) {
    if (pairedAny) renderAllMessages()
    return
  }

  const keys = [cliMessage.uuid, cliMessage.message?.id ? `msg:${cliMessage.message.id}` : null].filter(Boolean)
  if (keys.some((key) => state.seen.has(key))) return
  const incomingText = textBlocks.map((block) => block.text).join('\n').trim()
  for (let index = state.historyAcc.messages.length - 1; index >= 0; index -= 1) {
    const existing = state.historyAcc.messages[index]
    if (existing.role !== 'user' || !existing.localEcho) continue
    if (userTextOf(existing).trim() === incomingText) {
      addSeenKeys(keys)
      if (cliMessage.uuid) existing.id = cliMessage.uuid
      delete existing.localEcho
      if (pairedAny) renderAllMessages()
      return
    }
    break
  }
  addSeenKeys(keys)
  state.historyAcc.messages.push({
    id: cliMessage.uuid || makeId('user'),
    role: 'user',
    blocks: textBlocks,
    timestamp: cliMessage.timestamp || new Date().toISOString(),
  })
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
    state.cliStatus = typeof cliMessage.status === 'string' ? cliMessage.status : undefined
    updateComposerState()
    return
  }
  if (subtype === 'thinking_tokens') return
  if (subtype === 'task_started') {
    if (!replay) {
      pushSystemMessage(`后台任务启动：${String(cliMessage.description || '任务')}`, 'info')
      renderAllMessages()
    }
    return
  }
  if (subtype === 'task_progress' || subtype === 'task_updated') return
  if (subtype === 'task_notification') {
    if (!replay) {
      const status = cliMessage.status === 'stopped' ? '已停止' : cliMessage.status === 'failed' ? '失败' : '完成'
      const summary = typeof cliMessage.summary === 'string' ? cliMessage.summary.slice(0, 180) : ''
      pushSystemMessage(`后台任务${status}${summary ? `：${summary}` : ''}`, cliMessage.status === 'failed' ? 'error' : 'info')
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

function handleResultMessage(cliMessage, replay = false) {
  commitDraft()
  state.localBusy = false
  state.phase = undefined
  if (!replay) {
    if (cliMessage.is_error === true) {
      pushSystemMessage(String(cliMessage.result || cliMessage.subtype || '本轮执行出错'), 'error')
      renderAllMessages()
    } else {
      const duration = typeof cliMessage.duration_ms === 'number' ? `${Math.max(1, Math.round(cliMessage.duration_ms / 1000))}s` : ''
      const tokens = cliMessage.usage?.output_tokens != null ? `${formatTokens(cliMessage.usage.output_tokens)} tok` : ''
      const meta = [duration, tokens].filter(Boolean).join(' · ')
      if (meta) {
        pushSystemMessage(`本轮完成 · ${meta}`, 'info')
        renderAllMessages()
      }
    }
  } else {
    updateComposerState()
    renderInspector()
  }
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
  const beforeCount = state.historyAcc.messages.length
  const added = ingestHistoryPage(state.historyAcc, [rawMessage], { prepend: false })
  const newMessages = added > 0 ? state.historyAcc.messages.slice(beforeCount) : []
  registerSeenMessages(newMessages)
  if (rawMessage.uuid) state.seen.add(rawMessage.uuid)
  renderAllMessages()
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
  state.live = { ...previous, ...(event.state || {}) }
  reconcileApprovalsFromStatus()
  if (typeof event.state?.model === 'string') state.initInfo.model = event.state.model
  if (typeof event.state?.permissionMode === 'string') state.permMode = event.state.permissionMode
  if (typeof event.state?.effort === 'string') state.effort = event.state.effort
  if (event.state?.exited) state.localBusy = false
  if (event.state?.sessionState === 'idle' && !event.state?.busy && !event.state?.waiting) {
    state.localBusy = false
    if (state.draft) commitDraft()
  }
  if (event.state?.goal) state.live.goal = event.state.goal
  renderHeader()
  updateComposerState()
  renderInspector()
  renderSessionList()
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
  state.activeKey = targetKey
  state.activeSession = movedSession
  state.selectedModel = storedValueFor(state.modelSelections, targetKey) || state.selectedModel
  history.replaceState(null, '', `#session=${encodeURIComponent(targetKey)}`)
  if (event.reason === 'clear') {
    state.historyAcc = createHistoryAccumulator()
    state.seen = new Set()
    state.historyMeta = { hasMore: false, nextBefore: null, fileBytes: null, count: 0, loadedCount: 0 }
    state.draft = null
    pushSystemMessage('会话已清空，新的上下文已从当前目录开始。', 'info')
  }
  renderSessionList()
  renderHeader()
  renderAllMessages({ forceBottom: true })
  announce('会话已同步为最新会话键')
  scheduleSessionsRefresh(250)
}

function handleWsEvent(event, epoch) {
  if (epoch !== state.socketEpoch) return
  if (typeof event.seq === 'number' && event.seq > state.lastSeq) state.lastSeq = event.seq
  if ((event.kind === 'cli' || event.kind === 'tail') && state.loadingHistory) {
    state.pendingEvents.push(event)
    return
  }

  switch (event.kind) {
    case 'status':
      handleStatusEvent(event)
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
        announce(`CCode 请求审批 ${event.toolName || '工具调用'}`)
      }
      break
    }
    case 'approval_resolved':
      state.approvals = state.approvals.filter((approval) => approval.requestId !== event.requestId)
      renderApprovals()
      renderInspector()
      break
    case 'approval_auto': {
      const detail = typeof event.detail === 'string' && event.detail ? ` ${event.detail}` : ''
      pushSystemMessage(`规则自动${event.action === 'allow' ? '放行' : '拒绝'}：${event.toolName || '工具'}${detail}（${event.rule || 'Anyplane 规则'}）`, 'info')
      renderAllMessages()
      break
    }
    case 'error':
      state.localBusy = false
      pushSystemMessage(String(event.message || 'Anyplane 返回错误'), 'error')
      renderAllMessages()
      showToast(String(event.message || '操作失败'), { type: 'error' })
      break
    case 'cli':
      handleCliMessage(event.msg, event.replay === true)
      break
    case 'tail':
      registerHistoryTail(event.msg)
      break
    case 'tail_reset':
      reloadHistory({ toastMessage: '历史文件已重置，正在重新载入…' })
      break
    case 'replay_gap':
      reloadHistory({ toastMessage: '断线较久，正在补全会话记录…' })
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
      renderAllMessages()
      break
    }
    case 'query_result':
      state.lastQueryResult = event
      break
    default:
      break
  }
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
    socket.send(JSON.stringify({ kind: 'attach', ...(state.lastSeq > 0 ? { fromSeq: state.lastSeq } : {}) }))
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
  const epoch = state.historyEpoch
  if (!session) return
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
    const data = await api(url)
    if (epoch !== state.historyEpoch || state.activeSession !== session) return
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
      renderAllMessages({ forceBottom: true })
      if (state.ws?.readyState === WebSocket.OPEN && data?.fileBytes != null && session.managed?.capabilities?.tailer !== false) {
        state.ws.send(JSON.stringify({ kind: 'tail_subscribe', from: data.fileBytes }))
      }
      flushPendingEvents()
      return
    }

    const previousLength = state.historyAcc.messages.length
    ingestHistoryPage(state.historyAcc, rawMessages, { prepend: true })
    const prepended = state.historyAcc.messages.slice(0, Math.max(0, state.historyAcc.messages.length - previousLength))
    registerSeenMessages(prepended)
    state.historyMeta = {
      ...state.historyMeta,
      hasMore: data?.hasMore === true,
      nextBefore: data?.nextBefore ?? null,
      count: (state.historyMeta.count || 0) + rawMessages.length,
      loadedCount: state.historyAcc.messages.length,
    }
    renderAllMessages({ preserveScroll: true })
  } catch (error) {
    if (epoch !== state.historyEpoch) return
    state.loadingHistory = false
    pushSystemMessage(`加载历史失败：${error.message || error}`, 'error')
    renderAllMessages({ forceBottom: true })
  } finally {
    if (epoch === state.historyEpoch) {
      els.loadOlderBtn.disabled = false
      $('span', els.loadOlderBtn).textContent = '加载更早的消息'
    }
  }
}

async function loadOlderHistory() {
  if (state.loadingHistory || !state.historyMeta.hasMore || state.historyMeta.nextBefore == null) return
  state.loadingHistory = true
  els.loadOlderBtn.disabled = true
  $('span', els.loadOlderBtn).textContent = '正在载入更早消息…'
  await loadHistory({ before: state.historyMeta.nextBefore })
  if (state.historyAcc.messages.length >= 0) state.loadingHistory = false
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
  resetDraft()
  if (options.toastMessage) showToast(options.toastMessage, { duration: 2600 })
  renderAllMessages({ forceBottom: true })
  await loadHistory()
}

function resetSessionRuntime(session) {
  if (state.messageFrame) cancelAnimationFrame(state.messageFrame)
  if (state.inspectorFrame) cancelAnimationFrame(state.inspectorFrame)
  state.messageFrame = 0
  state.inspectorFrame = 0
  state.socketEpoch += 1
  closeSocket()
  state.wsConnected = false
  state.live = { spawned: false, busy: false, waiting: false, pendingApprovalIds: [] }
  state.approvals = []
  state.initInfo = {}
  state.permMode = storedValueFor(state.modeSelections, session.key)
  state.effort = storedValueFor(state.effortSelections, session.key)
  state.selectedModel = storedValueFor(state.modelSelections, session.key)
  state.localBusy = false
  state.phase = undefined
  state.lastSeq = 0
  state.reconnectAttempt = 0
  state.historyEpoch += 1
  state.historyAcc = createHistoryAccumulator()
  state.seen = new Set()
  state.pendingEvents = []
  state.expandedBlocks.clear()
  state.historyMeta = { hasMore: false, nextBefore: null, fileBytes: null, count: 0, loadedCount: 0 }
  state.historyReady = false
  state.loadingHistory = Boolean(session.sessionId && session.sessionId !== 'new')
  resetDraft()
  state.attachments = []
  renderAttachments()
  closeComposerMenu()
  closeSessionSearch()
  els.sessionSearch.value = ''
  els.promptInput.value = ''
  growPromptInput()
  state.followBottom = true
  state.awayContent = false
  els.scrollBottomBtn.hidden = true
}

function selectSession(key, options = {}) {
  const session = getSessionByKey(key) || options.session
  if (!session) return
  if (!state.sessions.some((item) => item.key === session.key)) state.sessions.unshift(session)
  state.activeKey = session.key
  state.activeSession = session
  resetSessionRuntime(session)
  if (state.filter !== 'all' && session.backend !== state.filter) {
    state.filter = 'all'
    localStorage.setItem('agent-desktop.filter.v2', 'all')
  }
  history.replaceState(null, '', `#session=${encodeURIComponent(session.key)}`)
  if (options.closeMobile !== false) closeMobileSidebar()
  renderSessionList()
  renderHeader()
  renderAllMessages({ forceBottom: true })
  const epoch = state.socketEpoch
  connectSocket(epoch)
  void loadHistory()
}

async function refreshSessions(options = {}) {
  const { silent = true, initial = false } = options
  try {
    const sessions = await api('/api/sessions')
    if (!Array.isArray(sessions)) throw new Error('会话列表格式不正确')
    state.backendReady = true
    setBackendAvailability(true)
    const virtual = state.activeSession?.sessionId === 'new' && !sessions.some((session) => session.key === state.activeSession.key)
      ? state.activeSession
      : null
    state.sessions = virtual ? [virtual, ...sessions] : sessions
    state.appReady = true

    if (initial) {
      const hashKey = new URLSearchParams(location.hash.slice(1)).get('session')
      const preferred = getSessionByKey(hashKey)
        || [...state.sessions]
          .filter((session) => sessionMatches(session, 'all', ''))
          .sort((a, b) => {
            const score = (item) => (item.status === 'busy' ? 4 : item.live || item.managed?.spawned ? 3 : 1)
            return score(b) - score(a) || (Number(b.mtime) || 0) - (Number(a.mtime) || 0)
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
      const next = filterSessions(state.sessions, state.filter, '').sort((a, b) => (Number(b.mtime) || 0) - (Number(a.mtime) || 0))[0] || state.sessions[0]
      if (next) selectSession(next.key)
    }
    renderSessionList()
    if (!silent) announce('会话列表已刷新')
  } catch (error) {
    setBackendAvailability(false, error.message || '会话列表读取失败')
    if (!silent) showToast(error.message || '刷新会话失败', { type: 'error' })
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
    ...attachments.map((item) => ({ kind: 'image', src: item.dataUrl })),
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
  state.localBusy = true
  state.phase = 'thinking'
  renderAllMessages({ forceBottom: true })

  const payload = {
    kind: 'user',
    text,
    ...(wasBusy ? { sendMode: 'queue' } : {}),
    ...(attachments.length
      ? { attachments: attachments.map((item) => ({ name: item.name, mediaType: item.mediaType, dataBase64: item.dataBase64 })) }
      : {}),
  }
  try {
    state.ws.send(JSON.stringify(payload))
  } catch (error) {
    state.localBusy = false
    pushSystemMessage(`发送失败：${error?.message || error}`, 'error')
    renderAllMessages()
    showToast('发送失败', { type: 'error' })
    return false
  }
  const agentName = session.backend === 'codex' ? 'Codex' : 'CCode'
  els.composerLive.textContent = wasBusy ? '消息已加入发送队列' : `已发送给 ${agentName}`
  announce(wasBusy ? '消息已加入发送队列' : '消息已发送')
  return true
}

function interruptCurrent() {
  if (!state.activeSession || !state.wsConnected || !state.ws) {
    showToast('当前没有可停止的生成任务', { type: 'error' })
    return
  }
  if (!isBusy()) return
  state.ws.send(JSON.stringify({ kind: 'control', subtype: 'interrupt' }))
  els.composerLive.textContent = '已请求停止当前生成'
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

async function addImageFiles(fileList) {
  const allowed = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp'])
  const files = Array.from(fileList || [])
  if (!files.length) return
  let rejected = ''
  for (const file of files) {
    if (state.attachments.length >= 4) {
      rejected = '最多添加 4 张图片'
      break
    }
    if (!allowed.has(file.type)) {
      rejected = `不支持 ${file.name} 的格式`
      continue
    }
    if (file.size > 5 * 1024 * 1024) {
      rejected = `${file.name} 超过 5MB 限制`
      continue
    }
    try {
      const dataUrl = await readFileAsDataUrl(file)
      const comma = dataUrl.indexOf(',')
      state.attachments.push({
        name: file.name || 'image',
        mediaType: file.type,
        dataBase64: dataUrl.slice(comma + 1),
        dataUrl,
        size: file.size,
      })
    } catch (error) {
      rejected = error.message || '读取图片失败'
    }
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
  const next = filterSessions(state.sessions, state.filter, '')
    .sort((a, b) => (Number(b.mtime) || 0) - (Number(a.mtime) || 0))[0]
    || state.sessions[0]
  if (next) {
    selectSession(next.key)
    return
  }
  state.socketEpoch += 1
  closeSocket()
  state.activeKey = null
  state.activeSession = null
  state.historyAcc = createHistoryAccumulator()
  state.approvals = []
  state.historyMeta = { hasMore: false, nextBefore: null, fileBytes: null, count: 0, loadedCount: 0 }
  history.replaceState(null, '', location.pathname + location.search)
  renderSessionList()
  renderHeader()
  renderAllMessages({ forceBottom: true })
}

async function archiveSession(key) {
  const session = getSessionByKey(key)
  if (!session) return
  if (session.sessionId === 'new') {
    state.sessions = state.sessions.filter((item) => item.key !== key)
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
  $$('button[data-session-action], button[data-row-action]', root).forEach((button) => {
    const action = button.dataset.sessionAction || button.dataset.rowAction
    if (action !== 'rename' && action !== 'archive') return
    button.disabled = onlineClaude
    button.title = onlineClaude ? 'CCode 会话仍在线，等待 CLI 退出后才能执行此操作' : ''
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
  const height = 88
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
    showToast('该 CCode 会话仍在线，等待 CLI 退出后才能重命名或归档', { type: 'error' })
    return
  }
  if (action === 'rename') openRename(key)
  else if (action === 'copyPath') {
    if (session?.cwd) void copyText(session.cwd, '工作目录已复制')
  } else if (action === 'refresh') refreshCurrentView(true)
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
  if (title) title.textContent = backend === 'codex' ? '新建 Codex 会话' : '新建 CCode 会话'
  els.newSessionCreate.textContent = `在此目录新建 ${backend === 'codex' ? 'Codex' : 'CCode'} 会话`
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
    els.directoryBrowser.innerHTML = '<div class="directory-message"><span class="spinner" aria-hidden="true"></span><b>正在读取目录…</b><span>数据来自 Anyplane 的本机目录接口</span></div>'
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
    if (!response?.key) throw new Error('Anyplane 未返回会话键')
    localStorage.setItem('agent-desktop.lastCwd', cwd)
    localStorage.setItem('agent-desktop.lastBackend', backend)
    state.config.models = state.config.models || ['haiku', 'sonnet', 'opus', 'fable']
    const resolvedBackend = response.backend === 'codex' ? 'codex' : backend
    const isCodex = resolvedBackend === 'codex'
    const session = {
      key: response.key,
      slug: response.slug || (isCodex ? 'codex' : ''),
      backend: resolvedBackend,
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
    closeNewSessionModal()
    selectSession(session.key, { session })
    if (state.pendingPrompt) {
      els.promptInput.value = state.pendingPrompt
      state.pendingPrompt = ''
      growPromptInput()
      updateComposerState()
    }
    setTimeout(() => els.promptInput.focus(), 150)
    showToast(`新会话已就绪，输入第一条指令后启动 ${isCodex ? 'Codex' : 'CCode'}`)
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
    { type: 'action', action: 'new', group: '命令', label: '新建 AI 会话', sub: '选择 CCode 或 Codex 及工作目录', icon: 'plus', color: 'linear-gradient(140deg,#df8a6b,#bd6046)', shortcut: 'Ctrl N', keywords: 'new session create 新建 会话 ccode codex' },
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
    .sort((a, b) => (Number(b.mtime) || 0) - (Number(a.mtime) || 0))
    .slice(0, q ? 7 : 6)
    .map((session) => ({
      type: 'session',
      key: session.key,
      group: '历史会话',
      label: getSessionTitle(session),
      sub: `${session.key === state.activeKey ? '当前 · ' : ''}${projectName(session.cwd)} · ${formatRelativeTime(session.mtime)}`,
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
      if (message) void copyText(userTextOf(message), '消息已复制')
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
    growPromptInput()
    updateComposerState()
  })
  els.promptInput.addEventListener('keydown', (event) => {
    if (event.isComposing || event.keyCode === 229) return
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
    if (isBusy()) interruptCurrent()
    else sendCurrentMessage()
  })
  els.attachBtn.addEventListener('click', () => els.imageInput.click())
  els.imageInput.addEventListener('change', () => void addImageFiles(els.imageInput.files))
  els.promptInput.addEventListener('paste', (event) => {
    const data = event.clipboardData
    if (!data) return
    const files = []
    for (const item of Array.from(data.items || [])) {
      if (item.kind === 'file' && String(item.type || '').startsWith('image/')) {
        const file = item.getAsFile()
        if (file) files.push(file)
      }
    }
    if (!files.length) {
      for (const file of Array.from(data.files || [])) {
        if (file && String(file.type || '').startsWith('image/')) files.push(file)
      }
    }
    if (!files.length) return
    event.preventDefault()
    void addImageFiles(files)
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
  els.directoryGoBtn.addEventListener('click', () => void browseDirectory(els.newSessionCwd.value.trim()))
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
  els.connectionBannerText.textContent = '正在连接 Anyplane…'
}

async function loadBackendStatus() {
  const [models, backends, codexModels] = await Promise.allSettled([
    api('/api/claude/model-names'),
    api('/api/backends/status'),
    api('/api/codex/models'),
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
    api('/__desk/health'),
    api('/api/config'),
    api('/api/claude/model-names'),
    api('/api/backends/status'),
    api('/api/codex/models'),
  ])
  if (healthResult.status === 'fulfilled' && healthResult.value) {
    state.deskVersion = healthResult.value.deskVersion || state.deskVersion
    state.adapterFor = healthResult.value.adapterFor || state.adapterFor
  }
  if (configResult.status !== 'fulfilled') {
    state.appReady = true
    setBackendAvailability(false, configResult.reason?.message || 'Anyplane 服务尚未就绪')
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
    showToast('已重新连接 Anyplane')
  } else {
    showToast('Anyplane 仍未就绪，请检查桌面服务或 7480 端口', { type: 'error' })
  }
}

async function init() {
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
    if (!document.hidden && state.backendReady) void refreshSessions({ silent: true })
  }, 12_000)
  backendPollTimer = window.setInterval(() => {
    if (!document.hidden && state.backendReady) void loadBackendStatus()
  }, 45_000)
}

window.__agentDesktop = {
  version: '1.0.4',
  adapterFor: 'anyplane 0.3.x',
  state,
  selectSession,
  refresh: () => refreshCurrentView(false),
  openPalette,
  openNewSessionModal,
}

void init()
