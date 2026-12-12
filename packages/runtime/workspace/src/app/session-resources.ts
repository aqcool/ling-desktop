import { type Logger } from "@ling/contracts";

interface SessionResourceCloseInput {
  beginShutdown: () => void;
  closeBrowserSession: () => Promise<void>;
  closeExecution?: () => Promise<void> | void;
  closeMcp?: () => Promise<void> | void;
  closeNodeReplBrowserBroker?: () => Promise<void> | void;
  closeSkillCatalog?: () => void;
  closeSessionStore?: () => void;
  logger: Logger;
}

/** 慢关闭只提供诊断；不能用超时结果替代资源的真实完成。 */
export async function closeNamedResources(
  resources: Array<[string, (() => Promise<void> | void) | undefined]>,
  logger: Logger,
): Promise<PromiseSettledResult<void>[]> {
  const pending = new Set(resources.filter(([, close]) => close).map(([name]) => name));
  const slow = setTimeout(() => {
    if (pending.size)
      logger.warn("Session resources are still closing", {
        event: "session.resource_close.slow",
        pendingResources: [...pending],
        elapsedMs: 30_000,
      });
  }, 30_000);
  slow.unref();
  try {
    return await Promise.allSettled(
      resources.flatMap(([name, close]) =>
        close
          ? [
              Promise.resolve()
                .then(close)
                .catch((cause: unknown) => {
                  logger.warn("Session resource close failed", {
                    event: "session.resource_close.failed",
                    resource: name,
                    error: cause instanceof Error ? cause.message : String(cause),
                  });
                  throw new Error(
                    `${name}: ${cause instanceof Error ? cause.message : String(cause)}`,
                    { cause },
                  );
                })
                .finally(() => pending.delete(name)),
            ]
          : [],
      ),
    );
  } finally {
    clearTimeout(slow);
  }
}

export async function closeSessionResources(input: SessionResourceCloseInput): Promise<void> {
  const errors: unknown[] = [];
  try {
    // 第一拍先关闭 runtime admission；后续 execution cancel 只能收口状态，不能再唤醒模型。
    input.beginShutdown();
  } catch (error) {
    errors.push(error);
    input.logger.warn("Failed to begin runtime shutdown", {
      error: error instanceof Error ? error.message : String(error),
      event: "session.shutdown_admission.failed",
    });
  }

  const resources: Array<[name: string, close: (() => Promise<void> | void) | undefined]> = [
    ["browser_session", input.closeBrowserSession],
    ["execution", input.closeExecution],
    ["mcp", input.closeMcp],
    ["node_repl_browser_broker", input.closeNodeReplBrowserBroker],
    ["skill_catalog", input.closeSkillCatalog],
  ];

  // 独立资源并行释放；外部超时不能让仍在收尾的借用者碰到已关闭的 store。
  const completion = (async () => {
    const results = await closeNamedResources(resources, input.logger);
    for (const result of results) if (result.status === "rejected") errors.push(result.reason);
    try {
      input.closeSessionStore?.();
    } catch (error) {
      errors.push(error);
    }
    if (errors.length)
      throw new AggregateError(
        errors,
        `Session resources could not be safely released: ${errors.map((error) => (error instanceof Error ? error.message : String(error))).join("; ")}`,
      );
  })();
  return completion;
}
