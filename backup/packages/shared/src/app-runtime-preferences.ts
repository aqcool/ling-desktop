import { z } from "zod";

export const appToolSearchModeSchema = z.enum(["auto", "local", "off"]);
export type AppToolSearchMode = z.infer<typeof appToolSearchModeSchema>;
/**
 * App 设置缺省的 ToolSearch 模式：设置 schema、Host 偏好响应与设置页初始显示都读这一处。
 * 独立 CLI 不读 App 设置，默认值另行定义；旧 Host 协议响应缺字段时仍按 off 解析。
 */
export const DEFAULT_APP_TOOL_SEARCH_MODE: AppToolSearchMode = "off";

export const APP_RUNTIME_PREFERENCES_CHANGED_BROADCAST_CHANNEL = "settings:app-runtime-preferences";
export const ASK_USER_QUESTION_E2E_CLOCK_SCALE_ENV = "LING_E2E_ASK_USER_QUESTION_CLOCK_SCALE";

export const appRuntimePreferencesChangedBroadcastPayloadSchema = z
  .object({
    askUserQuestionAutoResolutionEnabled: z.boolean(),
    modelIoFullRetentionEnabled: z.boolean().default(false),
  })
  .strict();

export type AppRuntimePreferencesChangedBroadcastPayload = z.infer<
  typeof appRuntimePreferencesChangedBroadcastPayloadSchema
>;

// 设置页检查与真正执行必须使用同一组可信路径，避免桌面启动环境与用户登录 Shell 不同。
export function piSandboxEnvironment(
  platform: string,
  env: Record<string, string | undefined>,
): Record<string, string | undefined> {
  if (platform === "win32") {
    const {
      SystemRoot = "C:\\Windows",
      SystemDrive = "C:",
      USERPROFILE,
      LOCALAPPDATA,
      TEMP,
      TMP,
      ProgramFiles = "C:\\Program Files",
    } = env;
    const system = SystemRoot + "\\System32";
    return {
      SystemRoot,
      SystemDrive,
      WINDIR: SystemRoot,
      USERPROFILE,
      LOCALAPPDATA,
      TEMP,
      TMP,
      ProgramFiles,
      ComSpec: system + "\\cmd.exe",
      PATH: [
        system,
        system + "\\WindowsPowerShell\\v1.0",
        ProgramFiles + "\\Git\\cmd",
        ProgramFiles + "\\nodejs",
      ].join(";"),
      ELECTRON_RUN_AS_NODE: "1",
    };
  }
  const { HOME, USER, LANG, TMPDIR } = env;
  return {
    HOME,
    USER,
    LANG,
    TMPDIR,
    PATH: "/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin:/usr/local/bin",
    ELECTRON_RUN_AS_NODE: "1",
  };
}

export const piSandboxIssuesSchema = z.array(
  z.enum([
    "platform",
    "runner",
    "shell",
    "seatbelt",
    "mxc",
    "rg",
    "bwrap",
    "socat",
    "seccomp",
    "isolation",
    "failed",
  ]),
);
export type PiSandboxIssue = z.infer<typeof piSandboxIssuesSchema>[number];

export const piSandboxSettingsSchema = z.object({
  enabled: z.boolean(),
  readOnly: z.boolean().optional(),
});
export type PiSandboxSettings = z.infer<typeof piSandboxSettingsSchema>;
export const piWebSearchConfigSchema = z.strictObject({
  strategy: z.enum(["auto", "model", "exa"]).default("auto"),
  exaApiKey: z
    .string()
    .regex(/^[!-~]{1,512}$/)
    .optional(),
});
export type PiWebSearchConfig = z.infer<typeof piWebSearchConfigSchema>;

export interface PiSecurity {
  permissionsEnabled: boolean;
  webSearchEnabled?: boolean;
  webSearch?: PiWebSearchConfig;
  sandbox?: { readOnly: boolean };
}
