import { createContext, useContext } from 'react';
import type { BlurViewProps } from 'expo-blur';

export const palettes = {
  light: {
    bg: '#f5f5f7',
    tile: '#ffffff',
    ink: '#1d1d1f',
    muted: '#626265',
    secondary: '#e8e8eb',
    glass: '#ffffff94',
    rim: '#ffffffeb',
  },
  dark: {
    bg: '#000000',
    tile: '#1c1c1e',
    ink: '#f5f5f7',
    muted: '#a9a9ae',
    secondary: '#252527',
    glass: '#242426b5',
    rim: '#ffffff42',
  },
};
type Surface = {
  scheme: keyof typeof palettes;
  solid: boolean;
  quiet: boolean;
  target: NonNullable<BlurViewProps['blurTarget']> | null;
};
export const SurfaceContext = createContext<Surface>({ scheme: 'light', solid: false, quiet: false, target: null });

export function usePalette() {
  return palettes[useContext(SurfaceContext).scheme];
}
