export const canDriveBrowserPage = (): boolean => (
  Boolean(globalThis.window?.__LING_ELECTRON__)
);
