/** Apply local appearance preferences to the shared application stylesheet. */
import type { Context } from '@deepseek-ai/cordis'
import type { Appearance } from './appearance.ts'

import logoBigmodel from './assets/provider-icons/logo-bigmodel.svg'
import logoZai from './assets/provider-icons/logo-zai.svg'
import alibabaCloud from './assets/provider-icons/model-provider-alibaba-cloud.png'
import anthropic from './assets/provider-icons/model-provider-anthropic.png'
import claude from './assets/provider-icons/model-provider-claude.svg'
import copilotDark from './assets/provider-icons/model-provider-copilot-dark.svg'
import copilotLight from './assets/provider-icons/model-provider-copilot-light.svg'
import deepseek from './assets/provider-icons/model-provider-deepseek.png'
import geminiAi from './assets/provider-icons/model-provider-gemini-ai.svg'
import google from './assets/provider-icons/model-provider-google.svg'
import minimax from './assets/provider-icons/model-provider-minimax.png'
import moonshotKimi from './assets/provider-icons/model-provider-moonshot-kimi.png'
import openai from './assets/provider-icons/model-provider-openai.png'
import opencodeDark from './assets/provider-icons/model-provider-opencode-dark.svg'
import opencodeLight from './assets/provider-icons/model-provider-opencode-light.svg'
import openrouterDark from './assets/provider-icons/model-provider-openrouter-dark.svg'
import openrouterLight from './assets/provider-icons/model-provider-openrouter-light.svg'
import siliconflow from './assets/provider-icons/model-provider-siliconflow.png'
import stepfun from './assets/provider-icons/model-provider-stepfun.png'
import tencentCloud from './assets/provider-icons/model-provider-tencent-cloud.png'
import volcengine from './assets/provider-icons/model-provider-volcengine.png'
import xai from './assets/provider-icons/model-provider-xai.png'
import xiaomiMimo from './assets/provider-icons/model-provider-xiaomi-mimo.png'
import zaiApp from './assets/provider-icons/model-provider-zai-app.png'

/** Publish device preferences alongside the active color scheme and clean up on unload. */
export function installAppearance(ctx: Context, current: () => { appearance?: Appearance; active: { colorScheme: 'dark' | 'light' } }): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  const body = document.body
  const icons = {
    logoBigmodel, logoZai, alibabaCloud, anthropic, claude, deepseek, geminiAi, google, minimax,
    moonshotKimi, openai, siliconflow, stepfun, tencentCloud, volcengine, xai, xiaomiMimo, zaiApp,
    copilot: copilotLight, opencode: opencodeLight, openrouter: openrouterLight,
  }
  const paint = () => {
    const { appearance: a, active } = current()
    const dark = active.colorScheme === 'dark'
    icons.copilot = dark ? copilotDark : copilotLight
    icons.opencode = dark ? opencodeDark : opencodeLight
    icons.openrouter = dark ? openrouterDark : openrouterLight
    for (const [name, url] of Object.entries(icons)) body.style.setProperty('--brand-' + name, `url("${url}")`)
    if (!a) return
    root.dataset.lingIcon = a.icon
    body.dataset.codeTheme = a[`${active.colorScheme}Theme`]
    body.style.setProperty('--ui-font-size', `${a.uiSize}px`)
    const display = `${a.lineNumbers ? 'numbered' : 'plain'}-${a.wrap ? 'wrap' : 'scroll'}`
    if (body.dataset.codeDisplay !== display) {
      body.dataset.codeDisplay = display
      document.dispatchEvent(new Event('ling-code-display'))
    }
  }
  ctx.on('theme/change', paint)
  ctx.effect(() => {
    paint()
    return () => {
      for (const name of Object.keys(icons)) body.style.removeProperty('--brand-' + name)
      delete root.dataset.lingIcon
      for (const name of ['code-theme', 'code-display']) body.removeAttribute('data-' + name)
      for (const name of ['ui-font-size']) body.style.removeProperty('--' + name)
      document.dispatchEvent(new Event('ling-code-display'))
    }
  }, 'ui-theme: local appearance')
}
