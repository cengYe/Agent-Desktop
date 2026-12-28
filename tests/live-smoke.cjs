/*
 * Live end-to-end check against the embedded local engine.
 * Creates a temporary CCode session, requests one harmless Bash echo, verifies
 * realtime output and persisted history in a second browser context, then
 * attempts to rename and archive the temporary session.
 */
const assert = require('node:assert/strict')
const path = require('node:path')
const { chromium } = require(process.env.PLAYWRIGHT_CORE_PATH || 'playwright-core')

const BASE_URL = process.env.AGENT_DESKTOP_URL || 'http://127.0.0.1:7481'
const OUTPUT_DIR = path.resolve(__dirname, '..', 'test-output')
const WORK_DIR = path.resolve(__dirname, '..')
const PROMPT = '\u8bf7\u4f7f\u7528 Bash \u5de5\u5177\u8fd0\u884c\u547d\u4ee4 echo agent-desktop-live-check\uff0c\u7136\u540e\u53ea\u56de\u590d\u8be5\u547d\u4ee4\u7684\u8f93\u51fa\u3002'
const MARKER = 'agent-desktop-live-check'

async function waitForListedSession(page, key, timeoutMs = 20_000) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    const found = await page.evaluate(async (target) => {
      const response = await fetch('/api/sessions')
      const sessions = await response.json()
      return Array.isArray(sessions) && sessions.some((session) => session.key === target)
    }, key)
    if (found) return true
    await page.waitForTimeout(350)
  }
  return false
}

