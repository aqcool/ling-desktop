/** Exercise real dropdowns and tooltips with the production Tailwind stylesheet. */
import { clientStylesheet } from '../../../packages/client/ui-theme/tests/stylesheet-scan.ts'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { chromium, webkit, type Browser, type Page } from 'playwright'
import { afterAll, beforeAll, describe, expect, it, onTestFinished } from 'vitest'

const cases = [
  { name: 'end alignment near the left edge', side: 'bottom', align: 'end', x: 232, y: 100, width: 255, height: 100, left: 12, top: 132, clearance: 12 },
  { name: 'start alignment near the right edge', side: 'bottom', align: 'start', x: 570, y: 100, width: 255, height: 100, left: 333, top: 132, clearance: 12 },
  { name: 'above placement near the desktop titlebar', side: 'top', align: 'start', x: 120, y: 110, width: 160, height: 80, left: 120, top: 142, clearance: 60 },
  { name: 'below placement near the bottom edge', side: 'bottom', align: 'start', x: 120, y: 330, width: 160, height: 100, left: 120, top: 226, clearance: 12 },
  { name: 'cursor anchor on the bottom edge retains the window margin', side: 'bottom', align: 'start', x: 120, y: 399, width: 160, height: 100, left: 120, top: 288, clearance: 12, contextual: true },
  { name: 'right placement near the right edge', side: 'right', align: 'start', x: 540, y: 100, width: 160, height: 100, left: 376, top: 100, clearance: 12 },
  { name: 'tall menus stay aligned and scroll in the space below the anchor', side: 'bottom', align: 'start', x: 120, y: 180, width: 300, height: 320, left: 120, top: 212, clearance: 60 },
] as const

type Placement = (typeof cases)[number]

async function controlsBundle(): Promise<string> {
  const entry = fileURLToPath(new URL('../../../packages/client/ui-components/src/client/position-fixture.tsx', import.meta.url))
  const result = await build({
    root: fileURLToPath(new URL('../../../packages/client/ui-components/', import.meta.url)),
    configFile: false,
    esbuild: { jsxDev: false },
    logLevel: 'error',
    define: { 'process.env.NODE_ENV': JSON.stringify('production') },
    build: { write: false, lib: { entry, name: 'Fixture', formats: ['iife'] } },
    plugins: [{
      name: 'position-fixture',
      resolveId: id => id === entry ? entry : null,
      load: id => id === entry ? `
        import React from 'react'
        import { createRoot } from 'react-dom/client'
        import { Menu } from '../../tests/fixtures/Menu.tsx'
        import { Tooltip } from '../../tests/fixtures/Tooltip.tsx'
        const { x, y, side, align, contextual, tip, gap } = window.placement
        const anchor = <button style={{ width: 24, height: 28 }}>A</button>
        createRoot(document.querySelector('main')).render(tip
          ? <Tooltip portal side={side} gap={gap} label="Keyboard shortcut">{anchor}</Tooltip>
          : <Menu open portal contextual={contextual} side={side} align={align} onClose={() => {}}
              anchor={contextual ? null : anchor} anchorPoint={contextual ? { x, y } : undefined}
              items={Array.from({ length: window.placement.height > 300 ? 20 : 1 }, (_, i) => ({ id: String(i), label: 'Item ' + i }))} />)
      ` : null,
    }],
  })
  const output = Array.isArray(result) ? result[0] : result
  if (!output || !('output' in output)) throw new Error('Missing controls bundle')
  return output.output[0].code
}

async function showMenu(page: Page, css: string, bundle: string, placement: Placement): Promise<void> {
  await page.setContent(`<style>${css}</style><style>:root{--dsh-frame-overlay-top:${placement.clearance}px}
    [role=menu]{width:${placement.width}px;height:${placement.height}px;animation:none}
    </style><main style="position:fixed;left:${placement.x}px;top:${placement.y}px"></main>`)
  await page.addScriptTag({ content: 'window.placement=' + JSON.stringify(placement) + ';' + bundle })
}

describe.each([{ name: 'Chromium', engine: chromium }, { name: 'WebKit', engine: webkit }])('menu layout margins ($name)', ({ engine }) => {
  let browser: Browser | undefined
  let css: string
  let bundle: string
  beforeAll(async () => {
    css = await clientStylesheet()
    bundle = await controlsBundle()
    browser = await engine.launch()
  })
  afterAll(async () => { await browser?.close() })

  it.each(cases)('$name', async (placement) => {
    const page = await browser!.newPage({ viewport: { width: 600, height: 400 } })
    onTestFinished(() => page.close())
    await showMenu(page, css, bundle, placement)
    await expect.poll(async () => {
      const rect = await page.getByRole('menu').boundingBox()
      if (rect === null) return null
      return {
        left: Math.round(rect.x), top: Math.round(rect.y),
        bounded: rect.x >= 12 && rect.x + rect.width <= 588
          && rect.y >= placement.clearance && rect.y + rect.height <= 388,
      }
    }).toEqual({ left: placement.left, top: placement.top, bounded: true })
    if (placement.height > 300) {
      const last = page.getByRole('menuitem').last()
      await last.scrollIntoViewIfNeeded()
      expect(await last.evaluate((node) => {
        const row = node.getBoundingClientRect()
        const menu = node.closest('[role=menu]')!.getBoundingClientRect()
        return row.top >= menu.top && row.bottom <= menu.bottom
      })).toBe(true)
    }
  })

  it.each([
    { side: 'right', x: 570, y: 180, expected: 'left' },
    { side: 'left', x: 10, y: 180, expected: 'right' },
    { side: 'top', x: 300, y: 10, expected: 'bottom' },
    { side: 'bottom', x: 300, y: 360, expected: 'top' },
  ])('flips a $side tooltip at the viewport edge', async (placement) => {
    const page = await browser!.newPage({ viewport: { width: 600, height: 400 } })
    onTestFinished(() => page.close())
    await page.setContent(`<style>${css}</style><main style="position:fixed;left:${placement.x}px;top:${placement.y}px"></main>`)
    await page.addScriptTag({ content: 'window.placement=' + JSON.stringify({ ...placement, tip: true, gap: 17 }) + ';' + bundle })
    await page.getByRole('button').focus()
    const tip = page.getByRole('tooltip')
    await expect.poll(() => tip.getAttribute('data-side')).toBe(placement.expected)
    await expect.poll(() => tip.evaluate((node) => {
      const rect = node.getBoundingClientRect()
      return rect.left >= 12 && rect.right <= 588 && rect.top >= 12 && rect.bottom <= 388
    })).toBe(true)
    await page.keyboard.press('Escape')
    await tip.waitFor({ state: 'hidden' })
  })

  it.runIf(engine === chromium)('keeps the menu accessible when zoom shrinks the visual viewport', async () => {
    const page = await browser!.newPage({ viewport: { width: 600, height: 400 } })
    onTestFinished(() => page.close())
    await showMenu(page, css, bundle, cases[0])
    const menu = page.getByRole('menu')
    await menu.waitFor()
    const cdp = await page.context().newCDPSession(page)
    try {
      await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 3 })
      await expect.poll(() => page.evaluate(() => visualViewport!.scale)).toBe(3)
      await expect.poll(() => menu.evaluate((node) => {
        const rect = node.getBoundingClientRect()
        return rect.top >= 12 && rect.bottom <= visualViewport!.height - 11
      })).toBe(true)
      expect(await menu.evaluate(node => node.getBoundingClientRect().width > visualViewport!.width)).toBe(true)
    } finally {
      await cdp.detach()
    }
  })
})
