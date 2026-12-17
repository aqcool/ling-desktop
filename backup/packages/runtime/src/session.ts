import { MODEL_RELAY_PLACEHOLDER_BASE_URL } from "@ling/shared";
import { startSessionRelayStream } from "./model-relay.js";
import { withPiAuthFetch } from "@ling/shared/node";
import { sandboxBash } from "./sandbox.js";
import { approvePiTool } from "./permissions.js";
import { updatePlanTool } from "./plan-tool.js";
import { expandSkillMentions } from "./skills.js";
import { webSearchExtension } from "./web-search.js";
import { workspaceExtension } from "./workspace-tools.js";
import { memoryExtension } from "./memory.js";
import { subagentExtension } from "./subagent.js";
import { desktopHooks } from "./desktop-hooks.js";
import type { PiHook } from "@ling/shared/pi-resources";
import {
  piFinish,
  desktopModelEvent,
  assistant,
  transcript,
  endpoint,
  cost,
} from "@ling/adapters/pi-messages";
import { desktopEntries, projectPiMessages } from "./context.js";
import { desktopDialogs } from "./dialogs.js";
import { validateTools } from "./resources.js";
import { createDesktopBrowserExtension } from "./browser-tools.js";
import { z } from "zod";
import {
  createAssistantMessageEventStream,
  getCurrentTools,
  isContextOverflow,
  type AssistantMessage,
  type StreamFunction,
} from "@earendil-works/pi-ai";
import {
  openIsolatedModel,
  openPiModel,
  piReasoning,
  streamAdmittedRequest,
} from "@ling/adapters/pi-model-runtime";
import {
  createAgentSession,
  createMcpExtension,
  createCodemodeExtension,
  createToolSearchExtension,
  getAgentDir,
  DefaultResourceLoader,
  SessionManager,
  parseSessionEntries,
  type SettingsManager,
} from "@earendil-works/pi-coding-agent";
import type { DesktopPiStream, MessageId, ModelRelayPort } from "@ling/contracts";
import type { DesktopSession } from "./contract.js";

type DesktopInput = Parameters<DesktopSession>[0];
const planInstruction =
  "Plan mode: inspect only. Ask for clarification if needed. Otherwise call update_plan with the full ordered proposal (all pending), including on revisions. Summarize it and wait for the user. Never execute the plan or change files.";
export const apis = {
  "anthropic-messages": "anthropic-messages",
  "openai-chat-completions": "openai-completions",
  "openai-responses": "openai-responses",
} as const;

export interface PiEndpoint {
  piManaged?: boolean;
  type: keyof typeof apis;
  baseUrl: string;
}
export type PiSubscription = ReturnType<
  typeof import("@ling/provider-node/pi-auth").createPiSubscription
>;

