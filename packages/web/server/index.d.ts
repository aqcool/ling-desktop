import type { Express } from "express";
import type { Server } from "http";

export interface WebUiServerController {
  expressApp: Express;
  httpServer: Server;
  getPort: () => number | null;
  getOpenCodePort: () => number | null;
  isReady: () => boolean;
  getManagedOpenCodePreflight: () => Promise<boolean>;
  restartOpenCode: () => Promise<void>;
  trustDesktopClientToken: (token: string) => void;
  mintOutsideFileGrant: (filePath: string, scopes: string[]) => Promise<{ path: string; outsideFileGrant: string; expiresAt: number }>;
  stop: (options?: { exitProcess?: boolean }) => Promise<void>;
}

export interface DesktopUpdateInfo {
  available: boolean;
  currentVersion?: string;
  version?: string | null;
  body?: string | null;
  date?: string | null;
  installBlocked?: 'desktop-host';
}

export type ComputerRequest =
  | { type: 'stop'; sessionID: string }
  | { type: 'cancel'; sessionID: string; requestID: string }
  | { type: 'execute'; sessionID: string; messageID: string; directory: string; requestID: string; input: object };
export type ComputerResponse = { results: { action: string; text?: string; degraded?: boolean; effect?: string }[]; failedStep?: number; image?: { mimeType: string; dataBase64: string } };
export interface DesktopComputer {
  (request: { type: 'enabled' }): Promise<boolean | null>;
  (request: ComputerRequest): Promise<ComputerResponse | null>;
}

export interface DesktopUpdater {
  check: () => Promise<DesktopUpdateInfo>;
  install: () => Promise<DesktopUpdateInfo>;
  restart: () => Promise<void> | void;
}

export interface StartWebUiServerOptions {
  port?: number;
  host?: string;
  attachSignals?: boolean;
  exitOnShutdown?: boolean;
  uiPassword?: string | null;
  desktopUpdater?: DesktopUpdater;
  desktopComputer?: DesktopComputer | undefined;
  desktopSshForward?: (hostId: string) => Promise<number | null>;
  desktopClientToken?: string;
  /** App-owned built-in resources outside Electron's ASAR archive. */
  builtInExtensionsDir?: string;
}

export declare function startWebUiServer(
  options?: StartWebUiServerOptions
): Promise<WebUiServerController>;

export declare function gracefulShutdown(options?: { exitProcess?: boolean }): Promise<void>;
export declare function setupProxy(app: Express): void;
export declare function restartOpenCode(): Promise<void>;
export declare function parseArgs(argv?: string[]): {
  port: number;
  host?: string;
  uiPassword: string | null;
  tryCfTunnel: boolean;
  tunnelProvider?: string;
  tunnelMode?: string;
  tunnelConfigPath?: string | null;
  tunnelToken?: string;
  tunnelHostname?: string;
};
