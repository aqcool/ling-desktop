import type {
  Logger,
  McpElicitationPort,
  McpElicitationTrace,
  McpNotificationPort,
  McpServerStatus,
} from "@ling/contracts";
import { type OfficialMcpAuthFailureKind } from "@ling/shared";
import { randomUUID } from "node:crypto";
import { type SharedLingCredentialStore } from "../auth/shared-credentials.js";
import { type NetworkEgressEnvPolicy } from "./network.js";
import { type McpNodeFallbackProvider } from "./node-fallback.js";
import { type McpOAuthRuntimeOptions } from "./oauth.js";
import { type McpConnectionContext } from "./pool.js";
import { McpResourceSubscriptionRegistry } from "./resource-subscriptions.js";
import type { McpProcessRegistry } from "./process-registry.js";
import { type CreateMcpAdapterOptions, type McpServerRecord } from "./mcp-shared.js";

export class McpState {
  readonly adapterInstanceId = randomUUID();

  readonly clientName: string;

  readonly clientVersion: string;

  readonly connectionContext?: McpConnectionContext;

  readonly env?: NodeJS.ProcessEnv;

  readonly logger?: Logger;

  readonly mcpOAuth?: McpOAuthRuntimeOptions;

  readonly network?: NetworkEgressEnvPolicy;

  readonly nodeFallback?: McpNodeFallbackProvider;

  readonly officialMcpAuth?: CreateMcpAdapterOptions["officialMcpAuth"];

  readonly processRegistry?: McpProcessRegistry;

  readonly connectionGenerations = new Map<string, number>();

  credentialStore?: SharedLingCredentialStore;

  /**
   * 官方鉴权失败分类的暂存槽。不能从 error 对象读——SDK 的 version
   * negotiation 会把 OfficialMcpAuthError 重新包装成普通 Error，instanceof 失效；
   * 也不允许按错误文本反解。因此在抛出点写入，failConnection 取用后立即清除。
   */
  readonly lastOfficialAuthKind = new Map<string, OfficialMcpAuthFailureKind>();

  /**
   * span → 服务端 request id。只有官方 MCP 会写入（唯一能看到响应头的地方是 auth fetch
   * wrapper），供 in-band 失败（HTTP 200 + `isError`）把 id 带回 tool result。
   *
   * 用 span 而不是 traceId 作键：traceId 覆盖整个顶层 session，同一 session 的多次调用
   * 共用它，关联会串号；span 是一次 tool call 的粒度。
   *
   * 有界并即取即删：拿不到匹配的 span（如 initialize / tools/list，它们没有 `_meta`）
   * 就让条目自然被挤出，绝不"取最近一次"兜底——那会把上一次调用的 id 贴到这一次的失败上。
   */
  readonly serverRequestIdBySpan = new Map<string, string>();

  readonly connectionDiagnosticByServer = new Map<
    string,
    Pick<McpServerStatus, "failureKind" | "serverRequestId">
  >();

  readonly records = new Map<string, McpServerRecord>();

  /** 内建 stdio server 最近的自动重启时刻；非恢复的连接清零。 */
  readonly builtinRestarts = new Map<string, number[]>();

  /** waitForServer 的授权边界 waiter：启动转为 OAuth pending 时由 onAuthorizationRequired 唤醒。 */
  readonly authorizationWaiters = new Map<string, Set<() => void>>();

  readonly workingDirectory?: string;

  readonly workspaceKey?: string;

  readonly elicitation?: McpElicitationPort;

  readonly notifications?: McpNotificationPort;

  /** 资源订阅登记表 serverName → uri → subscriberKey；唯一 owner，连接层计数。 */
  readonly resourceSubscriptions = new McpResourceSubscriptionRegistry();

  /** tools/list_changed 累计次数，runtime 按此判断是否需要重注册。 */
  /** 每次成功替换某个 server 的工具列表就递增，作为 McpServerToolSnapshot.toolsVersion。 */
  toolsVersionCounter = 0;

  readonly snapshotListeners = new Set<() => void>();

  snapshotNotificationPending = false;

  /** close() 之后迟到的调用错误不能再发起重连。 */
  closed = false;

  /** 每个 server 当前正在执行的工具调用 trace；elicitation 借此归属到会话 / 工具行。 */
  readonly activeCallTraces = new Map<string, McpElicitationTrace>();

  constructor(options: CreateMcpAdapterOptions) {
    this.clientName = options.clientName ?? "ling";
    this.clientVersion = options.clientVersion ?? "0.0.0";
    this.connectionContext = options.connectionContext;
    this.env = options.env;
    this.logger = options.logger?.child({
      ...this.connectionContext,
      module: "adapters.mcp",
    });
    this.mcpOAuth = options.mcpOAuth;
    this.network = options.network;
    this.nodeFallback = options.nodeFallback;
    this.officialMcpAuth = options.officialMcpAuth;
    this.processRegistry = options.processRegistry;
    this.workingDirectory = options.workingDirectory;
    this.workspaceKey = options.workspaceKey;
    this.elicitation = options.elicitation;
    this.notifications = options.notifications;
  }

  readonly appConnectionListeners = new Map<string, Set<() => void>>();
}
