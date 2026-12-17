import type {
  ExtensionFactory,
  ExtensionEvent,
  ExtensionContext,
} from "@earendil-works/pi-coding-agent";
import type { PiHook } from "@ling/shared/pi-resources";

function matches(matcher: string | undefined, event: ExtensionEvent) {
  if (!matcher?.trim()) return true;
  const value =
    "toolName" in event
      ? event.toolName
      : event.type === "input"
        ? event.text
        : event.type === "before_agent_start" && "prompt" in event
          ? event.prompt
          : event.type;
  const text = value.toLowerCase();
  return matcher
    .toLowerCase()
    .split(/[,|]/)
    .some((part) => {
      const pattern = part.trim();
      return (
        pattern === "*" ||
        (pattern !== "" && ("toolName" in event ? text === pattern : text.includes(pattern)))
      );
    });
}

export function desktopHooks(
  hooks: PiHook[],
  signal: () => AbortSignal | undefined,
): ExtensionFactory {
  return (pi) => {
    const lifetime = new AbortController();
    const background = new Set<Promise<void>>();
    async function run(event: ExtensionEvent, ctx: ExtensionContext) {
      for (const hook of hooks) {
        if (hook.event !== event.type || !matches(hook.matcher, event)) continue;
        const windows = process.platform === "win32";
        const shell = typeof hook.shell === "string" ? hook.shell : windows ? "cmd.exe" : "/bin/sh";
        const processMode = hook.type === "process";
        const detached = hook.async && event.type !== "session_shutdown";
        const invoke = async () => {
          if (hook.statusMessage) ctx.ui.setStatus(hook.id, hook.statusMessage);
          try {
            const args = processMode
              ? (hook.args ?? []).map((arg) =>
                  arg === "$EVENT" ? JSON.stringify({ event, custom: hook.custom }) : arg,
                )
              : windows && /(?:^|[\\/])cmd(?:\.exe)?$/i.test(shell)
                ? ["/d", "/s", "/c", hook.command]
                : ["-c", hook.command];
            const result = await pi.exec(processMode ? hook.command : shell, args, {
              signal: detached
                ? lifetime.signal
                : event.type === "session_shutdown"
                  ? undefined
                  : signal(),
              timeout: (hook.timeout ?? 60) * 1000,
              maxBuffer: 1024 * 1024,
            });
            if (result.code !== 0 || result.killed)
              throw new Error("Pi hook failed: " + hook.event);
          } finally {
            if (hook.statusMessage) ctx.ui.setStatus(hook.id, undefined);
          }
        };
        if (detached) {
          const job = invoke()
            .catch(() => {
              if (!lifetime.signal.aborted) ctx.ui.notify("Pi hook failed: " + hook.event, "error");
            })
            .finally(() => background.delete(job));
          background.add(job);
        } else {
          await invoke();
        }
      }
    }
    pi.on("session_start", run);
    pi.on("input", run);
    pi.on("before_agent_start", run);
    pi.on("tool_call", async (event, ctx) => {
      try {
        await run(event, ctx);
      } catch {
        // Pi 对扩展异常只做通知，拦截工具必须显式返回 block。
        return { block: true, reason: "Blocked by Pi tool_call hook" };
      }
    });
    pi.on("tool_result", run);
    pi.on("tool_execution_end", run);
    pi.on("agent_end", run);
    pi.on("session_shutdown", async (event, ctx) => {
      lifetime.abort();
      await Promise.allSettled(background);
      await run(event, ctx);
    });
  };
}
