import type {
  BrowserControlPort,
  DesktopPiStream,
  MessageId,
  Model,
  ModelInputMessage,
  ModelMessageContent,
  ModelToolContract,
} from "@ling/contracts";

export interface DelegatedResult {
  agent: string;
  childSessionId: string;
  taskId: string;
  task: string;
  status: "completed" | "failed" | "stopped";
  result: string;
  startedAt: number;
  endedAt: number;
}
export interface DesktopDelegation {
  agents: readonly Readonly<import("@ling/shared").AgentProfile>[];
  run: (
    agent: DesktopDelegation["agents"][number],
    task: string,
    parentToolCallId: string,
    signal?: AbortSignal,
    description?: string,
  ) => Promise<DelegatedResult>;
}
interface DesktopToolResult {
  toolCallId: string;
  toolName: string;
  success: boolean;
  output: string;
  modelContent: ModelMessageContent;
  startedAt: Date;
  completedAt: Date;
  durationMs: number;
  error?: { type: string; message: string };
}

export interface DesktopPiCompaction {
  request(
    messages: ModelInputMessage[],
    stream: DesktopPiStream,
    signal: AbortSignal,
  ): Promise<void>;
  started(reason: "manual" | "threshold" | "overflow"): Promise<void>;
  ended(
    result:
      | { status: "failed" | "cancelled" | "skipped" }
      | {
          status: "completed";
          summary: string;
          tokensBefore: number;
          tokensAfter?: number;
          firstKeptMessageId?: MessageId;
        },
  ): Promise<void>;
}

export interface DesktopPiContextWindow {
  contextWindow: number;
  autoCompactThresholdTokens: number | null;
}

/** Commit only after desktop projection and stable fork anchors have been persisted. */
export interface PiTurnCommit {
  commit(): Promise<void>;
}

export type DesktopSession = (
  input: {
    cwd: string;
    sessionId: string;
    turnId?: string;
    model: Model;
    signal: AbortSignal;
    readOnly: boolean;
    webSearchEnabled?: boolean;
    webSearch?: import("@ling/shared").PiWebSearchConfig;
    sandbox?: import("@ling/shared").PiSecurity["sandbox"];
    permissionMode?: "build" | "guarded" | "yolo";
    memory?: {
      path: string;
      identity?: string;
      capture: boolean;
      enabled: () => Promise<boolean>;
      warn: (action: "save" | "recall") => void;
    };
    workspaceTools?: import("@ling/shared").PiWorkspaceTools;
    delegation?: DesktopDelegation;
    child?: { prompt: string; tools: string[] };
    browserControl?: BrowserControlPort;
    compactWindow?: number;
    compactReserve?: number;
    compaction: DesktopPiCompaction;
    onRetry?: (event: { attempt: number; maxAttempts: number; delayMs: number }) => Promise<void>;
  } & (
    | {
        compact: true;
        instructions?: string;
      }
    | {
        compact?: false;
        userMessageId: MessageId;
        prompt: string;
        inputContext: ModelInputMessage[];
        projectRequest: (
          messages: ModelInputMessage[],
          tools: ModelToolContract[],
          stream: DesktopPiStream,
          context: DesktopPiContextWindow,
        ) => Promise<MessageId>;
        takeSteering: () => ModelInputMessage[];
        canUseTool: (name: string) => boolean;
        confirm: (
          id: string,
          name: string,
          args: unknown,
          reason: string,
          signal: AbortSignal,
          onSessionAllow?: () => void,
        ) => Promise<boolean>;
        settle: (results: DesktopToolResult[]) => Promise<void>;
      }
  ),
) => Promise<PiTurnCommit>;
