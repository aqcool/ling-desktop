import { AsyncLocalStorage } from "node:async_hooks";
import type {
  ExtensionRunner,
  ExtensionUIContext,
  ExtensionUIDialogOptions,
  ToolCallEvent,
} from "@earendil-works/pi-coding-agent";
import type { DesktopSession } from "./contract.js";

type DesktopTurn = Extract<Parameters<DesktopSession>[0], { prompt: string }>;

export function desktopDialogs(
  runner: ExtensionRunner,
  current: () => DesktopTurn | undefined,
): ExtensionUIContext {
  // Pi 的 UI 回调没有工具 ID。并行和嵌套调用必须各自绑定原始参数，不能共享最近一次调用。
  const calls = new AsyncLocalStorage<ToolCallEvent>();
  const emit = runner.emitToolCall.bind(runner);
  runner.emitToolCall = (event) => calls.run(event, () => emit(event));
  const confirm = async (title: string, message: string, opts?: ExtensionUIDialogOptions) => {
    const call = calls.getStore();
    const input = current();
    if (!call || !input) return false;
    const signals = [input.signal];
    if (opts?.signal) signals.push(opts.signal);
    if (opts?.timeout !== undefined) signals.push(AbortSignal.timeout(opts.timeout));
    const signal = AbortSignal.any(signals);
    return input.confirm(
      call.toolCallId,
      call.toolName,
      call.input,
      [title, message].filter(Boolean).join("\n"),
      signal,
    );
  };
  return {
    ...runner.getUIContext(),
    confirm,
    async select(title: string, options: string[], opts?: ExtensionUIDialogOptions) {
      if (options.length !== 2) return undefined;
      const yes = options.find((o) => /^(yes|allow|是|允许)$/i.test(o));
      const no = options.find((o) => /^(no|deny|否|拒绝)$/i.test(o));
      if (!yes || !no) return undefined;
      return (await confirm(title, "", opts)) ? yes : no;
    },
  };
}
