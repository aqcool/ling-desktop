export const icons = ['fold-indigo', 'fold-coral', 'relay-dark', 'relay-light'] as const
export const codeThemes = {
  'github-light': 'GitHub Light', 'github-dark': 'GitHub Dark',
  'vitesse-light': 'Vitesse Light', 'vitesse-dark': 'Vitesse Dark',
  'min-light': 'Minimal Light', 'min-dark': 'Minimal Dark',
  'github-light-high-contrast': 'GitHub HC Light', 'github-dark-high-contrast': 'GitHub HC Dark',
  'catppuccin-latte': 'Catppuccin Latte', 'catppuccin-mocha': 'Catppuccin Mocha',
}

export const appearanceKey = 'ling-appearance'
export type Appearance = ReturnType<typeof parseAppearance>

/** Only validated values reach CSS variables and the native icon bridge. */
export function parseAppearance(value: unknown) {
  const data: Record<string, unknown> = value && typeof value === 'object' ? { ...value } : {}
  const flag = (key: string, fallback = true) => typeof data[key] === 'boolean' ? data[key] : fallback
  const size = (key: string, min = 25, max = 200, fallback = 100) => {
    const n = data[key]
    return typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max ? n : fallback
  }
  const code = (name: unknown, fallback: keyof typeof codeThemes) =>
    typeof name === 'string' && Object.hasOwn(codeThemes, name) ? name as keyof typeof codeThemes : fallback
  return Object.freeze({
    icon: icons.find(name => name === data.icon) ?? icons[0],
    uiSize: size('uiSize', 12, 20, 16),
    lightTheme: code(data.lightTheme, 'github-light'),
    darkTheme: code(data.darkTheme, 'github-dark'),
    lineNumbers: flag('lineNumbers'),
    wrap: flag('wrap', false),
  })
}

/** These display preferences belong to the local device. */
export function loadAppearance(): Appearance {
  try {
    return parseAppearance(JSON.parse(window.localStorage.getItem(appearanceKey) ?? '{}'))
  } catch {
    return parseAppearance({})
  }
}
