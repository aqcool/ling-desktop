import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import postcss from 'postcss'
import tailwindcss from '@tailwindcss/postcss'

/**
 * Compile only the utilities used by an isolated document at bundle time.
 * @param config - URL of the owning build configuration.
 * @param sources - Source paths relative to that configuration.
 * @returns Self-contained CSS for an offline page.
 */
export async function standaloneTailwind(config: string, ...sources: string[]): Promise<string> {
  const themeUrl = new URL('../packages/client/ui-theme/src/styles/tailwind.css', import.meta.url)
  const theme = postcss.parse(await readFile(themeUrl, 'utf8'))
  // The offline documents and shadow roots share the palette and utilities, not the application shell.
  theme.walkAtRules('layer', (node) => {
    if (node.params === 'dsh-app') node.remove()
  })
  // The isolated page has no application theme presenter. Use its native color scheme
  // with the same default palette, including when no dark class has been installed.
  const light = theme.nodes.find(node => node.type === 'rule' && node.selector === ':root')
  const dark = theme.nodes.find(node => node.type === 'rule' && node.selector === '.dark')
  if (light?.type === 'rule' && dark?.type === 'rule') {
    const darkValues = new Map(dark.nodes.flatMap(node => node.type === 'decl' ? [[node.prop, node.value] as const] : []))
    for (const node of light.nodes) {
      if (node.type !== 'decl') continue
      const value = darkValues.get(node.prop)
      if (value !== undefined && value !== node.value) node.value = `light-dark(${node.value}, ${value})`
    }
  }
  const require = createRequire(new URL('../../package.json', themeUrl))
  theme.walkAtRules('source', (node) => { node.remove() })
  theme.walkAtRules('import', (node) => {
    if (node.params === '"tw-animate-css"') node.params = JSON.stringify(require.resolve('tw-animate-css'))
  })
  const input = [theme.toString(), ...sources.map(path => `@source "${path}";`)].join('\n')
  const result = await postcss([tailwindcss()]).process(input, { from: fileURLToPath(new URL('./shell.css', config)) })
  return result.css
}

/** Bundle the offline spinner with Motion Mini, without loading React or contacting a server.
 * @returns A self-contained script for the login document.
 */
export async function standaloneSpinner(): Promise<string> {
  const entry = fileURLToPath(new URL('../packages/client/ui-primitives/src/client/login-spinner.ts', import.meta.url))
  const output = await build({
    configFile: false, logLevel: 'silent', publicDir: false,
    define: { 'process.env.NODE_ENV': JSON.stringify('production') },
    build: {
      write: false,
      lib: { entry, name: 'loginSpinner', formats: ['iife'] },
    },
  })
  const result = Array.isArray(output) ? output[0] : output
  if (!result || !('output' in result)) throw new Error('No login spinner output')
  const chunk = result.output.find(file => file.type === 'chunk')
  if (!chunk) throw new Error('Missing login spinner script')
  return chunk.code.replace(/<\/script/gi, '<\\/script')
}
