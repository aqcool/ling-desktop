import type {
  DesktopPiStream,
  MessageId,
  Model,
  ModelInputMessage,
  ModelMessageContent,
  ModelToolContract,
} from "@zcode/contracts";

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
  completed(result: {
    reason: "manual" | "threshold" | "overflow";
    summary: string;
    tokensBefore: number;
    tokensAfter?: number;
    firstKeptMessageId?: MessageId;
  }): Promise<void>;
}

export type DesktopSession = (
  input: {
    cwd: string;
    sessionId: string;
    history: ModelInputMessage[];
    model: Model;
    signal: AbortSignal;
    readOnly: boolean;
    compactWindow?: number;
    compactReserve?: number;
    compaction: DesktopPiCompaction;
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
          autoCompactThresholdTokens: number | null,
        ) => Promise<MessageId>;
        takeSteering: () => ModelInputMessage[];
        canUseTool: (name: string) => boolean;
        confirm: (
          id: string,
          name: string,
          args: unknown,
          reason: string,
          signal: AbortSignal,
        ) => Promise<boolean>;
        settle: (results: DesktopToolResult[]) => Promise<void>;
      }
  ),
) => Promise<string | undefined>;
