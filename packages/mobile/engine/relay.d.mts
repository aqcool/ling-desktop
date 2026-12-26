import type { IncomingMessage, RequestListener } from 'node:http';

type RelayClient = {
  fetch(url: URL, init: {
    method: string;
    headers: Record<string, string>;
    signal: AbortSignal;
    body: IncomingMessage | null;
  }): Response | Promise<Response>;
  close(): void;
  retry?(): void;
};

type CreateClient = () => RelayClient;

export function startRelayBridge(
  open: (candidate: unknown) => CreateClient | Promise<CreateClient>,
  serveSessionRequest?: RequestListener
): Promise<{ url: string; secret: string; stop(): void }>;
