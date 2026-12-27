/* Browser smoke test. Run with the desktop server on CLAUDE_DESK_URL (default 7481). */
const assert = require('node:assert/strict')
const path = require('node:path')
const { chromium } = require(process.env.PLAYWRIGHT_CORE_PATH || 'playwright-core')

const BASE_URL = process.env.CLAUDE_DESK_URL || 'http://127.0.0.1:7481'
const OUTPUT_DIR = path.resolve(__dirname, '..', 'test-output')

async function main() {
  const browser = await chromium.launch({ headless: true })
  const issues = []
  const watch = (page, label) => {
    page.on('console', (message) => {
      if (message.type() === 'error' || message.type() === 'warning') issues.push(`${label}:${message.type()}:${message.text()}`)
    })
    page.on('pageerror', (error) => issues.push(`${label}:pageerror:${error.message}`))
  }

  const desktopContext = await browser.newContext({ viewport: { width: 1440, height: 930 }, colorScheme: 'light' })
  const page = await desktopContext.newPage()
  watch(page, 'desktop')
  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('[data-session-select]')
  await page.waitForTimeout(900)

  const sidebarRows = await page.locator('[data-session-select]').count()
  assert(sidebarRows > 0 && sidebarRows < 80, `expected project sessions, got ${sidebarRows}`)

  await page.locator('#sessionSearch').fill('Anyplane')
  await page.waitForTimeout(180)
  assert(await page.locator('#sessionSearchRoot').evaluate((el) => el.classList.contains('is-open')))
  assert((await page.locator('.sidebar-search .u429-o').count()) > 0)
  const searchInputBg = await page.locator('#sessionSearch').evaluate((el) => getComputedStyle(el).backgroundColor)
  assert.equal(searchInputBg, 'rgba(0, 0, 0, 0)')
  await page.locator('#sessionSearch').fill('')
  await page.keyboard.press('Escape')

  await page.keyboard.press('Control+K')
  await page.waitForTimeout(680)
  assert(await page.locator('#paletteLayer').isVisible())
  assert(!(await page.locator('#commandPalette').evaluate((el) => el.classList.contains('is-closed'))))
  assert((await page.locator('#paletteList .u046-g').count()) >= 2)
  await page.screenshot({ path: path.join(OUTPUT_DIR, 'palette.png') })
  await page.keyboard.press('Escape')
  await page.waitForTimeout(560)
  assert(!(await page.locator('#paletteLayer').isVisible()))

  await page.keyboard.press('Control+N')
  await page.waitForSelector('#newSessionModal:not([hidden])')
  await page.waitForTimeout(500)
  assert((await page.locator('.directory-entry').count()) > 0)
  const firstEntry = page.locator('.directory-entry').first()
  const iconBox = await firstEntry.locator('.directory-entry-icon').boundingBox()
  assert(iconBox && iconBox.width < 40, 'folder icon should not stretch')
  await page.screenshot({ path: path.join(OUTPUT_DIR, 'new-session-modal.png') })
  await page.locator('#newSessionCancel').click()

  await page.locator('#themeBtn').click()
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark')
  await page.locator('[data-inspector-tab="tools"]').click()
  await page.waitForTimeout(420)
  assert(await page.locator('#inspectorTools').evaluate((el) => el.classList.contains('is-on')))
  const toolCount = await page.locator('[data-tool-jump]').count()
  assert(toolCount > 0)
  await page.locator('[data-tool-jump]').first().click()
  await page.waitForTimeout(520)
  assert((await page.locator('.tool-card[open]').count()) > 0, 'tool jump expands the matching card')
  await page.screenshot({ path: path.join(OUTPUT_DIR, 'dark-tools.png') })

  await page.locator('[data-inspector-tab="meta"]').click()
  await page.waitForTimeout(360)
  assert((await page.locator('#inspectorMeta .inspector-kv-row').count()) >= 7)
  assert(await page.locator('[data-copy-cwd]').isVisible())

  const copyButtons = page.locator('.code-copy .u008-btn')
  if ((await copyButtons.count()) > 0) {
    const firstCopy = copyButtons.first()
    await firstCopy.scrollIntoViewIfNeeded()
    await firstCopy.click()
    await page.waitForTimeout(80)
    assert(await page.locator('.code-copy.is-copied').count() > 0)
  }

  await page.locator('#sidebarToggle').click()
  await page.waitForTimeout(660)
  assert(await page.locator('#sidebarRoot').evaluate((el) => el.classList.contains('is-rail')))
  const collapsedWidth = await page.locator('#sidebar').evaluate((el) => el.getBoundingClientRect().width)
  assert(collapsedWidth < 80, `rail should collapse, got ${collapsedWidth}`)
  await page.locator('#sidebarToggle').click()
  await page.waitForTimeout(660)
  assert((await page.locator('#sidebar').evaluate((el) => el.getBoundingClientRect().width)) > 250)
  await page.screenshot({ path: path.join(OUTPUT_DIR, 'desktop-dark.png') })

  const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'light' })
  const mobile = await mobileContext.newPage()
  watch(mobile, 'mobile')
  await mobile.goto(BASE_URL, { waitUntil: 'domcontentloaded' })
  await mobile.waitForSelector('[data-session-select]')
  await mobile.waitForTimeout(850)
  const dims = await mobile.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  assert(dims.scrollWidth <= dims.clientWidth + 1, `horizontal overflow: ${JSON.stringify(dims)}`)
  const sidebarClosed = await mobile.locator('#sidebar').boundingBox()
  assert(sidebarClosed.x < -200, 'sidebar starts off canvas')
  await mobile.locator('#mobileSidebarBtn').click()
  await mobile.waitForTimeout(620)
  const sidebarOpen = await mobile.locator('#sidebar').boundingBox()
  assert(sidebarOpen.x >= -1 && sidebarOpen.x < 10, 'sidebar opens from the left')
  await mobile.screenshot({ path: path.join(OUTPUT_DIR, 'mobile-sidebar.png') })
  await mobile.locator('#drawerBackdrop').click({ position: { x: 360, y: 400 } })
  await mobile.waitForTimeout(520)
  assert(!(await mobile.evaluate(() => document.querySelector('#app').classList.contains('is-sidebar-open'))))

  await mobile.locator('#inspectorToggle').click()
  await mobile.waitForTimeout(600)
  assert(await mobile.locator('#workspace').evaluate((el) => el.classList.contains('is-inspector-open')))
  await mobile.screenshot({ path: path.join(OUTPUT_DIR, 'mobile-inspector.png') })
  await mobile.locator('#inspectorClose').click()
  await mobile.waitForTimeout(550)
  assert(!(await mobile.locator('#workspace').evaluate((el) => el.classList.contains('is-inspector-open'))))

  await mobile.keyboard.press('Control+K')
  await mobile.waitForTimeout(650)
  assert(await mobile.locator('#paletteLayer').isVisible())
  const mobilePaletteBox = await mobile.locator('#commandPalette').boundingBox()
  assert(mobilePaletteBox && mobilePaletteBox.x >= 0 && mobilePaletteBox.x + mobilePaletteBox.width <= 390)
  await mobile.keyboard.press('Escape')

  assert.deepEqual(issues, [], `browser issues: ${issues.join(' | ')}`)
  await browser.close()
  console.log('UI_SMOKE_OK', JSON.stringify({ sidebarRows, toolCount, desktopWidth: 1440, mobileWidth: 390 }))
}

main().catch((error) => {
  console.error('UI_SMOKE_FAIL', error.stack || error)
  process.exit(1)
})
