import type { Theme } from '@/types/theme';
import { presetThemes } from './presets';
import { withPrColors } from './prColors';
import { requireTheme } from '../definition';
import flexokiLightRaw from './flexoki-light.json';
import flexokiDarkRaw from './flexoki-dark.json';
import lingLightRaw from './ling-light.json';
import lingDarkRaw from './ling-dark.json';
import lingLowContrastLightRaw from './ling-low-contrast-light.json';
import lingLowContrastDarkRaw from './ling-low-contrast-dark.json';

const flexokiLightTheme = withPrColors(requireTheme(flexokiLightRaw));
const flexokiDarkTheme = withPrColors(requireTheme(flexokiDarkRaw));
const lingLightTheme = withPrColors(requireTheme(lingLightRaw));
const lingDarkTheme = withPrColors(requireTheme(lingDarkRaw));
const lingLowContrastLightTheme = withPrColors(requireTheme(lingLowContrastLightRaw));
const lingLowContrastDarkTheme = withPrColors(requireTheme(lingLowContrastDarkRaw));

export const DEFAULT_LIGHT_THEME_ID = 'ling-light' as const;
export const DEFAULT_DARK_THEME_ID = 'ling-dark' as const;

export const themes: Theme[] = [
  lingLightTheme,
  lingDarkTheme,
  lingLowContrastLightTheme,
  lingLowContrastDarkTheme,
  flexokiLightTheme,
  flexokiDarkTheme,
  ...presetThemes.filter(
    (theme) => theme.metadata.id !== 'ling-light' && theme.metadata.id !== 'ling-dark',
  ),
];

export function getThemeById(id: string): Theme | undefined {
  const resolvedId =
    id === 'app-light' ? 'flexoki-light' :
    id === 'app-dark' ? 'flexoki-dark' :
    id;

  return themes.find(theme => theme.metadata.id === resolvedId);
}

export function getDefaultTheme(prefersDark: boolean): Theme {
  const variant: Theme['metadata']['variant'] = prefersDark ? 'dark' : 'light';

  const defaultId = prefersDark ? DEFAULT_DARK_THEME_ID : DEFAULT_LIGHT_THEME_ID;
  const defaultTheme = getThemeById(defaultId);
  if (defaultTheme && defaultTheme.metadata.variant === variant) {
    return defaultTheme;
  }

  return themes.find((theme) => theme.metadata.variant === variant) ?? themes[0] ?? flexokiLightTheme;
}
