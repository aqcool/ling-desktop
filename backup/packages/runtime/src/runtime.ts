import type { ModelRelayPort, PiHistoryTurn } from "@ling/contracts";
import { createHash } from "node:crypto";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import type { DesktopSession, PiTurnCommit } from "./contract.js";
import { rememberCommittedTurn } from "./memory.js";
import { desktopSettings } from "./resources.js";
import { openPiSession, type PiEndpoint, type PiSubscription } from "./session.js";

type Input = Parameters<DesktopSession>[0];
type Session = Awaited<ReturnType<typeof openPiSession>>;
type Publish = (
  entries: string,
  expectedBranch?: string,
  turn?: PiHistoryTurn,
) => Promise<string | undefined>;

interface Binding {
  key: string;
  session: Session;
  branch?: string;
  committed: boolean;
}

const digest = (value: string) => createHash("sha256").update(value).digest("hex");

// 一个工作区应用已经拥有一个会话租约。避免在进程级 Map 中按裸 sessionId 复用其他窗口的授权。
export function createPiRuntime(publish: Publish) {
  let live: Binding | undefined;
  let closing: Promise<void> | undefined;
  let busy: Promise<unknown> | undefined;

  async function release(reason: "quit" | "reload") {
    const binding = live;
    live = undefined;
    if (!binding) return;
    const tail = await binding.session.close(reason);
    // 切换时新分支已读取，不能把旧扩展的退出消息写到新输入之后。
    if (reason === "quit" && binding.committed && binding.branch && tail)
      await publish(tail, binding.branch);
  }

  async function execute(
    input: Input,
    endpoint: PiEndpoint,
    persisted: string,
    subscription?: PiSubscription,
    agentDir = getAgentDir(),
    accessKind = "api-key",
    modelRelay?: ModelRelayPort,
  ): Promise<PiTurnCommit> {
    input.signal.throwIfAborted();
    const { settings, revision, hooks } = await desktopSettings(
      input.cwd,
      agentDir,
      input.readOnly || !!input.sandbox,
      !!input.child,
    );
    const { providerId, modelId, properties, optionSpecs } = input.model;
    const key = digest(
      JSON.stringify([
        input.sessionId,
        input.cwd,
        agentDir,
        revision,
        input.readOnly,
        input.sandbox,
        input.delegation?.agents,
        input.child,
        Boolean(input.webSearchEnabled),
        Boolean(input.browserControl),
        Boolean(input.workspaceTools),
        providerId,
        modelId,
        properties,
        optionSpecs.maxOutputTokens.max,
        endpoint.piManaged,
        endpoint.type,
        endpoint.baseUrl,
        accessKind,
        subscription?.id,
        input.compactWindow,
        input.compactReserve,
      ]),
    );
    const branch = digest(persisted);
    if (!live?.committed || live.key !== key || live.branch !== branch) {
      await release("reload");
      input.signal.throwIfAborted();
      const session = await openPiSession(
        input,
        endpoint,
        persisted,
        subscription,
        agentDir,
        settings,
        hooks,
        modelRelay,
      );
      live = { key, session, committed: false };
    }
    const binding = live;
    binding.committed = false;
    try {
      const entries = await binding.session.run(input);
      input.signal.throwIfAborted();
      let commit: Promise<void> | undefined;
      return {
        commit() {
          if (commit) return commit;
          if (closing || binding !== live) throw new Error("Stale Pi turn");
          commit = exclusive(async () => {
            input.signal.throwIfAborted();
            binding.branch = await publish(
              entries,
              branch,
              input.compact ? { compact: true } : { inputId: input.userMessageId },
            );
            binding.committed = true;
            await rememberCommittedTurn(agentDir, input);
          });
          return commit;
        },
      };
    } catch (error) {
      await release("reload");
      throw error;
    }
  }

  function exclusive<T>(operation: () => Promise<T>): Promise<T> {
    if (closing || busy) throw new Error("Pi runtime closed or busy");
    const result = operation().finally(() => {
      busy = undefined;
    });
    busy = result;
    return result;
  }

  return {
    extensions: () => live?.session.extensions() ?? [],
    run: (...args: Parameters<typeof execute>) => exclusive(() => execute(...args)),
    close() {
      return (closing ??= (async () => {
        await busy?.catch(() => undefined);
        await release("quit");
      })());
    },
  };
}
