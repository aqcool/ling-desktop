import { randomUUID } from "node:crypto";
import type { AuthInteraction } from "@earendil-works/pi-ai";
import type { PiLoginStatus } from "@ling/provider";

function webUrl(input: string) {
  if (!URL.canParse(input)) return;
  const url = new URL(input);
  if ((url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password)
    return url.href;
}

// Host 持有 Pi 的回调。每个提示只接受一次回答，浏览器自动完成后废弃仍在等待的手动码。
export function createPiLogin() {
  const controller = new AbortController();
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(10 * 60_000)]);
  const ready = Promise.withResolvers<PiLoginStatus>();
  const finished = Promise.withResolvers<PiLoginStatus>();
  let status: PiLoginStatus = { status: "waiting", mode: "progress" };
  let pending: ReturnType<typeof Promise.withResolvers<string>> | undefined;
  function publish(next: PiLoginStatus) {
    status = next;
    ready.resolve(next);
  }
  const interaction: AuthInteraction = {
    signal,
    notify(event) {
      if (signal.aborted || status.status !== "waiting") return;
      if (event.type === "auth_url")
        publish({
          ...status,
          mode: "browser",
          verificationUrl: webUrl(event.url),
          message: event.instructions,
          userCode: undefined,
        });
      else if (event.type === "device_code")
        publish({
          ...status,
          mode: "device",
          verificationUrl: webUrl(event.verificationUri),
          userCode: event.userCode,
        });
      else
        publish({
          ...status,
          message: event.message,
          ...(event.type === "info"
            ? { links: event.links?.filter((link) => webUrl(link.url)) }
            : {}),
        });
    },
    async prompt(question) {
      const abort = question.signal ? AbortSignal.any([signal, question.signal]) : signal;
      abort.throwIfAborted();
      if (status.status !== "waiting" || pending) throw new Error("Unexpected Pi login prompt");
      const current = Promise.withResolvers<string>();
      pending = current;
      const cancel = () => current.reject(new Error("Pi prompt cancelled"));
      abort.addEventListener("abort", cancel, { once: true });
      const id = randomUUID();
      publish({
        ...status,
        mode: "prompt",
        prompt: {
          id,
          type: question.type,
          message: question.message,
          ...(question.type === "select"
            ? {
                options: question.options.map(({ id, label, description }) => ({
                  id,
                  label,
                  description,
                })),
              }
            : { placeholder: question.placeholder }),
        },
      });
      try {
        return await current.promise;
      } finally {
        abort.removeEventListener("abort", cancel);
        if (current === pending) {
          pending = undefined;
          if (status.status === "waiting") status = { status: "waiting", mode: "progress" };
        }
      }
    },
  };
  return {
    status: () => status,
    done: finished.promise,
    start(run: (interaction: AuthInteraction) => Promise<unknown>) {
      void (async () => {
        try {
          await run(interaction);
          publish({ status: "signed-in" });
        } catch {
          // SDK 失败信息可能含换票响应正文，不能透传到界面或日志。
          publish(
            controller.signal.aborted
              ? { status: "signed-out" }
              : { status: "failed", message: signal.aborted ? "timeout" : "failed" },
          );
        } finally {
          controller.abort();
          finished.resolve(status);
        }
      })();
      return ready.promise;
    },
    answer(id: string, value: string) {
      const prompt = status.status === "waiting" ? status.prompt : undefined;
      if (
        !pending ||
        !prompt ||
        id !== prompt.id ||
        typeof value !== "string" ||
        value.length > 32768 ||
        signal.aborted
      )
        throw new Error("Expired Pi login prompt");
      if (prompt.type === "select" && !prompt.options?.some((option) => option.id === value))
        throw new Error("Unknown Pi login option");
      const current = pending;
      pending = undefined;
      status = { status: "waiting", mode: "progress" };
      current.resolve(value);
      return status;
    },
    cancel() {
      controller.abort();
    },
  };
}
