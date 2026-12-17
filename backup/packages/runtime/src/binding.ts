import type { ModelRelayPort, SessionId, SessionStorePort } from "@ling/contracts";
import type { PiSubscriptionOptions } from "@ling/provider-node/pi-auth";
import type { DesktopSession } from "./contract.js";
import { createPiRuntime } from "./runtime.js";
import { apis, type PiEndpoint } from "./session.js";

interface BindingOptions {
  id: SessionId;
  workspaceTools?: import("@ling/shared").PiWorkspaceTools;
  store: Pick<SessionStorePort, "preparePiHistory" | "flushPiHistory">;
  getProvider(id: string):
    | {
        api: PiEndpoint;
        access:
          | { type: "subscription-oauth"; vendor: PiSubscriptionOptions["vendor"] }
          | { type: "api-key"; piManaged?: boolean };
      }
    | undefined;
  agentDir?: string;
  credentials?: PiSubscriptionOptions["storage"];
  lockDirectory(): string;
  createFetch(): PiSubscriptionOptions["fetch"];
  modelRelay?: ModelRelayPort;
}

export function createDesktopPiBinding(options: BindingOptions) {
  const { id, store } = options;
  const runtime = createPiRuntime(store.flushPiHistory.bind(store, id));
  const run: DesktopSession = async (input) => {
    if (input.sessionId !== id) throw new Error("Pi session identity mismatch");
    input.signal.throwIfAborted();
    if (
      options.workspaceTools &&
      !input.child &&
      !input.readOnly &&
      !input.sandbox &&
      !input.compact
    )
      input = { ...input, workspaceTools: options.workspaceTools };
    const provider = options.getProvider(input.model.providerId);
    if (!provider) throw new Error("Desktop model provider unavailable");
    const { api, access } = provider;
    const persisted = await store.preparePiHistory(
      id,
      input.compact ? undefined : input.userMessageId,
      apis[api.type],
    );
    input.signal.throwIfAborted();
    const agentDir =
      options.agentDir && options.agentDir !== process.env.PI_CODING_AGENT_DIR
        ? options.agentDir
        : undefined;
    if (access.type !== "subscription-oauth")
      return runtime.run(
        input,
        { ...api, piManaged: access.piManaged },
        persisted,
        undefined,
        agentDir,
        access.type,
        options.modelRelay,
      );
    if (!options.credentials) throw new Error("Desktop credential bridge unavailable");
    const { createPiSubscription } = await import("@ling/provider-node/pi-auth");
    const subscription = createPiSubscription({
      providerId: input.model.providerId,
      vendor: access.vendor,
      storage: options.credentials,
      lockDirectory: options.lockDirectory(),
      fetch: options.createFetch(),
    });
    return runtime.run(
      input,
      api,
      persisted,
      subscription,
      agentDir,
      access.vendor,
      options.modelRelay,
    );
  };
  return { run, close: runtime.close, extensions: runtime.extensions };
}
