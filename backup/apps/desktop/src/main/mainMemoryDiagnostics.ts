import { createMemoryDiagnosticsRegistry, type MemoryDiagnosticsRegistry } from "@ling/shared";

/**
 * main 进程内存诊断计数器注册表。
 * `index.ts` 在实例化 TaskRealtimeBus / BroadcastHub / BrowserGuestManager 后注册 provider；
 */
export const mainMemoryDiagnosticsRegistry: MemoryDiagnosticsRegistry =
  createMemoryDiagnosticsRegistry();
