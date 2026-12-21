import { createConfiguredWebAPIs } from './runtimeConfig';
import type { RuntimeAPIs } from '@ling/ui/lib/api/types';
import '@ling/ui/index.css';
import '@ling/ui/styles/fonts';
import '@ling/ui/styles/katex-css';
import { importAtStartup, startApp } from '@ling/ui/lib/chunkLoadRecovery';

declare global {
  interface Window {
    __LING_RUNTIME_APIS__?: RuntimeAPIs;
  }
}

window.__LING_RUNTIME_APIS__ = createConfiguredWebAPIs();


startApp(() => importAtStartup(() => import('@ling/ui/apps/renderElectronMiniChatApp'))
  .then(({ renderElectronMiniChatApp }) => {
    renderElectronMiniChatApp(window.__LING_RUNTIME_APIS__ ?? createConfiguredWebAPIs());
  }));
