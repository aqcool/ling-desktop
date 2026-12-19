import { clientBuildValueDefines } from '../../../scripts/client-build-environment.ts'
import { standaloneSpinner, standaloneTailwind } from '../../../scripts/standalone-tailwind.ts'
import { clientBundle } from '../tsdown.client.ts'

const spinner = await standaloneSpinner()
const css = await standaloneTailwind(import.meta.url, './src/login-page.ts', './src/login-controls.generated.ts', './src/anonymous/styles.ts')
export default clientBundle(import.meta.dirname, ['lib/types/index.js'], {
  lib: { define: { ...clientBuildValueDefines(process.env), __DSH_LOGIN_CSS__: JSON.stringify(css), __DSH_LOGIN_SPINNER__: JSON.stringify(spinner) } },
})
