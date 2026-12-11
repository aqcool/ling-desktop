import {
  piFinish,
  desktopModelEvent,
  assistant,
  transcript,
  endpoint,
  cost,
} from "@zcode/adapters/pi-messages";
import { desktopEntries, projectPiMessages } from "./context.js";
import { desktopDialogs } from "./dialogs.js";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import {
  createAssistantMessageEventStream,
  getCurrentTools,
  isContextOverflow,
  InMemoryCredentialStore,
  type Api,
  type Model,
  type AssistantMessage,
  type StreamFunction,
} from "@earendil-works/pi-ai";
import { getApiProvider } from "@earendil-works/pi-ai/compat";
import {
  createAgentSession,
  getAgentDir,
  ProjectTrustStore,
  CONFIG_DIR_NAME,
  DefaultResourceLoader,
  ModelRuntime,
  SessionManager,
  parseSessionEntries,
  SettingsManager,
} from "@earendil-works/pi-coding-agent";
import { setTimeout as delay } from "node:timers/promises";
import type {
  AuthorizeAccount,
  DesktopPiStream,
  MessageId,
  ModelRequestAuth,
} from "@zcode/contracts";
import type { DesktopSession } from "./contract.js";

type DesktopInput = Parameters<DesktopSession>[0];
const planInstruction = "Plan mode: inspect the workspace and propose a plan. Do not make changes.";
const apis = {
  "anthropic-messages": "anthropic-messages",
  "openai-chat-completions": "openai-completions",
  "openai-responses": "openai-responses",
} as const;

const packageEntrySchema = z.union([
  z.string(),
  z.object({
    source: z.string(),
    extensions: z.array(z.string()).optional(),
    skills: z.array(z.string()).optional(),
    prompts: z.array(z.string()).optional(),
    themes: z.array(z.string()).optional(),
  }),
]);

const resourcePaths = z.object({
  packages: z.array(packageEntrySchema).optional(),
  extensions: z.array(z.string()).optional(),
  skills: z.array(z.string()).optional(),
  prompts: z.array(z.string()).optional(),
  themes: z.array(z.string()).optional(),
  compaction: z
    .object({
      enabled: z.boolean().optional(),
      reserveTokens: z.number().int().positive().optional(),
      keepRecentTokens: z.number().int().positive().optional(),
    })
    .optional(),
});

async function localPaths(dir: string) {
  try {
    const raw = await readFile(join(dir, "settings.json"), "utf8");
    return JSON.stringify(resourcePaths.parse(JSON.parse(raw.replace(/^\uFEFF/, ""))));
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return undefined;
    throw new Error("Invalid Pi resource settings");
  }
}

async function desktopSettings(cwd: string, agentDir: string) {
  const projectTrusted = new ProjectTrustStore(agentDir).get(cwd) === true;
  // 只读资源路径，避免加载扩展时顺带安装包或替换桌面已选定的模型、重试与压缩策略。
  const paths = {
    global: await localPaths(agentDir),
    project: projectTrusted ? await localPaths(join(cwd, CONFIG_DIR_NAME)) : undefined,
  };
  return SettingsManager.fromStorage(
    {
      withLock(scope, fn) {
        fn(paths[scope]);
      },
    },
    { projectTrusted },
  );
}

function validateTools(loader: DefaultResourceLoader) {
  const { extensions, errors } = loader.getExtensions();
  if (errors.length) throw new Error("Pi extension load failed: " + errors[0]!.path);
  const names = new Set(["read", "ls", "grep", "find", "bash", "edit", "write", "powershell"]);
  for (const extension of extensions) {
    for (const name of extension.commands.keys())
      if (name.startsWith("skill:")) throw new Error("Reserved Pi command name");
    for (const name of extension.tools.keys()) {
      if (!/^[a-zA-Z0-9_-]{1,64}$/.test(name)) throw new Error("Invalid Pi tool name");
      const key = name.toLowerCase();
      if (names.has(key)) throw new Error("Duplicate Pi tool: " + name);
      names.add(key);
    }
  }
}

