#!/usr/bin/env node
import { mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { writeFile } from "node:fs/promises";
import { buildPiWorker } from "../../../scripts/build-desktop-pi.mjs";
import { stageBuiltinProviderConfig } from "../../../scripts/builtin-provider-config.mjs";
import { getTargetPlatform } from "./target-platform.mjs";

const desktopRoot = resolve(import.meta.dirname, "..");
const repoRoot = resolve(desktopRoot, "../..");
const platformKey = getTargetPlatform().key;
const glmDir = resolve(desktopRoot, "bundled-agents", platformKey, "glm");
const entry = "pi.cjs";

rmSync(glmDir, { recursive: true, force: true });
mkdirSync(glmDir, { recursive: true });
await buildPiWorker({ outfile: resolve(glmDir, entry) });
await stageBuiltinProviderConfig({
  env: process.env,
  repoRoot,
  targetPath: resolve(glmDir, "config/provider/ling-builtin.json"),
});
await writeFile(resolve(glmDir, "bundle.json"), JSON.stringify({ entry, platformKey }, null, 2) + "\n");
console.log(`[prepare:agent-bundle] built ${resolve(glmDir, entry)}`);