export async function openPiSession(
  initial: DesktopInput,
  config: PiEndpoint,
  persisted: string,
  subscription: PiSubscription | undefined,
  agentDir: string,
  settingsManager: SettingsManager,
  hooks: PiHook[],
  modelRelay?: ModelRelayPort,
) {
  const { cwd, model } = initial;
  initial.signal.throwIfAborted();
  let active: DesktopInput | undefined;
  function current() {
    if (!active) throw new Error("Pi session has no admitted request");
    return active;
  }
  if (!config.type || !config.baseUrl) throw new Error("Desktop model endpoint unavailable");
  const isRelay = config.baseUrl === MODEL_RELAY_PLACEHOLDER_BASE_URL;
  const legacyApi = apis[config.type];
  const { runtime: modelRuntime, selected: native } =
    (config.piManaged || subscription) && !isRelay
      ? await openPiModel(model.providerId, model.modelId, agentDir, subscription)
      : await openIsolatedModel({
          provider: isRelay ? model.providerId : "desktop-" + model.providerId,
          api: legacyApi,
          baseUrl: isRelay ? MODEL_RELAY_PLACEHOLDER_BASE_URL : endpoint(legacyApi, config.baseUrl),
          id: model.modelId,
          name: model.displayName ?? model.modelId,
          input: model.properties.inputFormat.supportsImage ? ["text", "image"] : ["text"],
          contextWindow: Math.min(
            initial.compactWindow ?? Infinity,
            model.properties.contextWindow,
          ),
          compat: {
            supportsMidConvoSystemMessages: model.properties.supportsMidConversationSystem,
          },
          maxTokens: model.optionSpecs.maxOutputTokens.max,
          // 推理档位由已校验的供应商选项映射写入，避免 Pi 再注入默认档位。
          reasoning: false,
          cost,
        });
  const api = native.api;
  const selected = initial.compactWindow
    ? { ...native, contextWindow: Math.min(initial.compactWindow, native.contextWindow) }
    : native;
  if (subscription && subscription.id !== selected.provider)
    throw new Error("Pi model binding unavailable");
  let failure: unknown;
  let providerFailure: unknown;
  // Pi 同步通知开始和结束，短会话可能连续发出两者。按顺序写入后再发请求或退出本轮。
  let projection = Promise.resolve();
  function project(notice: () => Promise<void>) {
    projection = projection.then(notice).catch((error) => {
      failure ??= error;
    });
  }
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
    const input = current();
    const signal = options?.signal ? AbortSignal.any([input.signal, options.signal]) : input.signal;
    const summary = isCompacting || input.compact;
    let overflow = false;
    let providerMessage: string | undefined;
    if (!summary) modelRequested = true;
    const stream = createAssistantMessageEventStream();
    const partial = assistant(piModel);
    stream.push({ type: "start", partial });
    void (async () => {
      await projection;
      if (failure) throw failure;
      const tools = getCurrentTools(context.messages);
      let completed: AssistantMessage | undefined;
      const effective = context.messages;
      const run: DesktopPiStream = async function* (plan) {
        const { maxTokens } = plan;

        yield* streamAdmittedRequest(plan, signal, async function* (attempt, progress) {
          const request = await attempt.open();
          const { apiKey, headers, fetch } = request;
          const attemptSignal = attempt.signal;
          if (
            !config.piManaged &&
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
          if (Boolean(config.piManaged) !== Boolean(request.piManaged))
            throw new Error("Pi 凭据来源已变化");
          if (!config.piManaged && !subscription && api !== protocol)
            throw new Error("Desktop model protocol changed during the turn");
          const target =
            config.piManaged || subscription
              ? selected
              : {
                  ...selected,
                  id: request.modelId,
                  baseUrl: endpoint(api, request.baseUrl),
                };
          if (subscription) {
            subscription.assertEndpoint(request.baseUrl);
          }
          let transportError: unknown;
          if (failure) throw failure;
          if (!isRelay && config.piManaged && modelRuntime.isUsingOAuth(selected.provider))
            await withPiAuthFetch(fetch, () =>
              modelRuntime.getAuth(selected, { signal: attemptSignal }),
            );
          const events = isRelay
            ? startSessionRelayStream({
                modelRelay,
                sessionId: initial.sessionId,
                providerId: model.providerId,
                modelId: model.modelId,
                reasoningLevel: request.reasoningLevel,
                maxTokens,
                messages: effective,
                tools: effective[0]?.role === "system" ? undefined : tools,
                signal: attemptSignal,
              })
            : modelRuntime.streamSimple(
                target,
                { messages: effective, ...(effective[0]?.role === "system" ? {} : { tools }) },
                {
                  apiKey: subscription || config.piManaged ? undefined : apiKey,
                  reasoning: piReasoning(selected, request.reasoningLevel),
                  headers: subscription
                    ? Object.fromEntries(
                        Object.entries(headers ?? {}).filter(
                          ([name]) => !/^(authorization|x-api-key|chatgpt-account-id)$/i.test(name),
                        ),
                      )
                    : headers,
                  signal: attemptSignal,
                  maxTokens,
                  ...settingsManager.getProviderRetrySettings(),
                  // Pi 将传输错误归一为文字。保留原始错误供账号重验、限流和取消判定。
                  async fetch(url, init) {
                    try {
                      const response = await fetch(url, init);
                      transportError = undefined;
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
                      !config.piManaged &&
                      !subscription &&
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
            if (event.type !== "start" && event.type !== "error") progress.committed = true;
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
                // 固定错误文案会让 Pi 无法识别 fetch failed 等错误。已投影的内容不可再次追加。
                if (!progress.committed) providerMessage = event.error.errorMessage;
                throw (
                  transportError ?? new Error(event.error.errorMessage || "Pi model request failed")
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
        });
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
          {
            contextWindow: piModel.contextWindow,
            autoCompactThresholdTokens: compaction.enabled
              ? Math.max(0, piModel.contextWindow - compaction.reserveTokens)
              : null,
          },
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
      else if (providerMessage) providerFailure = error;
      else failure = error;
      const reason = signal.aborted ? "aborted" : "error";
      stream.push({
        type: "error",
        reason,
        error: {
          ...partial,
          stopReason: reason,
          errorMessage: overflow
            ? "context length exceeded"
            : providerMessage || "Desktop model request failed",
        },
      });
    });
    return stream;
  };
  const sessionManager = SessionManager.inMemory(
    cwd,
    { id: initial.sessionId },
    parseSessionEntries(persisted),
  );
  let boundary = sessionManager.getEntries().length;
  for (const entry of sessionManager.getBranch()) {
    if (entry.type !== "custom" || entry.customType !== "ling.message.v1") continue;
    const record = traceRecord.safeParse(entry.data);
    if (record.success) nativeIds.set(record.data.native, record.data.record.info.id as MessageId);
  }

  const started = new Map<string, Date>();
  const resourceLoader = new DefaultResourceLoader({
    cwd,
    agentDir,
    settingsManager,
    noExtensions: !!initial.sandbox || initial.readOnly || !!initial.child,
    noPromptTemplates: !!initial.child,
    noSkills: !!initial.child,
    systemPromptOverride: initial.child ? () => initial.child!.prompt : undefined,
    // 在 Pi 构造基础提示时追加规划约束，避免启动钩子重新覆盖请求已投影的系统消息。
    appendSystemPromptOverride: initial.readOnly ? (base) => [...base, planInstruction] : undefined,
    noThemes: true,
    extensionFactories: [
      ...(initial.workspaceTools ? [workspaceExtension(current)] : []),
      ...(!initial.child ? [memoryExtension(agentDir, current)] : []),
      ...(initial.delegation?.agents.length
        ? [
            subagentExtension(initial.delegation.agents, () => {
              const delegation = current().delegation;
              if (!delegation) throw new Error("Subagent delegation unavailable");
              return delegation;
            }),
          ]
        : []),
      ...(!initial.sandbox && hooks.length && !initial.child
        ? [desktopHooks(hooks, () => active?.signal)]
        : []),
      // Pi SDK 不会自动装配 CLI 的内置扩展。MCP 默认通过 codemode 调用，延迟工具由 tool_search 发现。
      // 原生 MCP 从进程 agent 目录取配置，隔离的 SDK 实例不能误连用户目录里的服务。
      ...(!initial.sandbox && !initial.readOnly && !initial.child && agentDir === getAgentDir()
        ? [
            {
              name: "codemode",
              factory: createCodemodeExtension(),
              builtin: true as const,
              replaceable: true,
            },
            {
              name: "tool-search",
              factory: createToolSearchExtension(),
              builtin: true as const,
              replaceable: true,
            },
            {
              name: "mcp",
              factory: createMcpExtension(),
              builtin: true as const,
              replaceable: true,
            },
          ]
        : []),
      ...(initial.webSearchEnabled && !initial.sandbox && !initial.readOnly && !initial.child
        ? [
            {
              name: "web-search",
              factory: webSearchExtension(() => current().webSearch),
              builtin: true as const,
              replaceable: true,
            },
          ]
        : []),
      ...(!initial.sandbox && initial.browserControl
        ? [createDesktopBrowserExtension(() => current())]
        : []),
      (pi) => {
        pi.on("tool_call", async (event) => {
          const input = current();
          if (input.compact) return { block: true, reason: "Compaction does not use tools" };
          started.set(event.toolCallId, new Date());
          try {
            validateTools(resourceLoader);
            if (!failure && input.canUseTool(event.toolName)) {
              if (
                (await approvePiTool(input, event, providePlan)) &&
                input.canUseTool(event.toolName)
              )
                return;
              return { block: true, reason: "Tool permission denied" };
            }
          } catch (error) {
            failure = error;
          }
          return { block: true, reason: "Tool unavailable in this turn" };
        });
        pi.on("turn_end", async (event) => {
          const input = current();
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
  if (initial.compactReserve !== undefined)
    settingsManager.applyOverrides({ compaction: { reserveTokens: initial.compactReserve } });
  const providePlan =
    !initial.child &&
    !resourceLoader
      .getExtensions()
      .extensions.some((extension) =>
        [...extension.tools.keys()].some((name) =>
          /^(update[_-]?plan|todo[_-]?write)$/i.test(name),
        ),
      );
  const { session } = await createAgentSession({
    customTools: [
      ...(providePlan ? [updatePlanTool(initial.readOnly)] : []),
      ...(initial.sandbox && !initial.readOnly
        ? [
            sandboxBash(cwd, initial.sandbox.readOnly, () => {
              const turn = current();
              return turn.compact ? undefined : turn;
            }),
          ]
        : []),
    ],
    cwd,
    agentDir,
    settingsManager,
    modelRuntime,
    model: selected,
    resourceLoader,
    sessionManager,
    tools:
      initial.child?.tools ??
      (initial.readOnly
        ? ["read", "ls", "grep", "find", "update_plan"]
        : ["+ls", "+grep", "+find"]),
  });
  session.agent.streamFunction = streamFunction;
  const enqueueSteering = () => {
    const input = current();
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
    if (failure || providerFailure || abortSignal?.aborted) return { action: "end" };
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
  runtime.sendUserMessage = (content, options) => {
    current();
    track(session.sendUserMessage(content, options));
  };
  runtime.sendMessage = (message, options) => {
    current();
    if (message.customType.startsWith("ling.")) throw new Error("Reserved Pi extension entry");
    if (options?.deliverAs === "nextTurn") {
      next.push(message);
      return;
    }
    track(session.sendCustomMessage(message, options));
  };
  function isEmptyCompaction(message?: string) {
    const reason = message?.replace(/^Compaction failed: /, "");
    return reason === "Already compacted" || reason === "Nothing to compact (session too small)";
  }
  let initialUserSeen = false;
  session.subscribe((event) => {
    if (event.type === "auto_retry_start" || event.type === "summarization_retry_scheduled") {
      // Pi 接管本次请求错误。扩展、工具和写入失败仍然终止本轮，不能被重试覆盖。
      providerFailure = undefined;
      const { attempt, maxAttempts, delayMs } = event;
      const onRetry = active?.onRetry;
      if (onRetry) project(() => onRetry({ attempt, maxAttempts, delayMs }));
    }
    if (event.type === "compaction_start" && active) {
      isCompacting = true;
      const { compaction } = active;
      project(() => compaction.started(event.reason));
    }
    // Pi 超窗恢复已耗尽时也会单独发送 end，不能据此再生成一条压缩记录。
    if (event.type === "compaction_end" && active && isCompacting) {
      isCompacting = false;
      const { compaction } = active;
      const { result } = event;
      if (result) {
        const firstKeptMessageId = sessionManager
          .buildSessionProjection()
          .entries.map(({ sourceEntry, messages }) =>
            messages.length && sourceEntry.type === "message"
              ? (nativeIds.get(sourceEntry.id) ?? observedIds.get(sourceEntry.message))
              : undefined,
          )
          .find(Boolean);
        project(() =>
          compaction.ended({
            status: "completed",
            summary: result.summary,
            tokensBefore: result.tokensBefore,
            tokensAfter: result.estimatedTokensAfter,
            firstKeptMessageId,
          }),
        );
      } else {
        const status = event.aborted
          ? "cancelled"
          : event.reason === "manual" && isEmptyCompaction(event.errorMessage)
            ? "skipped"
            : "failed";
        project(() => compaction.ended({ status }));
      }
    }
    if (event.type === "message_end" && active) {
      const input = active;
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
  });
  let bound = false;
  async function execute(input: DesktopInput) {
    const { signal } = input;
    signal.throwIfAborted();
    active = input;
    failure = providerFailure = overflowError = pendingAssistantId = undefined;
    initialUserSeen = modelRequested = isCompacting = continuedLength = false;
    started.clear();
    pending.length = 0;
    next.length = 0;
    signal.addEventListener("abort", abort, { once: true });
    try {
      if (!bound) {
        await session.bindExtensions({
          uiContext: desktopDialogs(session.extensionRunner, () =>
            active && !active.compact ? active : undefined,
          ),
          onError: (event) => {
            failure ??= new Error("Pi extension error: " + event.event);
          },
        });
        bound = true;
      }
      validateTools(resourceLoader);
      if (input.compact) {
        try {
          await session.compact(input.instructions);
        } catch (error) {
          if (!(error instanceof Error) || !isEmptyCompaction(error.message))
            throw failure ?? providerFailure ?? error;
        }
        await projection;
        signal.throwIfAborted();
        if (failure || providerFailure) throw failure ?? providerFailure;
        return;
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
      const prompt = initial.child
        ? input.prompt
        : await expandSkillMentions(input.prompt, resourceLoader.getSkills().skills);
      await session.prompt(prompt, {
        expandPromptTemplates: !initial.child,
        images,
      });
      for (const request of pending) await request;
      await session.waitForIdle();
      await projection;
      signal.throwIfAborted();
      if (failure || providerFailure) throw failure ?? providerFailure;
      if (modelRequested) {
        const last = sessionManager
          .getEntries()
          .slice(boundary)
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
      // 扩展延迟消息只追加一次。由 Pi 刷新当前上下文，持久化和下轮复用看到相同的内容。
      for (const message of next) await session.sendCustomMessage(message, { triggerTurn: false });
    } finally {
      await projection;
      signal.removeEventListener("abort", abort);
      active = undefined;
      started.clear();
      pending.length = 0;
      next.length = 0;
    }
  }

  function drainEntries() {
    const entries = desktopEntries(session, boundary, observedIds);
    boundary = sessionManager.getEntries().length;
    return entries;
  }
  return {
    extensions(): import("@ling/shared").LingSkillsReferenceCatalogResult["extensions"] {
      if (!bound) return [];
      // 启动后仍可增删监听。同名命令必须使用 Pi 分配的调用名。
      const commands = session.extensionRunner.getRegisteredCommands();
      return resourceLoader.getExtensions().extensions.flatMap(({ sourceInfo, handlers }) => {
        const { source, scope, origin } = sourceInfo;
        if (origin !== "package" || scope === "temporary") return [];
        return [
          {
            source,
            scope,
            commands: commands
              .filter((c) => c.sourceInfo.path === sourceInfo.path)
              .map((c) => ({ name: c.invocationName, description: c.description ?? "" })),
            hooks: Array.from(handlers, ([event, list]) => ({ event, count: list.length })),
          },
        ];
      });
    },
    async run(input: DesktopInput) {
      await execute(input);
      return drainEntries();
    },
    async close(reason: "quit" | "reload") {
      try {
        if (session.isStreaming) await session.abort();
        if (bound) await session.extensionRunner.emit({ type: "session_shutdown", reason });
        return drainEntries();
      } finally {
        session.dispose();
        await modelRuntime.settleCredentialWrites();
      }
    },
  };
}
