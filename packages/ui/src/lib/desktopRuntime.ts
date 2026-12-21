type ElectronRuntimeGlobal = NonNullable<Window['__LING_ELECTRON__']>;

export const getElectronRuntime = (): ElectronRuntimeGlobal | null =>
  globalThis.window?.__LING_ELECTRON__ ?? null;

export const getElectronPlatform = (): string | null => globalThis.window?.__LING_PLATFORM__ ?? null;

export const isElectronShell = (): boolean => getElectronRuntime()?.runtime === 'electron';

export const isDesktopTransparentWindow = (): boolean => getElectronRuntime()?.transparentWindow === true;

export const canSetAppIcon = (): boolean => !!getElectronRuntime()?.setAppIcon;