async function main() {
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {}),
  })
  const issues = []
  const watch = (page, label) => {
    page.on('console', (message) => {
      if (message.type() === 'error' || message.type() === 'warning') issues.push(`${label}:${message.type()}:${message.text()}`)
    })
    page.on('pageerror', (error) => issues.push(`${label}:pageerror:${error.message}`))
  }

  const desktopContext = await browser.newContext({ viewport: { width: 1440, height: 930 }, colorScheme: 'light', bypassCSP: true })
  const desktop = await desktopContext.newPage()
  watch(desktop, 'desktop')
  await desktop.goto(BASE_URL, { waitUntil: 'domcontentloaded' })
  await desktop.waitForSelector('[data-session-select]')
  await desktop.waitForTimeout(700)

  // Create a fresh temporary session through the visible UI.
  await desktop.keyboard.press('Control+N')
  await desktop.waitForSelector('#newSessionModal:not([hidden])')
  await desktop.waitForTimeout(350)
  await desktop.locator('#newSessionCwd').fill(WORK_DIR)
  await desktop.locator('#newSessionCreate').click()
  await desktop.waitForFunction(() => window.__agentDesktop.state.activeSession?.sessionId === 'new')
  await desktop.waitForFunction(() => window.__agentDesktop.state.wsConnected && !document.querySelector('#promptInput').disabled)

  await desktop.locator('#promptInput').fill(PROMPT)
  assert.equal(await desktop.locator('#sendBtn').getAttribute('aria-disabled'), 'false')
  await desktop.locator('#promptInput').press('Enter')
  await desktop.waitForFunction(() => document.querySelectorAll('#messageList .user-row').length > 0)

  // Wait for either the human approval card or an already-finished assistant answer.
  let sawApproval = false
  const approvalOrAnswer = await Promise.race([
    desktop.waitForSelector('#approvalList .u455.approval-card', { timeout: 100_000 }).then(() => 'approval'),
    desktop.waitForFunction((marker) => {
      const answer = [...document.querySelectorAll('#messageList .assistant-row')].some((row) => row.textContent.includes(marker))
      const composerIdle = !document.querySelector('#composer').classList.contains('is-gen')
      return composerIdle && answer
    }, MARKER, { timeout: 100_000 }).then(() => 'answer'),
  ])
  sawApproval = approvalOrAnswer === 'approval'

  const runtime = await desktop.evaluate(() => {
    const s = window.__agentDesktop.state.activeSession
    return { key: s.key, slug: s.slug, sessionId: s.sessionId, cwd: s.cwd }
  })
  assert(runtime.key.startsWith('s|'), `new session key should upgrade after spawn, got ${runtime.key}`)
  assert(runtime.sessionId && runtime.sessionId !== 'new')
  assert(await waitForListedSession(desktop, runtime.key), 'spawned session should appear in /api/sessions')

  let mobile = null
  if (sawApproval) {
    const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'light', bypassCSP: true })
    mobile = await mobileContext.newPage()
    watch(mobile, 'mobile')
    await mobile.goto(`${BASE_URL}/#session=${encodeURIComponent(runtime.key)}`, { waitUntil: 'domcontentloaded' })
    await mobile.waitForSelector('#approvalList .u455.approval-card', { timeout: 20_000 })
    assert((await mobile.locator('.u455.approval-card').count()) === 1, 'pending approval replays to the mobile-width page')
    await desktop.screenshot({ path: path.join(OUTPUT_DIR, 'live-approval-desktop.png') })
    await mobile.screenshot({ path: path.join(OUTPUT_DIR, 'live-approval-mobile.png') })

    await desktop.locator('.u455.approval-card .u455-ok').first().click()
    await desktop.waitForFunction(() => document.querySelectorAll('#approvalList .u455.approval-card').length === 0)
    await mobile.waitForFunction(() => document.querySelectorAll('#approvalList .u455.approval-card').length === 0, null, { timeout: 15_000 })
  }

  const waitFinished = async (page) => {
    await page.waitForFunction((marker) => {
      const assistantRows = [...document.querySelectorAll('#messageList .assistant-row')]
      const toolDone = [...document.querySelectorAll('#messageList .tool-card')].some((card) => card.textContent.includes(marker))
      // The user's own prompt is in user-row, so only assistant rows/tool cards count as evidence here.
      const assistantContains = assistantRows.some((row) => row.textContent.includes(marker))
      const idle = !document.querySelector('#composer').classList.contains('is-gen')
      return idle && (toolDone || assistantContains)
    }, MARKER, { timeout: 100_000 })
  }
  await waitFinished(desktop)
  await desktop.screenshot({ path: path.join(OUTPUT_DIR, 'live-desktop.png') })

  if (!mobile) {
    const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'light', bypassCSP: true })
    mobile = await mobileContext.newPage()
    watch(mobile, 'mobile')
    await mobile.goto(`${BASE_URL}/#session=${encodeURIComponent(runtime.key)}`, { waitUntil: 'domcontentloaded' })
  }
  await mobile.waitForFunction((marker) => {
    const assistantRows = [...document.querySelectorAll('#messageList .assistant-row')]
    const toolCards = [...document.querySelectorAll('#messageList .tool-card')]
    return assistantRows.some((row) => row.textContent.includes(marker)) || toolCards.some((card) => card.textContent.includes(marker))
  }, MARKER, { timeout: 30_000 })
  await mobile.screenshot({ path: path.join(OUTPUT_DIR, 'live-mobile.png') })

  // Verify tool lifecycle and persisted conversation history.
  const desktopState = await desktop.evaluate((marker) => {
    const messages = window.__agentDesktop.state.historyAcc.messages
    const toolBlocks = messages.flatMap((message) => message.blocks.filter((block) => block.kind === 'tool'))
    const matchedTool = toolBlocks.find((block) => String(block.resultText || '').includes(marker))
    return {
      historyCount: messages.length,
      toolFound: Boolean(matchedTool),
      toolDone: Boolean(matchedTool && matchedTool.pending === false),
      answerFound: messages.some((message) => message.role === 'assistant' && message.blocks.some((block) => block.kind === 'text' && String(block.text || '').includes(marker))),
    }
  }, MARKER)
  assert(desktopState.historyCount >= 2)
  assert(desktopState.answerFound, 'assistant answer should contain the echoed marker')
  if (sawApproval) {
    assert(desktopState.toolFound && desktopState.toolDone, 'approved tool should resolve and persist its output')
  }

  const persisted = await desktop.evaluate(async (session) => {
    const url = `/api/history/${encodeURIComponent(session.slug)}/${encodeURIComponent(session.sessionId)}?limit=50`
    const response = await fetch(url)
    return { status: response.status, data: await response.json() }
  }, runtime)
  assert.equal(persisted.status, 200)
  assert(JSON.stringify(persisted.data.messages).includes(MARKER), 'history endpoint should persist the live turn')

  assert.deepEqual(issues, [], `browser issues: ${issues.join(' | ')}`)
  await browser.close()

  // The embedded engine keeps an idle Claude process alive while the desktop is open,
  // so rename/archive may refuse with 409 until the process exits. Cleanup is best effort.
  let cleanup = 'deferred_live_process'
  try {
    const listResponse = await fetch(`${BASE_URL}/api/sessions`)
    const sessions = await listResponse.json()
    const session = Array.isArray(sessions) ? sessions.find((item) => item.key === runtime.key) : null
    if (!session) cleanup = 'already_archived'
    else if (session.status !== 'busy') {
      const renameResponse = await fetch(`${BASE_URL}/api/sessions/rename`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ key: runtime.key, title: 'Agent-Desktop \u5b9e\u65f6\u81ea\u68c0' }),
      })
      const archiveResponse = await fetch(`${BASE_URL}/api/sessions/archive`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ key: runtime.key }),
      })
      cleanup = renameResponse.ok && archiveResponse.ok ? 'archived' : 'deferred_live_process'
    }
  } catch {}
  console.log('LIVE_SMOKE_OK', JSON.stringify({ sawApproval, sharedMobileClient: true, desktopState, cleanup }))
}

main().catch((error) => {
  console.error('LIVE_SMOKE_FAIL', error.stack || error)
  process.exit(1)
})
