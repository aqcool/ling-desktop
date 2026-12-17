import { homedir } from "node:os";
import { join } from "node:path";
import {
  PERSONAL_PROVIDER_CONFIG_FILE_NAME,
  LING_PERSONAL_PROVIDER_CONFIG_FILE_ENV,
} from "@ling/provider-node";

export async function prepareCliProviderRuntimeEnv(options: {
  readonly argv: readonly string[];
  readonly env: NodeJS.ProcessEnv;
  readonly dataBaseDir?: string;
  readonly entrypoint?: string;
}): Promise<Record<string, string>> {
  if (!requiresProviderRuntime(options.argv)) return {};
  const root = options.dataBaseDir ?? (options.env.LING_DATA_BASE_DIR?.trim() || homedir());
  return {
    [LING_PERSONAL_PROVIDER_CONFIG_FILE_ENV]:
      options.env[LING_PERSONAL_PROVIDER_CONFIG_FILE_ENV]?.trim() ||
      join(root, ".ling", "v2", PERSONAL_PROVIDER_CONFIG_FILE_NAME),
  };
}

function requiresProviderRuntime(argv: readonly string[]): boolean {
  if (argv.some((arg) => arg === "--help" || arg === "-h" || arg === "--version" || arg === "-v")) {
    return false;
  }
  if (
    argv.some(
      (arg) =>
        arg === "--prompt" ||
        arg.startsWith("--prompt=") ||
        arg === "--target" ||
        arg.startsWith("--target="),
    )
  ) {
    return true;
  }

  const command = argv[0];
  if (command === undefined || command.startsWith("-")) return true;
  return command === "tui" || command === "app-server" || command === "agent-server";
}
