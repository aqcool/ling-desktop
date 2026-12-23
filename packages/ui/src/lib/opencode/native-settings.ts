import { spaceManager } from './native-spaces';
import { accountStatusSchema } from '../account/status';
import { requireLocationPlugins } from './location-plugins';
import { z } from 'zod';
import type { OpenCode } from '@opencode/client';
import type { GuestOpenCodePluginOptionsUpdate } from '@ling/sdk';
import {
  guestSettingsSectionsSchema,
  openCodePluginOptionFieldSchema,
  openCodePluginOptionsObjectSchema,
  openCodePluginOptionsSetPayloadSchema,
} from '@ling/sdk/schemas';
import { directoryHeaders, toOpenCodeDirectory } from './directory-headers';
import { guestMay } from '../guests/capabilities';
import { parseGuestCatalogJson } from '../guests/parse';

export class ReloadPending extends Error {
  constructor(readonly retry: (signal: AbortSignal) => Promise<void>) {
    super('Saved, reload pending');
  }
}

export type NativeEntity = 'agents' | 'commands' | 'skills' | 'snippets' | 'mcp';
type Operation = {
  resource:
    | NativeEntity
    | 'websearch'
    | 'compaction'
    | 'warming'
    | 'behavior'
    | 'context'
    | 'disabled-agents'
    | 'magic-prompts'
    | 'project-starters'
    | 'project-context'
    | 'render-pages'
    | 'render-answer'
    | 'agent-tools'
    | 'workflows'
    | 'notes'
    | 'todos'
    | 'disabled-providers';
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  name?: string;
  value?: Record<string, unknown>;
};
export type PhoneSettings = (operation: Operation, signal: AbortSignal) => Promise<unknown>;
const record = z.record(z.string(), z.unknown());
const nonempty = z.string().min(1);
const entityName = nonempty
  .max(128)
  .regex(/^[\p{L}\p{N}_-][\p{L}\p{N}_.-]*$/u)
  .refine((name) => !['__proto__', 'constructor', 'prototype'].includes(name));
const extensionPluginOptions = z.object({
  delivery: z.enum(['file', 'restart', 'none', 'remote']),
  options: openCodePluginOptionsObjectSchema,
  secretsSet: z.array(z.string()),
  unreadableSecrets: z.array(z.string()).optional(),
  secretStorage: z.enum(['system', 'mounted', 'unavailable', 'locked', 'unsupported', 'starting']).optional(),
  applied: z.boolean().optional(),
});
const rule = z.object({ action: nonempty, resource: nonempty, effect: z.enum(['allow', 'deny', 'ask']) });
const fields = z.object({
  disabled: z.boolean().optional(),
  description: z.string().optional(),
  system: z.string().optional(),
  template: z.string().optional(),
  instructions: z.string().optional(),
  content: z.string().optional(),
  aliases: z.array(z.string()).optional(),
  mode: z.enum(['primary', 'subagent', 'all']).optional(),
  model: z.string().optional(),
  agent: z.string().optional(),
  steps: z.number().optional(),
  subagent: z.boolean().optional(),
  permissions: z.array(rule).optional(),
  color: z.string().optional(),
});
const catalogItem = z.object({
  sourceId: nonempty,
  repoSource: nonempty,
  repoSubpath: z.string().optional(),
  skillDir: z.string(),
  skillName: nonempty,
  description: z.string().nullish(),
  installable: z.boolean(),
  warnings: z.array(z.string()).optional(),
  installed: z.object({ isInstalled: z.boolean() }).optional(),
});
const snippet = z.object({
  name: nonempty,
  content: z.string(),
  aliases: z.array(z.string()).optional(),
  description: z.string().optional(),
});
export type NativeFields = z.infer<typeof fields>;
const safeSettings = z
  .object({
    defaultModel: z.string(),
    defaultAgent: z.string(),
    defaultVariant: z.string(),
    fallbackVariant: z.string(),
    titleModelVariant: z.string(),
    walkthroughModelVariant: z.string(),
    smallModelVariant: z.string(),
    fallbackModel: z.string(),
    smallModelOverride: z.string(),
    smallModelUseDefault: z.boolean(),
    titleModelOverride: z.string(),
    walkthroughModelOverride: z.string(),
    agentControlToolEnabled: z.boolean(),
    agentScheduleToolEnabled: z.boolean(),
    agentWebToolEnabled: z.boolean(),
    agentTerminalToolEnabled: z.boolean(),
    agentActionsToolEnabled: z.boolean(),
    agentImageToolEnabled: z.boolean(),
    agentNotifyToolEnabled: z.boolean(),
    agentUsageToolEnabled: z.boolean(),
    agentKnowledgeToolEnabled: z.boolean(),
    agentRenderToolEnabled: z.boolean(),
    agentSecretToolEnabled: z.boolean(),
    agentMemoryToolEnabled: z.boolean(),
    agentMemoryDreamingEnabled: z.boolean(),
    agentWorkflowToolEnabled: z.boolean(),
    leadsAutoCompact: z.boolean(),
    agentWorkflowFeatureAvailable: z.boolean(),
    agentMemoryFeatureAvailable: z.boolean(),
    routingFeatureAvailable: z.boolean(),
    autoDeleteEnabled: z.boolean(),
    autoDeleteAfterDays: z.number().int().min(1).max(365),
    sessionRetentionOnlyArchived: z.boolean(),
    sessionRetentionIncludeInWork: z.boolean(),
    sessionRetentionAction: z.enum(['archive', 'delete']),
    mergedWorktreeCleanupEnabled: z.boolean(),
    worktreeArchiveOnDoneEnabled: z.boolean(),
    permissionDefaultMode: z.enum(['ask', 'safety', 'auto']),
    messageSearchEnabled: z.boolean(),
    gitmojiEnabled: z.boolean(),
    filesViewShowGitignored: z.boolean(),

    globalBehaviorPrompt: z.string(),
    responseStyleEnabled: z.boolean(),
    responseStylePreset: z.string(),
    responseStyleCustomInstructions: z.string(),
    nativeNotificationsEnabled: z.boolean(),
    suppressMobilePushWhileDesktopActive: z.boolean(),
    notifyOnCompletion: z.boolean(),
    notifyOnQuestion: z.boolean(),
    notifyOnError: z.boolean(),
    notifyOnSubtasks: z.boolean(),
    notifyOnSubagentErrors: z.boolean(),
    notifyOnPullRequests: z.boolean(),
    notifyOnWorkDone: z.boolean(),
    notifyOnWaitingOnYou: z.boolean(),
    nodeAgentSlots: z.number().int(),
    autoIncludesLocal: z.boolean(),
    machinePreviewDomain: z.string(),
    projects: z.array(z.object({ id: nonempty, path: nonempty, name: z.string().nullish() })),
  })
  .partial();
