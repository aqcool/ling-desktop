#!/usr/bin/env node
import { mkdir, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { buildPiWorker, buildSandboxRunner } from "../../../scripts/build-desktop-pi.mjs";
import { getTargetPlatform } from "./target-platform.mjs";

const platformKey = getTargetPlatform().key;
const entry = "pi.cjs";

export async function prepareAgentBundle(piDir) {
  await mkdir(piDir, { recursive: true });
  await buildPiWorker({ outfile: resolve(piDir, entry) });
  await buildSandboxRunner({ ...getTargetPlatform(), outfile: resolve(piDir, "pi-sandbox.cjs") });
  await writeFile(
    resolve(piDir, "bundle.json"),
    JSON.stringify({ entry, platformKey }, null, 2) + "\n",
  );
}

if (import.meta.main) {
  const piDir = resolve(import.meta.dirname, "../bundled-agents", platformKey, "pi");
  await rm(piDir, { recursive: true, force: true });
  await prepareAgentBundle(piDir);
  console.log(`[prepare:agent-bundle] built ${resolve(piDir, entry)}`);
}
