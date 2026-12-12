import type { Event, IDisposable } from "@ling/rpc";
import type { LingProtocolMessage } from "@ling/shared";

export type LingProtocolTransportKind = "stdio" | "websocket" | "memory";

export interface LingProtocolTransportClosedEvent {
  code?: number | null;
  signal?: NodeJS.Signals | null;
  reason?: string;
}

export interface LingProtocolTransport extends IDisposable {
  readonly kind: LingProtocolTransportKind;
  readonly onMessage: Event<LingProtocolMessage>;
  readonly onClose: Event<LingProtocolTransportClosedEvent>;
  send(message: LingProtocolMessage): Promise<void>;
  disposeAndWait?(options?: { deadlineAtMs?: number }): Promise<void>;
}