function readSettings(input: unknown) {
  const raw = record.parse(input);
  if (!Object.keys(raw).length) throw new Error('Missing settings');
  return safeSettings.parse(Object.fromEntries(Object.entries(raw).filter(([, value]) => value != null)));
}
export type ComputerSettings = z.output<typeof safeSettings>;

export function nativeSettings(
  baseUrl: string,
  transport: typeof globalThis.fetch,
  phone: PhoneSettings | undefined,
  sdkFor: (directory: string) => ReturnType<typeof OpenCode.make>
) {
  const extensionListeners = new Set<() => void>();
  const extensionsChanged = () => extensionListeners.forEach((listener) => listener());
  const settingsPath = '/api/config/settings?surface=mobile';
  async function remote(path: string, signal: AbortSignal, method = 'GET', body?: unknown, directory?: string) {
    if ((phone && !/^\/api\/guests(?:\/|$)/.test(path)) || signal.aborted) throw new Error('Unavailable');
    const response = await transport(new URL(path, baseUrl), {
      signal,
      method,
      headers: {
        ...directoryHeaders(directory),
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok || signal.aborted) throw new Error('Settings request failed');
    const data: unknown = response.status === 204 ? {} : await response.json();
    if (data && typeof data === 'object' && 'success' in data && data.success === false)
      throw new Error('Change refused');
    return data;
  }
  async function reloadPhoneExtensions(signal: AbortSignal) {
    if (!phone) return false;
    async function retry(signal: AbortSignal) {
      const { updated, reloaded } = z
        .object({ updated: z.boolean(), reloaded: z.boolean().optional() })
        .parse(await remote('/api/guests/opencode-plugin/reload', signal, 'POST', {}));
      if (!updated) throw new Error('Plugin reload failed');
      return reloaded === true;
    }
    try {
      return await retry(signal);
    } catch {
      throw new ReloadPending(async (signal) => { await retry(signal); });
    }
  }
  async function applyExtensionChanges(signal: AbortSignal) {
    extensionsChanged();
    await reloadPhoneExtensions(signal);
  }
  async function config(op: Operation, directory: string, signal: AbortSignal) {
    if (signal.aborted) throw new Error('Cancelled');
    const sdk = sdkFor(directory);
    const { resource, method, name, value } = op;
    if (name !== undefined) entityName.parse(name);
    if (
      !phone &&
      method === 'POST' &&
      ((resource === 'snippets' && name === 'expand') ||
        (resource === 'skills' && (name === 'scan' || name === 'install')))
    )
      throw new Error('Reserved name');
    if (phone) {
      const result = await phone(op, signal);
      // The embedded engine disables filesystem watchers. Retry the reload alone after a committed write.
      if (method !== 'GET' && resource !== 'snippets') {
        const reload = (signal: AbortSignal) => sdk.location.reload({ signal });
        try {
          await reload(signal);
        } catch {
          throw new ReloadPending(reload);
        }
      }
      return result;
    }
    const suffix = method === 'GET' && (resource === 'agents' || resource === 'commands') ? '/config' : '';
    const route = resource === 'mcp' && method === 'GET' ? 'machine-mcp' : resource;
    let path =
      '/api/config/' +
      route +
      (name ? '/' + encodeURIComponent(name) : '') +
      suffix +
      '?directory=' +
      encodeURIComponent(directory);
    if (method === 'DELETE' && (resource === 'skills' || resource === 'commands')) {
      const { source, scope } = z
        .object({
          scope: z.enum(['project', 'user']),
          source: resource === 'commands' ? z.enum(['md', 'json']) : z.enum(['opencode', 'agents', 'claude']),
        })
        .parse(value);
      path += '&scope=' + scope + '&source=' + source;
      if (resource === 'skills') {
        if (
          source !== 'opencode' ||
          typeof value?.installationId !== 'string' ||
          !value.installationId.startsWith('root:')
        )
          throw new Error('Missing skill root');
        path += '&installationId=' + encodeURIComponent(value.installationId);
      }
    }
    return remote(path, signal, method, value, directory);
  }
  function at<T>(directory: string, page: { location: { directory: string }; data: T }) {
    if (toOpenCodeDirectory(page.location.directory) !== toOpenCodeDirectory(directory))
      throw new Error('Unexpected directory');
    return page.data;
  }
  return {
    async pushAllowed(signal: AbortSignal) {
      const result = z.object({ localOnly: z.boolean() }).parse(await remote('/api/push/delivery', signal));
      return !result.localOnly;
    },
    async pushSubscription(
      token: string,
      platform: 'ios' | 'android',
      environment: 'sandbox' | 'production',
      enabled: boolean,
      signal: AbortSignal
    ) {
      const result = z.object({ ok: z.literal(true), localOnly: z.boolean().optional() }).parse(
        await remote('/api/push/apns-token', signal, enabled ? 'POST' : 'DELETE', {
          token: nonempty.parse(token),
          platform,
          environment,
        })
      );
      return !result.localOnly;
    },
    async version(directory: string, signal: AbortSignal) {
      return nonempty.parse((await sdkFor(directory).server.info({ signal })).version);
    },
    async profile(signal: AbortSignal) {
      return readSettings(await remote(settingsPath, signal));
    },
    async patch(change: ComputerSettings, signal: AbortSignal) {
      const update = safeSettings
        .omit({
          projects: true,
          routingFeatureAvailable: true,
          agentMemoryFeatureAvailable: true,
          agentWorkflowFeatureAvailable: true,
        })
        .strict()
        .parse(change);
      const result = readSettings(await remote(settingsPath, signal, 'PUT', update));
      for (const [key, value] of Object.entries(update)) {
        if (Reflect.get(result, key) !== value && !(value === '' && Reflect.get(result, key) == null))
          throw new Error('Setting was not applied');
      }
      return result;
    },
    async context(directory: string, signal: AbortSignal) {
      if (phone)
        return z
          .object({
            compaction: z.object({
              auto: z.boolean().optional(),
              background: z.boolean().optional(),
              buffer: z.union([z.string(), z.number()]).optional(),
              keep: z.object({ tokens: z.number().optional() }).optional(),
            }),
            warming: z.boolean().optional(),
            selection: z.union([z.literal(false), nonempty]).nullable(),
          })
          .parse(await config({ resource: 'context', method: 'GET' }, directory, signal));
      const entries = await sdkFor(directory).config.get(undefined, { signal });
      let warming: boolean | undefined,
        selection: false | string | null = null;
      let compaction: { auto?: boolean; background?: boolean; buffer?: number | string; keep?: { tokens?: number } } =
        {};
      for (const entry of entries) {
        if (entry.type !== 'document') continue;
        const { info } = entry;
        if (info.compaction) compaction = { ...compaction, ...info.compaction };
        if (info.warming !== undefined) warming = info.warming !== false;
        if (info.websearch !== undefined) selection = info.websearch === false ? false : info.websearch.provider;
      }
      return { compaction, warming, selection };
    },
    async change(
      directory: string,
      resource: 'websearch' | 'compaction' | 'warming',
      value: Record<string, unknown>,
      signal: AbortSignal
    ) {
      await config({ resource, value, method: 'PUT' }, directory, signal);
    },
    async instructions(directory: string, signal: AbortSignal) {
      if (!phone) {
        const file = z
          .object({ content: z.string(), exists: z.boolean() })
          .parse(await remote('/api/behavior/agents-md', signal, 'GET', undefined, directory));
        return file.exists ? file.content : null;
      }
      return z
        .object({ text: z.string() })
        .parse(await config({ resource: 'behavior', method: 'GET' }, directory, signal)).text;
    },
    async writeInstructions(directory: string, text: string, previous: string | null, signal: AbortSignal) {
      if (!phone) {
        const content = text && !text.endsWith('\n') ? text + '\n' : text;
        // A paired computer can commit the file before a dropped connection loses the reply.
        try {
          await remote('/api/behavior/agents-md', signal, 'PUT', { content, expectedContent: previous }, directory);
        } catch (error) {
          if (signal.aborted || (await this.instructions(directory, signal)) !== content) throw error;
        }
        const mirror = async (signal: AbortSignal) => {
          if ((await this.instructions(directory, signal)) !== content) throw new Error('Instructions changed');
          await remote(
            '/api/behavior/settings?surface=mobile',
            signal,
            'PUT',
            { globalBehaviorPrompt: content },
            directory
          );
        };
        try {
          await mirror(signal);
        } catch {
          throw new ReloadPending(mirror);
        }
        return;
      }
      await config({ resource: 'behavior', method: 'PUT', value: { text, previous } }, directory, signal);
    },
    async websearch(directory: string, signal: AbortSignal) {
      return at(directory, await sdkFor(directory).websearch.providers(undefined, { signal })).map(({ id, name }) => ({
        id,
        name,
      }));
    },
    async snippets(directory: string, signal: AbortSignal) {
      return snippet.array().parse(await config({ resource: 'snippets', method: 'GET' }, directory, signal));
    },
    async disabledAgents(directory: string, signal: AbortSignal) {
      return z
        .object({ agents: z.array(z.object({ name: nonempty, description: z.string().optional() })) })
        .parse(await config({ resource: 'disabled-agents', method: 'GET' }, directory, signal)).agents;
    },
    async providers(directory: string, signal: AbortSignal) {
      const sdk = sdkFor(directory);
      await requireLocationPlugins([sdk], () => !signal.aborted);
      return at(directory, await sdk.provider.list(undefined, { signal })).map(
        ({ id, name, integrationID, activation }) => ({ id, name, integrationID, activation })
      );
    },
    async disabledProviders(directory: string, signal: AbortSignal) {
      return z
        .object({ providers: z.array(nonempty), enterpriseMode: z.boolean().optional() })
        .parse(
          phone
            ? await config({ resource: 'disabled-providers', method: 'GET' }, directory, signal)
            : await remote('/api/provider/disabled', signal)
        );
    },
    async disableProvider(directory: string, name: string, disabled: boolean, signal: AbortSignal) {
      entityName.parse(name);
      const result = phone
        ? await config({ resource: 'disabled-providers', name, method: 'PUT', value: { disabled } }, directory, signal)
        : await remote('/api/provider/' + encodeURIComponent(name) + '/disabled', signal, 'PUT', { disabled });
      if (
        z
          .object({ providers: z.array(nonempty) })
          .parse(result)
          .providers.includes(name) !== disabled
      )
        throw new Error('Provider change refused');
    },
    async entries(directory: string, resource: NativeEntity, signal: AbortSignal) {
      const sdk = sdkFor(directory);
      if (resource !== 'snippets') await requireLocationPlugins([sdk], () => !signal.aborted);
      if (resource === 'agents')
        return at(directory, await sdk.agent.list(undefined, { signal })).map((a) => ({
          name: a.id,
          detail: a.description,
        }));
      if (resource === 'commands')
        return at(directory, await sdk.command.list(undefined, { signal })).map((a) => ({
          name: a.name,
          detail: a.description,
        }));
      if (resource === 'skills')
        return at(directory, await sdk.skill.list(undefined, { signal })).map((a) => ({
          name: a.name,
          detail: a.description,
        }));
      if (resource === 'mcp')
        return at(directory, await sdk.mcp.list(undefined, { signal })).map((a) => ({
          name: a.name,
          detail: a.status.status,
        }));
      return snippet
        .array()
        .parse(await config({ resource, method: 'GET' }, directory, signal))
        .map((a) => ({ name: a.name, detail: a.description }));
    },
    async servers(directory: string, signal: AbortSignal) {
      return z
        .array(z.object({ name: nonempty, disabled: z.boolean().optional(), type: z.enum(['remote', 'local']) }))
        .parse(await config({ resource: 'mcp', method: 'GET' }, directory, signal));
    },
    async entity(directory: string, resource: NativeEntity, name: string, signal: AbortSignal) {
      const result = record.parse(await config({ resource, name, method: 'GET' }, directory, signal));
      const raw =
        resource === 'skills'
          ? record.parse(result.sources).md
          : resource === 'snippets' || resource === 'mcp'
          ? result
          : result.config;
      const metadata = resource === 'skills' ? record.parse(raw) : result;
      const source = metadata.scope ?? metadata.source;
      // A legacy skill/ file and a skills/ directory can coexist. Only the file identifies the selected root.
      const targetPath = resource === 'skills' && typeof metadata.path === 'string' ? metadata.path : undefined;
      const file = targetPath?.replaceAll('\\', '/');
      const suffix = '/' + name + '/SKILL.md';
      const installationId =
        metadata.source === 'opencode' && file?.endsWith(suffix) ? 'root:' + file.slice(0, -suffix.length) : undefined;
      const scopedDelete =
        resource === 'commands' ? !!phone || result.scopedDelete === true : resource !== 'skills' || !!installationId;
      return {
        fields: fields.parse(raw),
        builtInMode: fields.shape.mode.parse(result.builtInMode),
        scopedDelete,
        source: typeof metadata.source === 'string' ? metadata.source : undefined,
        installationId,
        targetPath,
        scope: typeof source === 'string' ? source : undefined,
        revision: typeof result.revision === 'string' ? result.revision : undefined,
      };
    },
    async save(
      directory: string,
      resource: NativeEntity,
      name: string,
      method: 'POST' | 'PATCH' | 'DELETE',
      value: Record<string, unknown> | undefined,
      signal: AbortSignal
    ) {
      if (resource === 'mcp' && method === 'POST') {
        const url = new URL(nonempty.parse(value?.url));
        if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash)
          throw new Error('Invalid MCP address');
      }
      await config({ resource, name, method, value }, directory, signal);
    },
    async mcp(directory: string, server: string, enable: boolean, signal: AbortSignal) {
      const sdk = sdkFor(directory);
      if (enable) await sdk.experimental.mcp.connect({ server }, { signal });
      else await sdk.experimental.mcp.disconnect({ server }, { signal });
    },
    async pluginUpdates(directory: string, signal: AbortSignal) {
      return at(directory, await sdkFor(directory).plugin.check(undefined, { signal })).flatMap((item) =>
        item.source.type === 'package' && item.source.outdated ? [item.source.target] : []
      );
    },
    async updatePlugin(directory: string, target: string, signal: AbortSignal) {
      await sdkFor(directory).plugin.update({ targets: [target] }, { signal });
    },
    async account(signal: AbortSignal) {
      return accountStatusSchema.parse(await remote('/api/ling-account/status', signal));
    },
    async modes(signal: AbortSignal) {
      const mode = z.enum(['ask', 'safety', 'auto']);
      const policy = z
        .object({ permissionModes: z.array(mode).nullish(), permissionDefaultMode: mode.nullish() })
        .parse(await remote('/api/ling/enterprise-policy', signal));
      const routing = z
        .object({ available: z.boolean(), jevAvailable: z.boolean().default(true) })
        .parse(await remote('/api/routing', signal));
      return {
        forced: policy.permissionDefaultMode,
        allowed: mode.options.filter(
          (m) =>
            m === 'ask' ||
            ((m !== 'safety' || (routing.available && routing.jevAvailable)) &&
              (!policy.permissionModes || policy.permissionModes.includes(m)))
        ),
      };
    },
    async environment(project: string | undefined, signal: AbortSignal) {
      const path = project
        ? '/api/environment/projects/' + encodeURIComponent(entityName.parse(project))
        : '/api/environment';
      const result = z
        .object({ names: z.array(nonempty), secrets: z.array(nonempty), agents: z.boolean().optional() })
        .parse(await remote(path, signal));
      return { names: result.names, secrets: result.secrets.length, agents: result.agents };
    },
    async projectEnvironment(project: string, agents: boolean, signal: AbortSignal) {
      const path = '/api/environment/projects/' + encodeURIComponent(entityName.parse(project));
      const result = z.object({ agents: z.boolean() }).parse(await remote(path, signal, 'PUT', { agents }));
      if (result.agents !== agents) throw new Error('Environment not updated');
    },
    async sourceControl(signal: AbortSignal) {
      return z
        .object({
          instances: z.array(
            z.object({ provider: nonempty, instance: nonempty, instanceSshUrl: z.string().nullish() })
          ),
          unavailableProviders: z.array(nonempty).optional(),
        })
        .parse(await remote('/api/source-control/instances', signal));
    },
    async trackers(signal: AbortSignal) {
      return z
        .object({ providers: z.array(z.object({ id: nonempty, name: nonempty })) })
        .parse(await remote('/api/tracker/providers', signal)).providers;
    },
    async trackerStatus(id: string, signal: AbortSignal) {
      return z
        .object({ connected: z.boolean() })
        .parse(await remote('/api/tracker/' + encodeURIComponent(entityName.parse(id)) + '/auth/status', signal))
        .connected;
    },
    async devices(signal: AbortSignal) {
      return z
        .object({
          clients: z.array(
            z.object({
              label: z.string().nullish(),
              deviceName: z.string().nullish(),
              devicePlatform: z.string().nullish(),
              lastTransport: z.string().nullish(),
            })
          ),
        })
        .parse(await remote('/api/client-auth/clients', signal)).clients;
    },
    async tunnel(signal: AbortSignal) {
      return z
        .object({ active: z.boolean(), mode: nonempty, provider: nonempty })
        .parse(await remote('/api/ling/tunnel/status', signal));
    },
    async git(signal: AbortSignal) {
      return z
        .array(z.object({ id: nonempty, name: z.string(), userEmail: z.string(), transport: z.string() }))
        .parse(await remote('/api/git/identities', signal));
    },
    onExtensionsChanged(listener: () => void) {
      extensionListeners.add(listener);
      return () => {
        extensionListeners.delete(listener);
      };
    },
    async uploadExtension(bytes: ArrayBuffer, signal: AbortSignal) {
      if (!phone || signal.aborted) throw new Error('Unavailable');
      const response = await transport(new URL('/api/guests/upload', baseUrl), {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: bytes,
        signal,
      });
      if (!response.ok) throw new Error('Installation failed');
      await applyExtensionChanges(signal);
    },
    async grantExtension(id: string, granted: string[], signal: AbortSignal) {
      if (!phone) throw new Error('Unavailable');
      await remote('/api/guests/' + encodeURIComponent(entityName.parse(id)) + '/capabilities', signal, 'PUT', {
        granted,
      });
      await applyExtensionChanges(signal);
    },
    async removeExtension(id: string, signal: AbortSignal) {
      if (!phone) throw new Error('Unavailable');
      await remote('/api/guests/' + encodeURIComponent(entityName.parse(id)), signal, 'DELETE');
      await applyExtensionChanges(signal);
    },
    async extensions(signal: AbortSignal) {
      return z
        .object({
          guests: z.array(
            z.object({
              id: nonempty,
              name: nonempty,
              enabled: z.boolean(),
              source: z.string().optional(),
              version: z.string().optional(),
              notifyEnabled: z.boolean().optional(),
              opencodePlugin: z.literal(true).optional().catch(undefined),
              opencodePluginOptions: z.array(openCodePluginOptionFieldSchema).optional().catch(undefined),
              service: z.object({ granted: z.boolean() }).optional(),
              settings: guestSettingsSectionsSchema.optional(),
              capabilities: z.object({ requested: z.array(nonempty), granted: z.array(nonempty) }).optional(),
            })
          ),
        })
        .parse(await remote('/api/guests', signal)).guests;
    },
    async notifyExtension(id: string, enabled: boolean, signal: AbortSignal) {
      await remote('/api/guests/' + encodeURIComponent(entityName.parse(id)) + '/notify-enabled', signal, 'PUT', {
        enabled,
      });
      extensionsChanged();
    },
    async extensionServiceStatus(id: string, signal: AbortSignal) {
      return z
        .object({ status: z.enum(['stopped', 'starting', 'ready', 'failed']) })
        .parse(await remote('/api/guests/' + encodeURIComponent(entityName.parse(id)) + '/service/status', signal))
        .status;
    },
    async readExtensionSettings(id: string, signal: AbortSignal) {
      return z
        .object({
          settings: z.record(z.string(), z.string()),
          secretsSet: z.array(z.string()),
        })
        .parse(await remote('/api/guests/' + encodeURIComponent(entityName.parse(id)) + '/oauth/status', signal));
    },
    async writeExtensionSetting(
      id: string,
      field: { id: string; value: string; secret: boolean },
      signal: AbortSignal
    ) {
      const data = z
        .object({
          settings: z.record(z.string(), z.string()),
          secretsSet: z.array(z.string()),
        })
        .parse(
          await remote('/api/guests/' + encodeURIComponent(entityName.parse(id)) + '/settings', signal, 'PATCH', field)
        );
      extensionsChanged();
      return data;
    },
    async enableExtension(id: string, enabled: boolean, signal: AbortSignal) {
      await remote('/api/guests/' + encodeURIComponent(entityName.parse(id)) + '/enabled', signal, 'PUT', { enabled });
      await applyExtensionChanges(signal);
    },
    async readExtensionPluginOptions(id: string, signal: AbortSignal) {
      const receipt = extensionPluginOptions.parse(
        await remote('/api/guests/' + encodeURIComponent(entityName.parse(id)) + '/opencode-plugin/options', signal)
      );
      return { kind: 'opencode-plugin-options' as const, ...receipt };
    },
    async writeExtensionPluginOptions(id: string, value: GuestOpenCodePluginOptionsUpdate, signal: AbortSignal) {
      const receipt = extensionPluginOptions.parse(
        await remote(
          '/api/guests/' + encodeURIComponent(entityName.parse(id)) + '/opencode-plugin/options',
          signal,
          'PUT',
          openCodePluginOptionsSetPayloadSchema.parse(value)
        )
      );
      if (await reloadPhoneExtensions(signal) && receipt.applied === false) {
        try {
          const catalog = parseGuestCatalogJson(JSON.stringify(await remote('/api/guests', signal)));
          const current = catalog?.guests.find((guest) => guest.id === id);
          receipt.applied = !!current?.opencodePlugin && guestMay(current, 'opencodePlugin');
        } catch {
          // The write completed. Without a current catalog, leave the original receipt intact.
        }
      }
      return { kind: 'opencode-plugin-options' as const, ...receipt };
    },
    async usage(signal: AbortSignal) {
      const { providers } = z
        .object({ providers: z.array(nonempty) })
        .parse(await remote('/api/quota/providers', signal));
      return providers;
    },
    async quota(provider: string, signal: AbortSignal) {
      const window = z.object({
        usedPercent: z.number().nullish(),
        valueLabel: z.string().optional(),
        resetAtFormatted: z.string().nullish(),
      });
      const result = z
        .object({ ok: z.boolean(), usage: z.object({ windows: z.record(z.string(), window) }).nullable() })
        .parse(await remote('/api/quota/' + encodeURIComponent(entityName.parse(provider)), signal));
      if (!result.ok || !result.usage) throw new Error('Quota unavailable');
      return Object.entries(result.usage.windows);
    },
    async routing(signal: AbortSignal) {
      return z
        .object({
          available: z.boolean(),
          autoReady: z.boolean(),
          enterpriseMode: z.boolean().optional(),
          config: z
            .object({
              enabled: z.boolean(),
              preserveCache: z.boolean().optional(),
              minConfidence: z.number(),
              categories: z.array(z.object({ id: nonempty, name: nonempty }).passthrough()),
            })
            .passthrough()
            .nullable(),
        })
        .parse(await remote('/api/routing', signal));
    },
    async setRouting(key: 'enabled' | 'preserveCache', enabled: boolean, signal: AbortSignal) {
      const state = await this.routing(signal);
      if (!state.available || !state.config || state.enterpriseMode) throw new Error('Routing unavailable');
      await remote('/api/routing', signal, 'PUT', { config: { ...state.config, [key]: enabled } });
    },
    async catalog(directory: string, signal: AbortSignal) {
      return z
        .object({
          ok: z.literal(true),
          sources: z.array(z.object({ id: nonempty, label: z.string().optional(), name: z.string().optional() })),
        })
        .parse(
          await remote(
            '/api/config/skills/catalog?directory=' + encodeURIComponent(directory),
            signal,
            'GET',
            undefined,
            directory
          )
        ).sources;
    },
    async catalogItems(directory: string, source: string, signal: AbortSignal) {
      const path =
        '/api/config/skills/catalog/source?sourceId=' +
        encodeURIComponent(source) +
        '&directory=' +
        encodeURIComponent(directory);
      return z
        .object({ ok: z.literal(true), items: z.array(catalogItem) })
        .parse(await remote(path, signal, 'GET', undefined, directory)).items;
    },
    async installSkill(directory: string, item: z.output<typeof catalogItem>, signal: AbortSignal) {
      if (!item.installable || item.installed?.isInstalled) throw new Error('Unavailable');
      const body = {
        source: item.repoSource,
        subpath: item.repoSubpath,
        sourceId: item.sourceId,
        scope: 'user',
        selections: [{ skillDir: item.skillDir }],
        conflictPolicy: 'prompt',
      };
      z.object({ ok: z.literal(true), installed: z.array(z.unknown()).nonempty() }).parse(
        await remote(
          '/api/config/skills/install?directory=' + encodeURIComponent(directory),
          signal,
          'POST',
          body,
          directory
        )
      );
    },
    async spaces(signal: AbortSignal) {
      return z
        .discriminatedUnion('enabled', [
          z.object({ enabled: z.literal(false) }),
          z.object({
            enabled: z.literal(true),
            spaces: z.array(z.object({ id: nonempty, name: z.string(), state: z.string() })).nullable(),
          }),
        ])
        .parse(await remote('/api/ling/spaces/switch', signal));
    },
    spaceManager: spaceManager(remote),
    async setSpaces(enabled: boolean, signal: AbortSignal) {
      const result = z
        .object({ enabled: z.boolean(), stillRunning: z.array(z.unknown()), unknown: z.unknown().optional() })
        .parse(await remote('/api/ling/spaces/switch', signal, 'PUT', { enabled }));
      if (result.enabled !== enabled || result.unknown || result.stillRunning.length)
        throw new Error('Incomplete change');
    },
    async plugins(directory: string, signal: AbortSignal) {
      const item = z.object({ id: nonempty, switchState: z.string().optional() });
      const path = '/api/config/plugins?directory=' + encodeURIComponent(directory);
      return z
        .object({
          entries: z.array(item.extend({ spec: nonempty })),
          files: z.array(item.extend({ fileName: nonempty })),
        })
        .parse(await remote(path, signal, 'GET', undefined, directory));
    },
    async enablePlugin(directory: string, kind: 'file' | 'entry', id: string, enabled: boolean, signal: AbortSignal) {
      if (id === '.' || id === '..') throw new Error('Invalid plugin');
      const path =
        '/api/config/plugins/' +
        kind +
        '/' +
        encodeURIComponent(id) +
        '/enabled?directory=' +
        encodeURIComponent(directory);
      await remote(path, signal, 'PUT', { enabled }, directory);
    },
    async installPlugin(directory: string, spec: string, signal: AbortSignal) {
      if (!/^(?:@[\w.-]+\/)?[\w-][\w.-]*(?:@[\w.-]+)?$/.test(spec)) throw new Error('Expected a package');
      await remote(
        '/api/config/plugins/entry?directory=' + encodeURIComponent(directory),
        signal,
        'POST',
        { spec, scope: 'user' },
        directory
      );
    },
    async agentTools(
      signal: AbortSignal,
      change?: {
        name: 'agentWorkflowToolEnabled' | 'agentKnowledgeToolEnabled' | 'agentRenderToolEnabled';
        enabled: boolean;
      }
    ) {
      if (!phone) throw new Error('Phone required');
      return z
        .object({
          agentWorkflowToolEnabled: z.boolean(),
          agentKnowledgeToolEnabled: z.boolean(),
          agentRenderToolEnabled: z.boolean(),
          restart: z.boolean(),
        })
        .parse(
          await phone(
            change
              ? { resource: 'agent-tools', method: 'PATCH', name: change.name, value: { enabled: change.enabled } }
              : { resource: 'agent-tools', method: 'GET' },
            signal
          )
        );
    },
    async prompts(signal: AbortSignal) {
      return z
        .object({ overrides: z.record(z.string(), z.string()) })
        .parse(
          phone
            ? await phone({ resource: 'magic-prompts', method: 'GET' }, signal)
            : await remote('/api/magic-prompts', signal)
        ).overrides;
    },
    async prompt(key: string, text: string | null, signal: AbortSignal) {
      if (phone) {
        const result = await phone(
          {
            resource: 'magic-prompts',
            name: entityName.parse(key),
            method: text === null ? 'DELETE' : 'PUT',
            value: text === null ? undefined : { text },
          },
          signal
        );
        const saved = z.object({ overrides: z.record(z.string(), z.string()) }).parse(result);
        if ((saved.overrides[key] ?? null) !== text) throw new Error('Prompt changed');
        return;
      }
      await remote(
        '/api/magic-prompts/' + encodeURIComponent(entityName.parse(key)),
        signal,
        text === null ? 'DELETE' : 'PUT',
        text === null ? undefined : { text }
      );
    },
  };
}
