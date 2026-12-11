import { takeCoverage } from "node:v8";

export async function flushE2ECoverage(): Promise<void> {
  if (process.env.ZCODE_E2E_COVERAGE !== "1" || !process.env.NODE_V8_COVERAGE?.trim()) {
    return;
  }
  try {
    // Agent shutdown 最终调用 process.exit，SIGTERM 路径不会可靠触发
    // NODE_V8_COVERAGE 的自动落盘；只在 E2E coverage 模式下显式刷新。
    takeCoverage();
    // takeCoverage 会把写盘交给 V8 后台任务；立即 process.exit 偶发只留下 readiness
    // marker。coverage 模式留出短暂落盘窗口，普通 CLI shutdown 不增加延迟。
    await new Promise<void>((resolve) => setTimeout(resolve, 500));
  } catch {
    // coverage 是诊断产物，写盘失败不能阻塞 CLI 的既有退出流程。
  }
}
