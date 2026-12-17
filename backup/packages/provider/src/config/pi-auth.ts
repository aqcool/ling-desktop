export interface PiLoginPrompt {
  readonly id: string;
  readonly message: string;
  readonly type: "select" | "text" | "secret" | "manual_code";
  readonly placeholder?: string;
  readonly options?: readonly { id: string; label: string; description?: string }[];
}
export type PiLoginStatus =
  | { status: "signed-out" }
  | { status: "signed-in" }
  | { status: "failed"; message: "timeout" | "failed" }
  | {
      status: "waiting";
      mode: "browser" | "device" | "prompt" | "progress";
      verificationUrl?: string;
      userCode?: string;
      message?: string;
      links?: readonly { url: string; label?: string }[];
      prompt?: PiLoginPrompt;
    };
