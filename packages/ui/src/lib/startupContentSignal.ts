let reported = false;

export const reportStartupContentReady = (): void => {
  if (reported) return;
  reported = true;
  globalThis.window?.__LING_STARTUP_CONTENT_READY__?.();
};
