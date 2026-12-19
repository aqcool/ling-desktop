/** Native fullscreen background and control transitions through the shipped sidebar composition. */
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { expect, it } from 'vitest'
import { launchWebScaffold } from './scaffold.ts'

it.each(['light', 'dark'] as const)('keeps the macOS frame and sidebar colors stable across fullscreen in %s mode', async (colorScheme) => {
  const scaffold = await launchWebScaffold({
    extraOverlayPath: fileURLToPath(new URL('./pin-browse-picker.overlay.yml', import.meta.url)),
  })
  try {
    const browser = await chromium.launch()
    try {
      const page = await browser.newPage({ viewport: { width: 1200, height: 800 }, colorScheme, locale: 'en-US' })
      await page.goto(scaffold.authenticatedUrl)
      await page.getByRole('button', { name: 'Collapse sidebar', exact: true }).waitFor()
      await page.evaluate(() => { document.documentElement.dataset.platform = 'darwin' })
      const frame = page.locator('[data-shell-bottom]').locator('..')
      await frame.evaluate((el) => {
        for (const animation of el.getAnimations({ subtree: true })) animation.finish()
      })

      const expected = colorScheme === 'light'
        ? { frame: 'rgb(248, 248, 248)', sidebar: 'rgb(249, 249, 249)' }
        : { frame: 'rgb(19, 20, 24)', sidebar: 'rgb(19, 20, 24)' }
      for (const reducedMotion of ['no-preference', 'reduce'] as const) {
        await page.emulateMedia({ reducedMotion })
        for (const fullscreen of [true, false]) {
          const sample = await frame.evaluate((el, fullscreen) => {
            document.documentElement.toggleAttribute('data-fullscreen', fullscreen)
            const style = getComputedStyle(el)
            const sidebar = getComputedStyle(el.querySelector('[data-slot="sidebar"]')!.parentElement!)
            const button = el.querySelector('[data-slot="sidebar.session.action"] button')!
            const result = {
              frame: style.backgroundColor,
              image: style.backgroundImage,
              sidebar: sidebar.backgroundColor,
              position: sidebar.position,
              isolation: sidebar.isolation,
              contentOpacity: getComputedStyle(button).opacity,
              controlFade: button.getAnimations().some(animation =>
                animation instanceof CSSTransition && animation.transitionProperty === 'background-color'),
              transitions: el.getAnimations({ subtree: true }).filter(animation => animation instanceof CSSTransition).length,
            }
            for (const animation of el.getAnimations({ subtree: true })) animation.finish()
            return result
          }, fullscreen)
          expect(sample).toMatchObject({
            ...expected, image: 'none', position: 'static', isolation: 'auto', contentOpacity: '1',
            controlFade: reducedMotion === 'no-preference',
          })
          if (reducedMotion === 'reduce') expect(sample.transitions).toBe(0)
        }
      }
    } finally {
      await browser.close()
    }
  } finally {
    await scaffold.close()
  }
})
