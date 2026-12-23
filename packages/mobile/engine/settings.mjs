// Loaded only after the embedded runtime has selected its private XDG directories.
import fs from 'node:fs';
import path from 'node:path';
import { OPENCODE_CONFIG_DIR, readConfigLayers } from '../../web/server/lib/opencode/config-files.ts';
import { writePrivateFileAtomic } from '../../web/server/lib/opencode/atomic-write.ts';
import { readDisabledProviders, setProviderDisabled } from '../../web/server/lib/opencode/providers.ts';
import {
  listDisabledAgents,
  createAgent,
  getAgentConfig,
  updateAgent,
  deleteAgent,
} from '../../web/server/lib/opencode/agents.ts';
import {
  createCommand,
  getCommandConfig,
  updateCommand,
  deleteCommand,
} from '../../web/server/lib/opencode/commands.ts';
import { createSkill, getSkillSources, updateSkill, deleteSkill } from '../../web/server/lib/opencode/skills.ts';
import {
  createSnippet,
  updateSnippet,
  deleteSnippet,
  getSnippet,
  listSnippets,
} from '../../web/server/lib/snippets/snippets.ts';
import { publicMachineMcp } from '../../web/server/lib/opencode/machine-mcp.ts';
import {
  getMcpConfig,
  listMcpConfigs,
  updateMcpConfig,
  createMcpConfig,
  deleteMcpConfig,
} from '../../web/server/lib/opencode/mcp.ts';
import { compactionUpdateSchema, parseWebSearchSelection } from '../../web/server/lib/opencode/config-v2.ts';
import {
  setCompactionSettings,
  setWebSearchSelection,
  setWarmingEnabled,
} from '../../web/server/lib/opencode/websearch-config.ts';

