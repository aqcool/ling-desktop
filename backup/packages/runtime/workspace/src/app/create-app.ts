import { createAgentDefinitions } from "./agent-definitions.js";
import { createPromptAttachments } from "./prompt-attachments.js";
import { createSessionResume } from "./session-resume.js";

import { CliDefaultSelection } from "./cli-default-selection.js";
import {
  createCliSessionControlRuntime,
  type CliSessionControlRuntime,
} from "../cli-session-control/index.js";
import type { SessionControlBinding } from "@ling/session-runtime/session-control";
import { dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import {
  createInMemorySessionEventStore,
  createNodeToolArtifactStore,
} from "@ling/adapters/storage";
import { createNodeLoggerFactory } from "@ling/adapters/logging";
import {
  createConfig,
  resolvePath,
  resolveProjectIdentityForWorkspace,
} from "@ling/adapters/config";
import { createNodeExecutionAdapter } from "@ling/adapters/exec";
import { createNodeFileSystemAdapter } from "@ling/adapters/fs";
import { createNodeWebFetchHttpClientAdapter } from "@ling/adapters/http";
import { createJimpImageProcessorAdapter } from "@ling/adapters/image";
import { createPopplerPdfDocumentAdapter } from "@ling/adapters/pdf";
import { createNodeSessionMailboxAdapter } from "@ling/adapters/mailbox";
import { createNodeContextSourceAdapter } from "@ling/adapters/context";
import { SessionCoordinator, PermissionService } from "@ling/session-runtime";
import {
  createRootTraceContext,
  traceContextToLogContext,
  type SessionId,
  createSessionId,
} from "@ling/contracts";
import { isRemoteWorkspaceIdentity, resolveLingRuntimeEnv } from "@ling/shared";
import { resolveSharedLingCredentialsPath } from "@ling/adapters/auth";
import { createNetworkProxyFetch } from "@ling/adapters/model";
import { createModelAdapter } from "../model-factory.js";
import { StartupTimer, startupNow } from "../startup-logging.js";
import { scheduleStartupLogRetentionCleanup } from "../log-retention.js";
import type { LingApp, LingAppOptions } from "./types.js";
import {
  createConfigCliOverrides,
  isMessageEnabled,
  resolveEffectiveLocale,
  resolveEffectiveConfigResult,
} from "./app-config-options.js";
import { getCliStorageRoot, getModelIoDir, projectIdFromDirectory } from "./paths.js";
import {
  asInputHistoryStore,
  asLocalSettingStore,
  openStartupSessionStore,
  readProjectPermissionMode,
} from "./session-store.js";

import { createInputFacade } from "./input-facade.js";
import { createSessionFacade } from "./session-facade.js";
import { resolveAppRuntimeConfig, runtimeConfigLogContext } from "./runtime-config.js";

import { createModelCatalogPort } from "./model-catalog-port.js";

import { createRuntimePiModelExecutionConfig } from "../model-config.js";
import { ApiProviderModelRuntime } from "./provider-registry-model-runtime.js";
import {
  completeAppStartup,
  debugRuntimeConfigResolved,
  markConfigurationLoaded,
  markRuntimeConstructed,
  markStorageAdaptersInitialized,
  startAppStartup,
} from "./startup-marks.js";

export async function createLingApp(options: LingAppOptions): Promise<LingApp> {
  if (!options?.providerRegistry) {
    throw new Error("createLingApp requires a Provider Registry");
  }
  const startupStartedAt = startupNow();
  const appVersion = options.version ?? "0.0.0";
  const sessionId = options.sessionId ?? createSessionId();
  const traceContext = options.traceContext ?? createRootTraceContext({ sessionId });
  const workingDirectory = resolve(options.runtimeConfig?.workingDirectory ?? process.cwd());
  const projectIdentity = await resolveProjectIdentityForWorkspace({
    workspacePath: workingDirectory,
    ...(options.runtimeConfig?.workspaceIdentity?.trim()
      ? { workspaceIdentity: options.runtimeConfig.workspaceIdentity.trim() }
      : {}),
    ...(options.env ? { env: options.env } : {}),
  });
  const configResult = resolveEffectiveConfigResult(
    createConfig({
      env: options.env,
      projectConfigPath: options.projectConfigPath,
      workingDirectory,
      workspaceIdentity: options.runtimeConfig?.workspaceIdentity,
      skipUserConfig: options.skipUserConfig,
      userConfigPath: options.userConfigPath,
      cliOverrides: createConfigCliOverrides(options),
    }),
    options,
  );
  const loggerFactory = options.loggerFactory ?? createNodeLoggerFactory({ env: options.env });
  const logger = loggerFactory.createLogger("ling").child({
    ...traceContextToLogContext(traceContext),
    module: "bootstrap",
  });
  const startupTimer = new StartupTimer(
    logger,
    {
      ...traceContextToLogContext(traceContext),
      module: "bootstrap",
      startupKind: "ling_app",
    },
    startupStartedAt,
  );
  startAppStartup({
    hasInjectedModelAdapter: options.modelAdapter !== undefined,
    resume: options.resume === true,
    startupTimer,
  });
  markConfigurationLoaded({
    configResult,
    startupTimer,
  });
  const modelLogger = loggerFactory.createLogger("ling").child({
    ...traceContextToLogContext(traceContext),
    module: "adapters.model",
  });
  let providerModelRuntime: ApiProviderModelRuntime | undefined;
  let standaloneSessionControl: CliSessionControlRuntime | undefined;
  try {
    const storageRoot = resolvePath(configResult.config.storage.dir);
    const cliStorageRoot = getCliStorageRoot(storageRoot);
    const modelIoDir = getModelIoDir(
      cliStorageRoot,
      resolveLingRuntimeEnv(options.env ?? process.env) === "development",
    );
    const loadAgentDefinitions = createAgentDefinitions(options, workingDirectory);
    const { activeAgents: subagentProfiles } = await loadAgentDefinitions({
      signal: new AbortController().signal,
      traceContext,
    });

    const ownsSessionStore = options.sessionStore === undefined;
    const sessionStore =
      options.sessionStore ?? (await openStartupSessionStore(configResult, startupTimer));
    // 独立 CLI/TUI 同样登记持有关系，其他 App 进程不能把未加载误判为全局空闲。
    if (ownsSessionStore) await sessionStore.registerSessionRuntime?.(sessionId);
    let sessionControl = options.sessionControl;
    let standaloneRootProvenance: "new-independent-root" | "unverified-history" =
      "unverified-history";
    if (options.standaloneSessionControl) {
      if (
        sessionControl ||
        options.runtimeConfig?.parentSessionId ||
        options.runtimeConfig?.workspaceIdentity
      ) {
        throw new Error("Standalone session control requires an independent local CLI root");
      }
      // borrowed 只说明 app.close 的责任；新建根已有唯一启动 owner，应保留 rename/send 能力。
      // resume 或复用历史 ID 不证明独立来源，不能因当前进程拿到 runtime 就把历史升级为可写目标。
      if (options.resume !== true && !(await sessionStore.getSession(sessionId))) {
        standaloneRootProvenance = "new-independent-root";
      }
      const workspace = { kind: "cli" as const, workspacePath: workingDirectory };
      const bindRoot = (rootId: SessionId): SessionControlBinding => ({
        kind: "cli",
        control: standaloneSessionControl!.control,
        context: () => ({
          callerId: rootId,
          rootSession: { ...workspace, sessionId: rootId },
          allowedScopes: [workspace],
          // 独立 CLI 的读取不要求 owner：list/read 可访问本机 CLI 会话库，写操作仍只看 allowedScopes。
          readAnyLocalSession: true,
        }),
      });
      standaloneSessionControl = createCliSessionControlRuntime({
        workspace,
        sessionStore,
        createRootApp: async (request) => {
          // 新根只借用基础设施和独立 CLI 配置，不展开 actor 的 runtimeConfig、yolo 或审批结果。
          const target = await createLingApp({
            sessionId: request.sessionId,
            resume: request.resume,
            traceContext: request.traceContext,
            sessionStore,
            sessionControl: bindRoot(request.sessionId),
            // Bug 根因：后台根原先不传交互端口，Core 退回拒绝 broker，需要审批的工具被直接拒绝、
            // 用户看不到询问。改为共用启动方的同一个询问通道（TUI 审批队列 / headless 拒绝）；
            // 只共用通道，不共用批准结果，权限模式仍固定 build。
            permissionBroker: options.permissionBroker,
            providerRegistry: options.providerRegistry,
            configuredDefaultModelSelection: options.configuredDefaultModelSelection,
            providerRuntimeHeadersPort: options.providerRuntimeHeadersPort,
            readReplyLanguage: options.readReplyLanguage,
            modelAdapter: options.modelAdapter,
            env: options.env,
            skipUserConfig: options.skipUserConfig,
            userConfigPath: options.userConfigPath,
            version: options.version,
            runtimeConfig: {
              workingDirectory: request.cwd,
              taskType: request.resume ? "fork" : "interactive",
              mode: "build",
            },
          });
          if (request.model) {
            try {
              await target.setModel(request.model);
            } catch (error) {
              await target.close?.();
              throw error;
            }
          }
          return target;
        },
      });
      sessionControl = bindRoot(sessionId);
    }
    const localSettingStore = asLocalSettingStore(sessionStore);
    // 受管 worktree 会话的项目身份（权限 project_id、项目记忆）映射回源仓库路径。远程身份不能作为本地目录。
    const projectDirectory =
      !options.runtimeConfig?.workspaceIdentity?.trim() && projectIdentity !== workingDirectory
        ? projectIdentity
        : undefined;
    const projectID = projectIdFromDirectory(projectDirectory ?? workingDirectory);
    const persistedMode = options.runtimeConfig?.mode
      ? undefined
      : readProjectPermissionMode(localSettingStore, projectID);
    const browserControlPort = options.browserControlPort;
    const { runtimeConfig } = resolveAppRuntimeConfig({
      configResult,
      options,
      persistedMode,
      subagentProfiles,
      workingDirectory,
    });
    if (projectDirectory) runtimeConfig.projectDirectory = projectDirectory;
    // 授权头以它为身份，不按工作目录重算（docs/git/worktree.md §9.3）。
    if (options.workspaceKey) runtimeConfig.workspaceKey = options.workspaceKey;
    startupTimer.mark("Ling runtime configuration resolved", {
      context: runtimeConfigLogContext(runtimeConfig, workingDirectory),
      event: "bootstrap.app.startup.runtime_config.completed",
      stage: "resolve_runtime_config",
    });
    let runtime: SessionCoordinator | undefined;
    const cliDefaultSelection =
      options.modelSelectionMode === "cli-default"
        ? new CliDefaultSelection(runtimeConfig.modelSelection)
        : undefined;
    const permissionService = new PermissionService({
      allowedTools: new Set(configResult.config.permission.allowedTools),
      autoApproveHighRisk: configResult.config.permission.autoApproveHighRisk,
      disallowedTools: new Set(configResult.config.permission.disallowedTools),
      allowMediumRiskInAutoMode: configResult.config.permission.allowMediumRiskInAuto,
    });
    const inputHistoryStore = options.inputHistoryStore ?? asInputHistoryStore(sessionStore);
    const artifactStore =
      options.artifactStore ??
      createNodeToolArtifactStore({
        imageCacheRootDir: join(storageRoot, "cli", "image-cache"),
        pdfCacheRootDir: join(storageRoot, "cli", "pdf-cache"),
        rootDir: join(storageRoot, "cli", "artifacts"),
        videoCacheRootDir: join(storageRoot, "cli", "video-cache"),
      });
    const imageProcessorPort = options.imageProcessorPort ?? createJimpImageProcessorAdapter();
    const messageEnabled = isMessageEnabled(options.env ?? process.env);
    const sessionMailboxPort =
      options.sessionMailboxPort ??
      (messageEnabled
        ? createNodeSessionMailboxAdapter({
            rootDir: resolvePath(
              (options.env ?? process.env).LING_MAILBOX_ROOT ?? "~/.ling/mailbox",
            ),
          })
        : undefined);
    markStorageAdaptersInitialized({
      cliStorageRoot,
      hasInjectedArtifactStore: options.artifactStore !== undefined,
      hasInjectedSessionStore: options.sessionStore !== undefined,
      startupTimer,
      storageRoot,
    });
    const executionPort =
      options.executionPort ??
      createNodeExecutionAdapter({
        network: {
          httpProxy: configResult.config.network.httpProxy,
          noProxy: configResult.config.network.noProxy,
          caCertFile: configResult.config.network.caCertFile,
        },
        outputRootDir: join(storageRoot, "cli", "exec"),
        bashOutputTempDir: tmpdir(),
        processEnv: options.env ?? process.env,
      });
    const ownsExecutionPort = options.executionPort === undefined;
    const pdfDocumentPort =
      options.pdfDocumentPort ?? createPopplerPdfDocumentAdapter({ executionPort });
    // browser-use 控制端口：仅当宿主（desktop）注入时可用，无本地 fallback（纯 CLI 无浏览器底座）。
    const fileSystemPort = options.fileSystemPort ?? createNodeFileSystemAdapter();
    const httpClientPort =
      options.httpClientPort ??
      createNodeWebFetchHttpClientAdapter({
        env: options.env ?? process.env,
        timeoutMs: configResult.config.network.timeout,
        proxyUrl: configResult.config.network.httpProxy,
        noProxy: configResult.config.network.noProxy,
        caCertFile: configResult.config.network.caCertFile,
      });
    debugRuntimeConfigResolved({
      configResult,
      logger,
      runtimeConfig,
    });
    const getRuntime = (): SessionCoordinator => {
      if (!runtime) throw new Error("Ling runtime is not initialized yet.");
      return runtime;
    };
    const { prepareUserExecutionBoundary, prepareResume, resumeFromStore } = createSessionResume({
      options,
      logger,
      sessionId,
      sessionStore,
      traceContext,
      cliDefaultSelection,
      getRuntime,
    });
    const modelExecutionConfig = createRuntimePiModelExecutionConfig(options.env, {
      network: configResult.config.network,
    });
    const modelAdapter =
      options.modelAdapter ??
      createModelAdapter({
        env: options.env,
        logger: modelLogger,
        modelIoDir,
        modelIoFullRetentionEnabled: options.modelIoFullRetentionEnabled,
        executionConfig: modelExecutionConfig,
        streamIdleTimeoutMs: configResult.config.modelStream.idleTimeoutMs,
        modelRelay: options.modelRelay,
      });
    // 进程级并发治理器：run service 拿它的窄端口给
    // driver（每个 actor runtime 一个请求级准入端口）；主 runtime 挂它的 observer（下面 deps）——
    // 不排队、不看冷却，但计入在飞并喂信号。进程级单例——配额本就在账号上，不按会话分。
    // 不再经 adapter 级 addStatusSink 喂信号：同一事件只能沿 ticket 喂一次。
    modelAdapter.setModelIoFullRetentionEnabled(options.modelIoFullRetentionEnabled ?? false);
    providerModelRuntime = new ApiProviderModelRuntime({
      registry: options.providerRegistry,
      modelAdapter,
    });
    providerModelRuntime.start();
    const modelFactory = providerModelRuntime.modelFactory;

    const modelCatalogPort = createModelCatalogPort({
      registry: options.providerRegistry,
      currentSelection: () => getRuntime().getSessionModelSelection(),
    });
    const { createDesktopPiBinding, listPiSkills } = await import("@ling/pi-runtime");
    runtime = new SessionCoordinator(sessionId, runtimeConfig, {
      readPiSecurity: options.readPiSecurity,
      readPiMemoryEnabled: options.readPiMemoryEnabled,
      loadAgentDefinitions,
      eventStore: options.eventStore ?? createInMemorySessionEventStore(),
      sessionStore,
      sessionMailboxPort,
      logger,
      executionPort,
      browserControlPort,
      fileSystemPort,
      httpClientPort,
      imageProcessorPort,
      pdfDocumentPort,
      artifactStore,
      contextSourcePort:
        options.contextSourcePort ?? createNodeContextSourceAdapter({ env: options.env }),
      eventSink: options.eventSink,
      modelFactory,
      modelIoDir,
      providerRuntimeHeadersPort: options.providerRuntimeHeadersPort,
      readReplyLanguage: options.readReplyLanguage,
      resolveEffectiveModelSelection: options.resolveEffectiveModelSelection,
      createPiBinding: (id) =>
        createDesktopPiBinding({
          id,
          store: sessionStore,
          workspaceTools:
            sessionControl?.kind === "app" && id === sessionId
              ? sessionControl.workspaceTools
              : undefined,
          getProvider: (id) => options.providerRegistry.getProvider(id)?.config,
          agentDir: options.env?.PI_CODING_AGENT_DIR,
          credentials: options.piCredentialStore,
          lockDirectory: () =>
            join(dirname(resolveSharedLingCredentialsPath({ env: options.env })), "locks"),
          createFetch: () =>
            createNetworkProxyFetch({ env: options.env, ...configResult.config.network }),
          modelRelay: options.modelRelay,
        }),
      isRemoteWorkspace: () => isRemoteWorkspaceIdentity(runtimeConfig.workspaceIdentity ?? ""),
      permissionBroker: options.permissionBroker,
      permissionService,

      modelCatalogPort,
      sessionControl,
      automationPort: options.automationPort,
      topicResourcePort: options.topicResourcePort,
      appVersion,
      traceContext,
    });
    markRuntimeConstructed({
      hasInjectedModelAdapter: options.modelAdapter !== undefined,
      sessionId,
      startupTimer,
    });
    completeAppStartup({
      sessionId,
      startupTimer,
      workingDirectory,
    });
    scheduleStartupLogRetentionCleanup(loggerFactory, logger);
    const inputFacade = createInputFacade({
      cliDefaultSelection,
      artifactStore,
      inputHistoryStore,
      logger,
      prepareUserExecutionBoundary,
      runtime,
      sessionId,
      traceContext,
    });

    const sessionFacade = createSessionFacade({
      cliDefaultSelection,
      configResult,
      ...(options.configuredDefaultModelSelection
        ? {
            configuredDefaultModelSelection: options.configuredDefaultModelSelection,
          }
        : {}),
      executionPort,
      localSettingStore,
      logger,
      loggerFactory,
      ownsExecutionPort,
      ownsSessionStore,
      prepareUserExecutionBoundary,
      prepareResume,
      projectID,
      providerRegistry: options.providerRegistry,
      resolveUiLocale: (locale) => resolveEffectiveLocale(locale, options),
      runtime,
      sessionId,
      sessionStore,
      traceContext,
      workingDirectory,
    });

    const closeSession = sessionFacade.close;
    const app: LingApp = {
      sessionId,
      traceId: traceContext.traceId,
      runtime,
      setModelIoFullRetentionEnabled: (enabled) =>
        modelAdapter.setModelIoFullRetentionEnabled(enabled),
      ...createPromptAttachments({
        sessionId,
        sessionStore,
        traceContext,
        artifactStore,
        fileSystemPort,
      }),
      ...sessionFacade,
      close: async () => {
        try {
          try {
            await standaloneSessionControl?.close();
          } finally {
            await closeSession?.();
          }
        } finally {
          providerModelRuntime?.dispose();
        }
      },

      getSkillCatalog: async () => {
        await prepareUserExecutionBoundary({ traceContext });
        if (runtimeConfig.parentSessionId) return { skills: [], extensions: [] };
        return {
          extensions: getRuntime().pluginExtensions,
          skills: await listPiSkills(
            runtimeConfig.workingDirectory ?? workingDirectory,
            options.env?.PI_CODING_AGENT_DIR,
          ),
        };
      },
      resume: resumeFromStore,
      ...inputFacade,
    };
    standaloneSessionControl?.attachRoot(app, standaloneRootProvenance);
    return app;
  } catch (error) {
    await standaloneSessionControl?.close();
    providerModelRuntime?.dispose();
    startupTimer.fail("Ling app startup failed", error, {
      context: { sessionId, workingDirectory },
      event: "bootstrap.app.startup.failed",
      stage: "total",
    });
    throw error;
  }
}
