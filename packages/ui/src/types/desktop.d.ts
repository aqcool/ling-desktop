import type { DesktopBootOutcome } from '@/lib/desktopBoot';

declare global {
  interface Window {
    __LING_HOME__?: string;
    __LING_MACOS_MAJOR__?: number;
    __LING_LOCAL_ORIGIN__?: string;
    __LING_SSH_FORWARD_API_URL__?: string;
    __LING_ELECTRON__?: {
      runtime?: string;
      arch?: string;
      trayEnabled?: boolean;
      nativeFrame?: boolean;
      transparentWindow?: boolean;
      acrylic?: boolean;
      appIcon?: () => string | undefined;
      setAppIcon?: (name: string) => Promise<string>;
      windowTransparency?: () => boolean;
      setWindowTransparency?: (enabled: boolean) => Promise<boolean>;
    };
    __LING_PLATFORM__?: string;
    __LING_DESKTOP_BOOT_OUTCOME__?: DesktopBootOutcome;
    __LING_STARTUP_CONTENT_READY__?: () => void;
    __LING_LOCAL_SERVER_STARTED__?: boolean;
    __LING_TAKE_BOOT_SESSION_STATUS__?: () => object | null;
    __LING_SERVER_SERVICE__?: boolean;
  }

  interface WebviewElement extends HTMLElement {
    loadURL(url: string, options?: { httpReferrer?: { url: string; policy: string } }): Promise<void>;
    clearHistory(): void;
    goBack(): void;
    goForward(): void;
    canGoBack(): boolean;
    canGoForward(): boolean;
    reload(): void;
    reloadIgnoringCache(): void;
    getZoomLevel(): number;
    setZoomLevel(level: number): void;
    stop(): void;
    getURL(): string;
    getTitle(): string;
    isLoading(): boolean;
    isCrashed(): boolean;
    getWebContentsId(): number;
    openDevTools(): void;
    closeDevTools(): void;
    isDevToolsOpened(): boolean;
    executeJavaScript(code: string, userGesture?: boolean): Promise<unknown>;
    capturePage(): Promise<{ toDataURL(): string }>;
  }

  namespace JSX {
    interface IntrinsicElements {
      webview: React.DetailedHTMLProps<
        React.HTMLAttributes<WebviewElement> & {
          src?: string;
          partition?: string;
          preload?: string;
          nodeintegration?: string;
          allowpopups?: string;
          webpreferences?: string;
          ref?: React.Ref<WebviewElement>;
        },
        WebviewElement
      >;
    }
  }
}

export {};
