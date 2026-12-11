import { resolve } from "node:path";
import { runCommand } from "./spawn-command.mjs";

const cwd = resolve(import.meta.dirname, "..");
for (const name of [
  "shared-types",
  "contracts",
  "i18n",
  "adapters",
  "session-runtime",
  "workspace-runtime",
  "cli",
]) {
  runCommand("pnpm", ["--filter", "@zcode/" + name, "build"], { cwd, stdio: "inherit" });
}
runCommand(
  process.execPath,
  ["apps/desktop/scripts/prepare-agent-node-bundle.mjs", "--plugins-only"],
  { cwd, stdio: "inherit" },
);