export async function runDesktopSession(
  input: DesktopInput,
  config: { type: keyof typeof apis; baseUrl: string },
  persisted?: string,
  subscription?: ReturnType<typeof import("@zcode/provider-node/pi-auth").createPiSubscription>,
  agentDir = getAgentDir(),
) {
  const { cwd, signal, model } = input;
  signal.throwIfAborted();
  if (!config.type || !config.baseUrl) throw new Error("Desktop model endpoint unavailable");
  const api = apis[config.type];
  const native = getApiProvider(api);
  if (!native) throw new Error("Unsupported Pi model API");
  const configured: Model<Api> = {
    provider: "desktop-" + model.providerId,
    api,
    baseUrl: endpoint(api, config.baseUrl),
    id: model.modelId,
    name: model.displayName ?? model.modelId,
    input: model.properties.inputFormat.supportsImage ? ["text", "image"] : ["text"],
    contextWindow: Math.min(input.compactWindow ?? Infinity, model.properties.contextWindow),
    compat: { supportsMidConvoSystemMessages: model.properties.supportsMidConversationSystem },
    maxTokens: model.optionSpecs.maxOutputTokens.max,
    // 推理档位由已校验的供应商选项映射写入，避免 Pi 再注入默认档位。
    reasoning: false,
    cost,
  };
  const modelRuntime = await ModelRuntime.create({
    credentials: subscription?.credentials ?? new InMemoryCredentialStore(),
    modelsPath: null,
    refreshOnCreate: false,
  });
  // 智谱项目身份由 Host 校验。只在 Pi 请求鉴权时领取本次票据，保留签名和重试需要的范围。
  let accountSource: (() => Promise<ModelRequestAuth>) | undefined;
  let account: ModelRequestAuth | undefined;
  modelRuntime.registerNativeProvider({
    id: configured.provider,
    name: model.providerId,
    getModels: () => [configured],
    auth: subscription
      ? { oauth: subscription.oauth }
      : {
          apiKey: {
            name: "Desktop",
            // 会话预检时只确认凭据来源，实际令牌在每次准入后由本次绑定提供。
            check: async () => ({ type: "api_key", source: "desktop" }),
            async resolve({ credential }) {
              if (accountSource) account = await accountSource();
              if (account)
                return {
                  auth: { apiKey: account.apiKey, headers: account.headers },
                  source: "zhipu-account",
                };
              return { auth: { apiKey: credential?.key }, source: "desktop" };
            },
          },
        },
    stream: native.stream,
    streamSimple: native.streamSimple,
  });
  const selected = modelRuntime.getModel(configured.provider, configured.id);
  if (!selected || (subscription && subscription.id !== selected.provider))
    throw new Error("Pi model binding unavailable");
  let failure: unknown;
  let modelRequested = false;
  let isCompacting = false;
  let overflowError: unknown;
  let pendingAssistantId: MessageId | undefined;
  const nativeIds = new Map<string, MessageId>();
  const observedIds = new WeakMap<object, MessageId>();
  const traceRecord = z.object({
    native: z.string(),
    record: z.object({ info: z.object({ id: z.string() }) }),
  });

  const streamFunction: StreamFunction = (piModel, context, options) => {
    const signal = options?.signal ? AbortSignal.any([input.signal, options.signal]) : input.signal;
    const summary = isCompacting || input.compact;
    let overflow = false;
    if (!summary) modelRequested = true;
    const stream = createAssistantMessageEventStream();
    const partial = assistant(piModel);
    stream.push({ type: "start", partial });
    void (async () => {
      if (failure) throw failure;
      const tools = getCurrentTools(context.messages);
      let completed: AssistantMessage | undefined;
      const effective = context.messages;
      let authorizeAccount: AuthorizeAccount | undefined;
      const run: DesktopPiStream = async function* (plan) {
        const { maxTokens } = plan;

        while (true) {
          signal.throwIfAborted();
          const attempt = plan.attempt(signal);
          let committed = false;
          let wait: number;
          try {
            const request = await attempt.open(authorizeAccount);
            const { apiKey, headers, fetch } = request;
            const attemptSignal = attempt.signal;
            if (
              !subscription &&
              !apiKey &&
              !Object.entries(headers ?? {}).some(
                ([name, value]) =>
                  /^(authorization|x-api-key|cf-aig-authorization)$/i.test(name) && value.trim(),
              )
            )
              throw new Error("Desktop API key unavailable");
            const protocol = {
              anthropic: "anthropic-messages",
              openai: "openai-responses",
              "openai-compatible": "openai-completions",
            }[request.kind];
            if (api !== protocol) throw new Error("Desktop model protocol changed during the turn");
            const target = {
              ...selected,
              id: request.modelId,
              baseUrl: endpoint(api, request.baseUrl),
            };
            if (subscription) subscription.assertEndpoint(request.baseUrl);
            // 凭据来自同一次准入冻结的连接，禁止把可执行配置表达式当作密钥解析。
            if (!subscription && !account && apiKey)
              await modelRuntime.setRuntimeApiKey(selected.provider, apiKey, {
                signal: attemptSignal,
              });
            let transportError: unknown;
            if (failure) throw failure;
            const events = modelRuntime.streamSimple(
              target,
              { messages: effective, ...(effective[0]?.role === "system" ? {} : { tools }) },
              {
                headers: subscription
                  ? Object.fromEntries(
                      Object.entries(headers ?? {}).filter(
                        ([name]) => !/^(authorization|x-api-key|chatgpt-account-id)$/i.test(name),
                      ),
                    )
                  : headers,
                signal: attemptSignal,
                maxTokens,
                maxRetries: 0,
                // Pi 将传输错误归一为文字。保留原始错误供账号重验、限流和取消判定。
                async fetch(url, init) {
                  try {
                    const response = await fetch(url, init);
                    if (!response.ok)
                      transportError = Object.assign(new Error("Model HTTP " + response.status), {
                        responseStatus: response.status,
                        statusCode: response.status,
                        responseHeaders: Object.fromEntries(response.headers),
                      });
                    return response;
                  } catch (error) {
                    transportError = error;
                    throw error;
                  }
                },
                onResponse: options?.onResponse,
                onProviderStreamEvent: options?.onProviderStreamEvent,
                async onPayload(payload, model) {
                  if (
                    api === "openai-responses" &&
                    payload &&
                    typeof payload === "object" &&
                    "input" in payload &&
                    Array.isArray(payload.input)
                  ) {
                    if (request.chatGptSubscription || request.includeEncryptedReasoning)
                      Object.assign(payload, { include: ["reasoning.encrypted_content"] });
                    if (request.chatGptSubscription) {
                      const instructions = payload.input
                        .filter((m) => m.role === "system" || m.role === "developer")
                        .map((m) => m.content)
                        .join("\n\n");
                      Object.assign(payload, {
                        instructions,
                        input: payload.input.filter(
                          (m) => m.role !== "system" && m.role !== "developer",
                        ),
                      });
                    }
                  }
                  // 输出上限由桌面选项映射写入，避免兼容接口同时收到两套字段。
                  if (
                    api === "openai-completions" &&
                    payload &&
                    typeof payload === "object" &&
                    "max_completion_tokens" in payload
                  )
                    delete payload.max_completion_tokens;
                  const replacement = await options?.onPayload?.(payload, model);
                  if (failure) throw failure;
                  return replacement ?? payload;
                },
              },
            );
            const iterator = events[Symbol.asyncIterator]();
            while (true) {
              const next = await attempt.next(iterator);
              if (next.done) throw new Error("Pi model stream ended before completion");
              const event = next.value;
              if (event.type !== "start" && event.type !== "error") committed = true;
              // SDK 需要真实的流事件来驱动 message_update。终态等桌面投影提交成功后再交给 Pi。
              if (event.type !== "start" && event.type !== "done" && event.type !== "error")
                stream.push(event);
              switch (event.type) {
                default: {
                  const projected = desktopModelEvent(api, event);
                  if (projected) yield projected;
                  break;
                }
                case "error":
                  attemptSignal?.throwIfAborted();
                  // 仅保留 HTTP 状态会丢失供应商的超窗原因。由 Pi 识别后传递稳定错误码，避免透出响应正文。
                  if (isContextOverflow(event.error)) {
                    overflow = true;
                    throw Object.assign(transportError ?? new Error("Model context exceeded"), {
                      code: "context_length_exceeded",
                    });
                  }
                  throw (
                    transportError ??
                    new Error(event.error.errorMessage || "Pi model request failed")
                  );
                case "done": {
                  completed = event.message;
                  const finish = piFinish(event);
                  await attempt.complete(finish);
                  yield finish;
                  return;
                }
              }
            }
          } catch (error) {
            wait = await attempt.failed(error, committed);
          } finally {
            attempt.dispose();
          }
          if (wait) await delay(wait, undefined, { signal });
        }
      };
      if (!subscription)
        authorizeAccount = async (read) => {
          account = undefined;
          accountSource = read;
          try {
            await modelRuntime.getAuth(selected.provider, { signal });
            if (!account) throw new Error("Pi account authorization unavailable");
            return account;
          } catch (error) {
            // Pi 包装异常后会丢失项目凭据的网络错误码，恢复原始错误供现有重试策略识别。
            throw error instanceof Error && error.cause ? error.cause : error;
          } finally {
            accountSource = undefined;
          }
        };
      if (summary) {
        await input.compaction.request(projectPiMessages(effective), run, signal);
      } else if (!input.compact) {
        // Pi 以当前请求模型的有效窗口减去保留量判定压缩。UI 不能从供应商最大窗口猜出这条线。
        const compaction = settingsManager.getCompactionSettings(piModel);
        pendingAssistantId = await input.projectRequest(
          projectPiMessages(effective),
          tools.map(({ name, description, parameters }) => ({
            name,
            description,
            inputSchema: { ...parameters },
          })),
          run,
          compaction.enabled ? Math.max(0, piModel.contextWindow - compaction.reserveTokens) : null,
        );
        overflowError = undefined;
        enqueueSteering();
      }
      const message: AssistantMessage | undefined = completed;
      if (!message) throw new Error("Pi model stream did not complete");
      stream.push({
        type: "done",
        reason:
          message.stopReason === "toolUse"
            ? "toolUse"
            : message.stopReason === "length"
              ? "length"
              : "stop",
        message,
      });
    })().catch((error) => {
      if (overflow && !summary && !signal.aborted) overflowError = error;
      else failure = error;
      const reason = signal.aborted ? "aborted" : "error";
      stream.push({
        type: "error",
        reason,
        error: {
          ...partial,
          stopReason: reason,
          errorMessage: overflow ? "context length exceeded" : "Desktop model request failed",
        },
      });
    });
    return stream;
  };
  const sessionManager = SessionManager.inMemory(
    input.cwd,
    { id: input.sessionId },
    persisted ? parseSessionEntries(persisted) : undefined,
  );
  if (!persisted)
    for (const message of transcript(input.history, selected))
      sessionManager.appendMessage(message);
  const initialEntryCount = sessionManager.getEntries().length;
  for (const entry of sessionManager.getBranch()) {
    if (entry.type !== "custom" || entry.customType !== "zcode.message.v1") continue;
    const record = traceRecord.safeParse(entry.data);
    if (record.success) nativeIds.set(record.data.native, record.data.record.info.id as MessageId);
  }

  const settingsManager = await desktopSettings(cwd, agentDir);
  const started = new Map<string, Date>();
  const resourceLoader = new DefaultResourceLoader({
    cwd,
    agentDir,
    settingsManager,
    noExtensions: input.readOnly,
    // 在 Pi 构造基础提示时追加规划约束，避免启动钩子重新覆盖请求已投影的系统消息。
    appendSystemPromptOverride: input.readOnly ? (base) => [...base, planInstruction] : undefined,
    noThemes: true,
    extensionFactories: [
      (pi) => {
        pi.on("session_compact", async (event) => {
          const entry = event.compactionEntry;
          const retained = sessionManager
            .buildSessionProjection()
            .entries.filter(
              (projected) => projected.messages.length && projected.sourceEntry.type === "message",
            )
            .map((projected) => projected.sourceEntry);
          try {
            await input.compaction.completed({
              reason: event.reason,
              summary: entry.summary,
              tokensBefore: entry.tokensBefore,
              firstKeptMessageId: retained
                .map(
                  (entry) =>
                    nativeIds.get(entry.id) ??
                    (entry.type === "message" ? observedIds.get(entry.message) : undefined),
                )
                .find(Boolean),
            });
          } catch (error) {
            failure = error;
          }
        });
        pi.on("tool_call", (event) => {
          if (input.compact) return { block: true, reason: "Compaction does not use tools" };
          started.set(event.toolCallId, new Date());
          try {
            validateTools(resourceLoader);
            if (!failure && input.canUseTool(event.toolName)) return;
          } catch (error) {
            failure = error;
          }
          return { block: true, reason: "Tool unavailable in this turn" };
        });
        pi.on("turn_end", async (event) => {
          if (input.compact || !event.toolResults.length) return;
          try {
            await input.settle(
              event.toolResults.map((result) => {
                const completedAt = new Date();
                const startedAt = started.get(result.toolCallId) ?? completedAt;
                const output = result.content
                  .flatMap((block) => (block.type === "text" ? [block.text] : []))
                  .join("\n");
                return {
                  toolCallId: result.toolCallId,
                  toolName: result.toolName,
                  success: !result.isError,
                  output,
                  modelContent: result.content.some((block) => block.type === "image")
                    ? result.content.map((block) =>
                        block.type === "text"
                          ? { type: "text" as const, text: block.text }
                          : {
                              type: "image" as const,
                              mediaType: block.mimeType,
                              dataUrl: `data:${block.mimeType};base64,${block.data}`,
                            },
                      )
                    : output,
                  startedAt,
                  completedAt,
                  durationMs: completedAt.getTime() - startedAt.getTime(),
                  ...(result.isError ? { error: { type: "pi_tool_error", message: output } } : {}),
                };
              }),
            );
            enqueueSteering();
          } catch (error) {
            failure = error;
          }
        });
      },
    ],
  });
  await resourceLoader.reload();
  validateTools(resourceLoader);
  settingsManager.applyOverrides({
    ...(input.compactReserve === undefined
      ? {}
      : { compaction: { reserveTokens: input.compactReserve } }),
    retry: { enabled: false },
  });
  const { session } = await createAgentSession({
    cwd,
    agentDir,
    settingsManager,
    modelRuntime,
    model: selected,
    resourceLoader,
    sessionManager,
    tools: input.readOnly ? ["read", "ls", "grep", "find"] : ["+ls", "+grep", "+find"],
  });
  session.agent.streamFunction = streamFunction;
  const enqueueSteering = () => {
    if (input.compact) return;
    for (const message of transcript(
      input.takeSteering(),
      selected,
      model.properties.inputFormat,
    )) {
      if (message.role === "user") session.agent.steer(message);
      if (message.role === "system")
        session.agent.steer({
          role: "user",
          content: message.content,
          timestamp: message.timestamp,
        });
    }
  };
  const finishTurn = session.agent.finishTurn;
  let continuedLength = false;
  session.agent.finishTurn = async (turn, abortSignal) => {
    const decision = await finishTurn?.(turn, abortSignal);
    if (failure || abortSignal?.aborted) return { action: "end" };
    if (decision) return decision;
    if (turn.message.stopReason !== "length" || continuedLength) return;
    continuedLength = true;
    session.agent.steer({
      role: "user",
      content: "Output token limit hit. Resume directly where you stopped.",
      timestamp: Date.now(),
    });
    return { action: "continue" };
  };
  const abort = () => {
    void session.abort();
  };
  // Pi 扩展发送接口返回 void，鉴权期间 waitForIdle 也会立即返回，必须等待实际请求完成。
  const pending: Promise<void>[] = [];
  const runtime = resourceLoader.getExtensions().runtime;
  const next: Parameters<typeof session.sendCustomMessage>[0][] = [];
  const track = (task: Promise<void>) => {
    pending.push(
      task.catch((error) => {
        failure ??= error;
      }),
    );
  };
  runtime.sendUserMessage = (content, options) => track(session.sendUserMessage(content, options));
  runtime.sendMessage = (message, options) => {
    if (message.customType.startsWith("zcode.")) throw new Error("Reserved Pi extension entry");
    if (options?.deliverAs === "nextTurn") next.push(message);
    track(session.sendCustomMessage(message, options));
  };
  let initialUserSeen = false;
  session.subscribe((event) => {
    if (event.type === "compaction_start") isCompacting = true;
    if (event.type === "compaction_end") isCompacting = false;
    if (event.type === "message_end") {
      // Pi 发布 message_end 后才写 SessionManager，压缩时按原生消息对象找桌面行。
      if (event.message.role === "assistant" && pendingAssistantId) {
        observedIds.set(event.message, pendingAssistantId);
        pendingAssistantId = undefined;
      }
      if (!input.compact && !initialUserSeen && event.message.role === "user") {
        observedIds.set(event.message, input.userMessageId);
        initialUserSeen = true;
      }
    }
    // agent_start 之前 Pi 已把 nextTurn 消息移入本轮，剩余消息才需要跨桌面轮次保存。
    if (event.type === "agent_start") next.length = 0;
  });
  signal.addEventListener("abort", abort, { once: true });
  try {
    await session.bindExtensions({
      uiContext: input.compact ? undefined : desktopDialogs(session.extensionRunner, input),
      onError: (event) => {
        failure ??= new Error("Pi extension error: " + event.event);
      },
    });
    validateTools(resourceLoader);
    if (input.compact) {
      try {
        await session.compact(input.instructions);
      } catch (error) {
        if (
          !(error instanceof Error) ||
          (error.message !== "Already compacted" &&
            error.message !== "Nothing to compact (session too small)")
        )
          throw failure ?? error;
      }
      if (failure) throw failure;
      signal.throwIfAborted();
      return persisted ? desktopEntries(session, initialEntryCount, observedIds) : undefined;
    }
    if (failure) throw failure;
    signal.throwIfAborted();
    const scoped = transcript(input.inputContext, selected, model.properties.inputFormat);
    const context = scoped.flatMap((message) => {
      if (message.role !== "user" && message.role !== "system") return [];
      return typeof message.content === "string"
        ? [{ type: "text" as const, text: message.content }]
        : message.content;
    });
    const images = context.filter((block) => block.type === "image");
    const annotations = context.flatMap((block) => (block.type === "text" ? [block.text] : []));
    const promptIndex = annotations.findLastIndex((text) => text.includes(input.prompt));
    if (promptIndex >= 0)
      annotations[promptIndex] = annotations[promptIndex]!.replace(input.prompt, "").trim();
    const annotation = annotations.filter((text) => text.trim()).join("\n\n");
    if (annotation)
      await session.sendCustomMessage(
        { customType: "desktop.input-context", content: annotation, display: false },
        { deliverAs: "nextTurn" },
      );
    await session.prompt(input.prompt, {
      images,
    });
    for (const request of pending) await request;
    await session.waitForIdle();
    if (failure) throw failure;
    signal.throwIfAborted();
    if (modelRequested) {
      const last = sessionManager
        .getEntries()
        .slice(initialEntryCount)
        .findLast((e) => e.type === "message" && e.message.role === "assistant");
      const answer = last?.type === "message" ? last.message : undefined;
      if (
        answer?.role !== "assistant" ||
        answer.stopReason === "error" ||
        answer.stopReason === "aborted"
      ) {
        throw (
          overflowError ??
          new Error(
            answer?.role === "assistant"
              ? answer.errorMessage
              : "Pi did not complete the desktop turn",
          )
        );
      }
    }
  } finally {
    signal.removeEventListener("abort", abort);
    try {
      if (signal.aborted) await session.abort();
      await session.extensionRunner.emit({ type: "session_shutdown", reason: "quit" });
    } finally {
      session.dispose();
      await modelRuntime.settleCredentialWrites();
    }
  }
  if (failure) throw failure;
  signal.throwIfAborted();
  for (const message of next)
    sessionManager.appendCustomMessageEntry(
      message.customType,
      message.content,
      message.display,
      message.details,
    );
  return persisted ? desktopEntries(session, initialEntryCount, observedIds) : undefined;
}