const projectResources = new Set(['magic-prompts', 'project-starters', 'project-context', 'notes', 'todos']);
const instructions = path.join(OPENCODE_CONFIG_DIR, 'AGENTS.md');
function readInstructions() {
  try {
    if (!fs.lstatSync(instructions).isFile()) throw new Error('Invalid instructions');
    return fs.readFileSync(instructions, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return '';
    throw error;
  }
}
const files = {
  agents: {
    read: getAgentConfig,
    create: createAgent,
    edit: updateAgent,
    remove: deleteAgent,
    keys: ['disabled', 'system', 'description', 'mode', 'steps', 'model', 'color'],
  },
  commands: {
    read: getCommandConfig,
    create: createCommand,
    edit: updateCommand,
    remove: deleteCommand,
    keys: ['description', 'template', 'agent', 'model', 'subagent'],
  },
  skills: {
    read: async (name) => ({ sources: await getSkillSources(name, null) }),
    create: createSkill,
    edit: updateSkill,
    remove: deleteSkill,
    keys: ['description', 'instructions'],
  },
  snippets: {
    read: getSnippet,
    create: createSnippet,
    edit: updateSnippet,
    remove: deleteSnippet,
    keys: ['description', 'aliases', 'content'],
  },
};

// The native client cannot choose a path, working directory or arbitrary config key.
export async function phoneSettings({ method, resource, name, value }) {
  if (projectResources.has(resource)) {
    const { localProject } = await import('./project.mjs');
    return localProject().request({ method, resource, name, value });
  }
  if (['render-pages', 'render-answer', 'agent-tools', 'workflows'].includes(resource)) {
    const { agentRequest } = await import('./agent-tools.mjs');
    return agentRequest({ method, resource, name, value });
  }
  if (resource === 'disabled-agents' && method === 'GET')
    return { agents: listDisabledAgents(null).map(({ name, description }) => ({ name, description })) };
  if (resource === 'disabled-providers') {
    if (method === 'GET') return { providers: readDisabledProviders(null) };
    if (method !== 'PUT' || typeof value?.disabled !== 'boolean' || typeof name !== 'string')
      throw new Error('Invalid provider');
    return { providers: setProviderDisabled(name, value.disabled, null) };
  }
  if (resource === 'context' && method === 'GET') {
    const { mergedConfig, layerErrors } = readConfigLayers(null);
    if (layerErrors.length) throw new Error('Invalid configuration');
    const { compaction, warming, websearch } = mergedConfig;
    return {
      compaction: {
        auto: compaction?.auto,
        background: compaction?.background,
        buffer: compaction?.buffer,
        keep: { tokens: compaction?.keep?.tokens },
      },
      warming: warming === undefined ? undefined : warming !== false,
      selection: websearch === false ? false : websearch?.provider ?? null,
    };
  }
  if (resource === 'behavior') {
    const current = readInstructions();
    if (method === 'GET') return { text: current };
    if (method === 'PUT' && value?.text === current) return {};
    if (method !== 'PUT' || value.previous !== current || typeof value.text !== 'string')
      throw new Error('Stale instructions');
    fs.mkdirSync(OPENCODE_CONFIG_DIR, { recursive: true, mode: 0o700 });
    writePrivateFileAtomic(instructions, value.text);
    return {};
  }
  if (method === 'PUT') {
    if (resource === 'compaction') return setCompactionSettings(compactionUpdateSchema.parse(value));
    if (resource === 'warming' && typeof value.enabled === 'boolean') return setWarmingEnabled(value.enabled);
    if (resource === 'websearch') {
      const selection = parseWebSearchSelection(value.selection);
      if (selection !== undefined) return setWebSearchSelection(selection);
    }
    throw new Error('Invalid preference');
  }
  if (resource === 'mcp' && method === 'GET' && !name) return listMcpConfigs(null).map(publicMachineMcp);
  if (resource === 'snippets' && !name && method === 'GET') return listSnippets(null);
  if (
    typeof name !== 'string' ||
    !/^[\p{L}\p{N}_-][\p{L}\p{N}_.-]{0,127}$/u.test(name) ||
    ['__proto__', 'constructor', 'prototype'].includes(name)
  )
    throw new Error('Invalid name');
  if (resource === 'mcp') {
    if (method === 'GET') return publicMachineMcp(getMcpConfig(name, null));
    if (method === 'PATCH' && typeof value?.disabled === 'boolean')
      return updateMcpConfig(name, { disabled: value.disabled }, null);
    if (method === 'DELETE') return deleteMcpConfig(name, null);
    if (method !== 'POST') throw new Error('Invalid MCP request');
    const url = new URL(value.url);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash)
      throw new Error('Invalid MCP address');
    return createMcpConfig(name, { type: 'remote', url: url.href }, null, 'user');
  }
  if (!Object.hasOwn(files, resource)) throw new Error('Unknown setting');
  const entity = files[resource];
  if (method === 'GET') {
    const result = await entity.read(name, null);
    if (resource === 'agents') {
      const { scope, revision, source, config } = result;
      return {
        scope,
        revision,
        builtInMode: result.builtInMode,
        source,
        config: Object.fromEntries(
          entity.keys.filter((key) => Object.hasOwn(config, key)).map((key) => [key, config[key]])
        ),
      };
    }
    return result;
  }
  if (method === 'DELETE') {
    const current = await entity.read(name, null);
    if (current?.source === 'none' || (resource === 'skills' && current.sources.md.scope !== 'user'))
      throw new Error('Not a user file');
    if (resource === 'skills') {
      const { scope, source, path: file } = current.sources.md;
      if (
        !file ||
        path.basename(path.dirname(file)) !== name ||
        source !== 'opencode' ||
        value?.scope !== scope ||
        value?.source !== source
      )
        throw new Error('Unexpected skill location');
      const installationId = 'root:' + path.dirname(path.dirname(file));
      if (value?.installationId !== installationId) throw new Error('Skill root changed');
      deleteSkill(name, null, { scope, source, installationId });
    } else if (resource === 'commands') {
      if (value?.scope !== 'user' || !['md', 'json'].includes(value?.source))
        throw new Error('Unexpected command location');
      deleteCommand(name, null, { scope: 'user', source: value.source });
    } else await entity.remove(name, null);
    return {};
  }
  if (!['POST', 'PATCH'].includes(method) || !value || typeof value !== 'object') throw new Error('Invalid write');
  const data = Object.fromEntries(
    entity.keys.filter((key) => Object.hasOwn(value, key)).map((key) => [key, value[key]])
  );
  if (method === 'POST') await entity.create(name, data, null);
  else await entity.edit(name, data, null);
  return {};
}
