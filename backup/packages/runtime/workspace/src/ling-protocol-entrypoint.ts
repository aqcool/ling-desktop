import { ModelSelectionFacade } from "@ling/provider";
import { createSharedLingCredentialStore } from "@ling/adapters/auth";
import { createCredentialCipherBridge } from "@ling/shared/credential-security";
import { credentialCipherReplySchema, lingProtocolMethods } from "@ling/shared";
import { createConfig, resolvePath } from "@ling/adapters/config";
import { createNodeLoggerFactory } from "@ling/adapters/logging";
import { createNodeSessionDataFiles, type SqliteSessionStore } from "@ling/adapters/storage";
import { traceContextToLogContext, createRootTraceContext } from "@ling/contracts";
import type { ModelSelection } from "@ling/contracts";
import type { PresentationSurface } from "@ling/session-runtime";
import type { RunLingProtocolAgentOptions, LingAppOptions } from "./app/types.js";
import { createLingApp } from "./app/create-app.js";
import {
  openProtocolStartupStorage,
  prepareProtocolStartupStorage,
} from "./ling-protocol/storage-startup.js";
import { closeSessionStore, getSessionDbPath } from "./app/session-store.js";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import { piMemoryStore } from "@ling/shared/pi-memory";
import { getCliStorageRoot } from "./app/paths.js";
import { startProcessProviderRegistryRuntime } from "./app/process-provider-registry-runtime.js";
import { scheduleStartupLogRetentionCleanup } from "./log-retention.js";
import { StartupTimer, startupNow } from "./startup-logging.js";
import { LingProtocolAgentServer } from "./ling-protocol/server.js";
import { LingProtocolNdjsonConnection } from "./ling-protocol/transport.js";
import { cleanupProtocolRuntime } from "./ling-protocol/runtime-cleanup.js";
import { startProtocolMaintenance } from "./ling-protocol/resource-sampler.js";
import { acquireProtocolStartupResource } from "./ling-protocol/startup-resource.js";

export function applyProtocolPresentationSurface(
  options: Omit<LingAppOptions, "providerRegistry">,
  presentationSurface: PresentationSurface,
): Omit<LingAppOptions, "providerRegistry"> {
  return {
    ...options,
    runtimeConfig: {
      ...options.runtimeConfig,
      presentationSurface,
    },
  };
}

/**
 * 进程级 Registry 已就绪后，它就是当前 Environment 的模型事实源。
 *
 * 旧 workspace snapshot 不再参与 Provider 和 Model 执行。
 */
export function applyProtocolProviderRegistry(
  options: Omit<LingAppOptions, "providerRegistry">,
  providerRegistry: LingAppOptions["providerRegistry"],
  configuredDefaultModelSelection?: ModelSelection,
): LingAppOptions {
  return {
    ...options,
    providerRegistry,
    ...(configuredDefaultModelSelection ? { configuredDefaultModelSelection } : {}),
  };
}

