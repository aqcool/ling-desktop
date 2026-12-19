import type { Browser, Page } from 'playwright'
import { chromium } from 'playwright'
import { afterAll, beforeAll, describe, expect, it, onTestFailed } from 'vitest'
import { createChatScrollFixture } from './chat-scroll-fixture.ts'
import { launchWebScaffold, seedSession, watchConsole, type WebScaffold } from './scaffold.ts'
import { openConversationView, newEnglishPage, saveFailureShot } from './support.ts'

const FIXTURE = await createChatScrollFixture({
  markerPrefix: 'VIEW_TABS',
  title: 'A long session title that should never hide the session menu or push the utilities offscreen',
  turns: 4,
})
const SEED_ID = 'conversation-view-tabs-web-e2e'

async function openSeededSession(page: Page): Promise<void> {
  const searchButton = page.getByRole('button', { name: 'Search sessions' })
  if (await searchButton.getAttribute('aria-expanded') !== 'true') await searchButton.click()
  await page.getByRole('textbox', { name: 'Search session names', exact: true }).fill(FIXTURE.markers.user(1))
  const results = page.getByRole('tree', { name: 'Search results' }).getByRole('treeitem')
  const deadline = Date.now() + 60_000
  while (await results.count() !== 1) {
    if (Date.now() > deadline) throw new Error('seeded session never appeared in the sidebar search results')
    await page.waitForTimeout(200)
  }
  await results.click()
}

describe('web e2e: conversation header', () => {
  let scaffold: WebScaffold
  let browser: Browser
  let page: Page
  let tripwire: ReturnType<typeof watchConsole>

  beforeAll(async () => {
    scaffold = await launchWebScaffold({})
    await seedSession(scaffold, FIXTURE.log, SEED_ID)
    browser = await chromium.launch()
    page = await newEnglishPage(browser, 900)
    tripwire = watchConsole(page)
    await page.goto(scaffold.authenticatedUrl, { waitUntil: 'load' })
    await page.waitForSelector('[class*="frame"]', { timeout: 30_000 })
    await openSeededSession(page)
    await page.getByText(FIXTURE.markers.assistant(FIXTURE.turns), { exact: false }).last()
      .waitFor({ timeout: 30_000 })
  }, 180_000)

  afterAll(async () => {
    await browser?.close()
    await scaffold?.close()
  })

  it('keeps session tools on one row and opens views from the session menu', async () => {
    onTestFailed(() => saveFailureShot(page, 'web-e2e-conversation-header'))
    const header = page.locator('[data-slot="conversation.header"] > header')
    const more = header.getByRole('button', { name: 'More actions', exact: true })
    const panel = header.getByRole('button', { name: 'Session panel', exact: true })
    await more.waitFor()
    expect(await header.getByRole('tablist').count()).toBe(0)
    expect((await header.boundingBox())!.height).toBe(48)
    expect(await header.evaluate(element => getComputedStyle(element).borderBottomWidth)).toBe('0px')
    expect((await more.boundingBox())!.x).toBeLessThan((await panel.boundingBox())!.x)
    await more.press('Enter')
    await page.getByText(/Copy Session ID/i).waitFor()
    expect(await page.getByText(/Browse other plugins|Create your plugin/i).count()).toBe(0)
    await page.getByRole('menuitem', { name: 'Trajectory', exact: true }).press('Enter')
    const toolbar = page.getByRole('toolbar', { name: 'Trajectory toolbar' })
    await toolbar.waitFor()
    await header.getByRole('button', { name: 'Back to chat', exact: true }).click()
    await toolbar.waitFor({ state: 'hidden' })
    expect(tripwire.pageErrors).toEqual([])
  })

  it('keeps both directions reachable at phone width', async () => {
    await page.setViewportSize({ width: 390, height: 844 })
    const header = page.locator('[data-slot="conversation.header"] > header')
    // The frame moves the sidebar into a drawer after ResizeObserver reports the new width.
    await page.locator('[data-sidebar-drawer]').waitFor()
    expect(await header.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    await header.getByRole('button', { name: 'Toggle terminal', exact: true }).click({ trial: true })
    await openConversationView(page, 'Trajectory')
    await page.getByLabel('Trajectory timeline').waitFor()
    await page.getByRole('button', { name: 'Back to chat', exact: true }).click()
    await page.getByText(FIXTURE.markers.assistant(FIXTURE.turns), { exact: false }).last().waitFor()
    expect(tripwire.pageErrors).toEqual([])
  })

  it('removes Trajectory when developer tools are disabled and returns to Chat', async () => {
    await openConversationView(page, 'Trajectory')
    await page.getByLabel('Trajectory timeline').waitFor()
    await scaffold.ctx.settings.update('ui-settings', { enabled: false })
    await page.getByRole('button', { name: 'Back to chat', exact: true }).waitFor({ state: 'detached' })
    await page.getByText(FIXTURE.markers.assistant(FIXTURE.turns), { exact: false }).last().waitFor()
    await page.getByRole('button', { name: 'More actions', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Copy Session ID' }).waitFor()
    expect(await page.getByRole('menuitem', { name: 'Trajectory' }).count()).toBe(0)
    await page.keyboard.press('Escape')
    expect(tripwire.pageErrors).toEqual([])
  })
})
