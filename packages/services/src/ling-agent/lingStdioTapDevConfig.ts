import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { LingStdioTapDevState } from "@ling/shared";
import { getAppConfigDir } from "#src/paths.js";
import { isEffectiveDevelopmentNodeEnv } from "#src/runtime-tools/nodeEnv.js";

interface LingStdioTapStateFile {
  enabled?: boolean;
}

export function isLingStdioTapDevVisible(): boolean {
  return isEffectiveDevelopmentNodeEnv();
}

export function getLingStdioTapDevDir(): string {
  return join(getAppConfigDir(), "dev");
}

export function getLingStdioTapDevLogDir(): string {
  return join(getLingStdioTapDevDir(), "stdio-traffic");
}

export function getLingStdioTapDevStatePath(): string {
  return join(getLingStdioTapDevDir(), "ling-stdio-tap.json");
}

function readStateFile(path: string): LingStdioTapStateFile {
  if (!existsSync(path)) {
    return {};
  }

  try {
    const parsed = JSON.parse(readFileSync(path, "utf-8")) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as LingStdioTapStateFile) : {};
  } catch {
    return {};
  }
}

export function readLingStdioTapDevState(): LingStdioTapDevState {
  const visible = isLingStdioTapDevVisible();
  const statePath = getLingStdioTapDevStatePath();
  const fileState = readStateFile(statePath);
  return {
    enabled: visible && fileState.enabled === true,
    visible,
    logDir: getLingStdioTapDevLogDir(),
    statePath,
  };
}

export function setLingStdioTapDevEnabled(enabled: boolean): LingStdioTapDevState {
  const visible = isLingStdioTapDevVisible();
  const statePath = getLingStdioTapDevStatePath();
  mkdirSync(getLingStdioTapDevDir(), { recursive: true });
  writeFileSync(
    statePath,
    `${JSON.stringify(
      {
        // 开发态 stdio 抓包是高频原始协议帧，只能通过显式开关写旁路文件，避免误进生产日志。
        enabled: visible && enabled,
        updatedAt: new Date().toISOString(),
      },
      null,
      2,
    )}\n`,
  );
  return readLingStdioTapDevState();
}