export async function runLingProtocolAgent(
  options: RunLingProtocolAgentOptions = {},
): Promise<void> {
  if (options.prepareStorageOnly) {
    const config = createConfig({ env: options.env });
    await prepareProtocolStartupStorage({
      dbPath: getSessionDbPath(config, options.cwd),
      input: options.input ?? process.stdin,
      output: options.output ?? process.stdout,
    });
    return;
  }
  const startupStartedAt = startupNow();
  const presentationSurface = options.presentationSurface ?? "terminal";
  const input = options.input ?? process.stdin;
  const output = options.output ?? process.stdout;
  const loggerFactory = createNodeLoggerFactory({ env: options.env });
  const traceContext = createRootTraceContext({
    attributes: {
      entrypoint: "ling_protocol",
    },
  });
  const logger = loggerFactory.createLogger("ling").child({
    ...traceContextToLogContext(traceContext),
    module: "bootstrap.ling_protocol",
  });
  const startupTimer = new StartupTimer(
    logger,
    {
      ...traceContextToLogContext(traceContext),
      module: "bootstrap.ling_protocol",
      startupKind: "ling_protocol_agent",
    },
    startupStartedAt,
  );
  startupTimer.start("Ling Protocol agent startup started", {
    context: { version: options.version },
    event: "ling_protocol.startup.started",
    stage: "start",
  });

  // 修复原因：原先给 seed+discovery 共 3 秒预算，超时后整个进程到重启前都不加载插件。
  // Windows 实测冷启动 seed 官方插件约 3.0~3.1 秒，插件版本升级后的首次启动必然超时。
  // 先停用启动预算：seed 等锁仍由 15 秒共享锁预算兜住，超时按单插件降级回退旧缓存。
  let sessionStore: SqliteSessionStore | undefined;
  let serverForCleanup: LingProtocolAgentServer | undefined;
  let credentialCipherBridge: ReturnType<typeof createProtocolCredentialCipher> | undefined;
  let protocolMaintenance: ReturnType<typeof startProtocolMaintenance> | undefined;
  let providerRegistryRuntime:
    | Awaited<ReturnType<typeof startProcessProviderRegistryRuntime>>
    | undefined;
  try {
    // 数据库准备先于账号和 Registry，不把远端材料等待混进迁移门禁。
    const configResult = createConfig({ env: options.env });
    sessionStore = await acquireProtocolStartupResource({
      signal: options.lifecycle?.signal,
      logger,
      disposeLate: (store) => closeSessionStore(store),
      create: () =>
        openProtocolStartupStorage({
          dbPath: getSessionDbPath(configResult),
          output,
          onProgress: (progress) =>
            logger.info("SQLite startup state", {
              event: "ling_protocol.startup.storage_state",
              ...progress,
            }),
        }),
    });
    const runtimeEnv = options.env ?? process.env;
    options.lifecycle?.signal.throwIfAborted();
    providerRegistryRuntime = await acquireProtocolStartupResource({
      signal: options.lifecycle?.signal,
      logger,
      create: () => startProcessProviderRegistryRuntime(runtimeEnv),
      disposeLate: (runtime) => runtime.dispose(),
    });
    options.lifecycle?.signal.throwIfAborted();
    logger.info("Worker Provider Registry 已就绪", {
      configRevision: providerRegistryRuntime.snapshot.sourceRevisions.config,
      event: "ling_protocol.provider_registry.ready",
      module: "bootstrap.ling_protocol",
      providerCount: providerRegistryRuntime.snapshot.registry.providers.length,
    });
    let credentialContext: LingProtocolAgentServer["credentialRequestContext"] | undefined;
    credentialCipherBridge = createProtocolCredentialCipher(() => credentialContext);
    const piCredentialStore = createSharedLingCredentialStore({
      env: options.env,
      cipher: credentialCipherBridge.cipher,
    });
    const activeProviderRegistryRuntime = providerRegistryRuntime;
    const protocolCliStorageRoot = getCliStorageRoot(resolvePath(configResult.config.storage.dir));
    const modelSelectionFacade = new ModelSelectionFacade(
      activeProviderRegistryRuntime.runtime.registryService,
    );
    options.lifecycle?.signal.throwIfAborted();
    const server = (serverForCleanup = new LingProtocolAgentServer({
      createLingApp: (appOptions = {}) =>
        createLingApp({
          ...applyProtocolProviderRegistry(
            applyProtocolPresentationSurface(appOptions, presentationSurface),
            activeProviderRegistryRuntime.runtime.registryService,
            activeProviderRegistryRuntime.configuredDefaultModelSelection,
          ),
          // 只读同进程已应用快照；不为子任务另发 Host RPC，也不在 ModelFactory 偷换模型。
          resolveEffectiveModelSelection: (selection) => {
            const view = modelSelectionFacade.getView(undefined, undefined, { selection });
            return {
              effectiveSelection: view.effectiveSelection ?? null,
              selectionIssue: view.selectionIssue,
            };
          },
          env: {
            ...runtimeEnv,
            ...appOptions.env,
          },
          piCredentialStore,
        }),
      cwd: options.cwd,
      env: options.env,
      loggerFactory,
      sessionStore,
      sessionDataFiles: createNodeSessionDataFiles({
        cliStorageRoot: protocolCliStorageRoot,
        memory: piMemoryStore(getAgentDir()),
      }),
      refreshProviderRegistry: async (reason, subscriptionAuthorizedProviderIds) => {
        // 发送准入读的是本进程 Registry。登录名单先于刷新替换，缺席则保留上一份。
        if (subscriptionAuthorizedProviderIds) {
          activeProviderRegistryRuntime.replaceSubscriptionAuthorizedProviderIds(
            subscriptionAuthorizedProviderIds,
          );
        }
        await activeProviderRegistryRuntime.runtime.registryService.refresh(reason);
      },
      setModelRelayCatalog: async (catalog) => {
        await activeProviderRegistryRuntime.setModelRelayCatalog(catalog);
      },
      version: options.version,
    }));
    credentialContext = server.credentialRequestContext;
    const connection = new LingProtocolNdjsonConnection({
      signal: options.lifecycle?.signal,
      clearPostResponseMessages: () => server.clearPostResponseMessages(),
      handleMessage: (message) => server.handleMessage(message),
      input,
      logger,
      onTransportClosed: (error) => server.disconnectClient(error),
      output,
      takePostResponseBatch: (requestId) => server.takePostResponseBatch(requestId),
    });
    server.setNotificationSink((notification) => connection.send(notification));
    connection.start();
    protocolMaintenance = startProtocolMaintenance(server, logger);
    startupTimer.complete("Ling Protocol agent startup completed", {
      event: "ling_protocol.startup.completed",
      stage: "total",
    });
    scheduleStartupLogRetentionCleanup(loggerFactory, logger);
    await connection.waitForClose();
  } catch (error) {
    options.lifecycle?.requestShutdown(
      error instanceof Error ? error : new Error("Protocol runtime failed", { cause: error }),
    );
    startupTimer.fail("Ling Protocol agent startup failed", error, {
      event: "ling_protocol.startup.failed",
      stage: "total",
    });
    throw error;
  } finally {
    credentialCipherBridge?.dispose();
    options.lifecycle?.requestShutdown();
    await cleanupProtocolRuntime({
      logger,
      deadlineAt: options.lifecycle?.deadlineAt,
      server: serverForCleanup,
      protocolMaintenance,
      sessionStore,
      providerRegistryRuntime,
    });
    logger.info("Ling Protocol agent shutdown completed", {
      ...traceContextToLogContext(traceContext),
      event: "ling_protocol.shutdown.completed",
      module: "bootstrap.ling_protocol",
      status: "completed",
    });
  }
}

/** 内置 CLI 的凭据加解密只委托已连接 Host，禁止失败后改为本机系统库读取。 */
function createProtocolCredentialCipher(
  resolveContext: () => LingProtocolAgentServer["credentialRequestContext"] | undefined,
) {
  const bridge = createCredentialCipherBridge((request) => {
    const context = resolveContext();
    if (!context) throw new Error("Credential cipher host is unavailable");
    void context
      .requestClient(
        lingProtocolMethods.interactionRequestCredentialCipher,
        request,
        credentialCipherReplySchema,
        {},
      )
      .then(
        (reply) => bridge.receive(reply),
        () =>
          bridge.receive({
            requestId: request.requestId,
            result: {
              ok: false,
              error: {
                code: "CREDENTIAL_SECURE_STORAGE_UNAVAILABLE",
                message: "Credential cipher host is unavailable",
              },
            },
          }),
      );
  });
  return bridge;
}
