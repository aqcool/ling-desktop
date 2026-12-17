import { getAgentDir } from "@earendil-works/pi-coding-agent";
import { globalMemory, piMemoryStore, projectMemory } from "@ling/shared/pi-memory";
import type { IMemoryService } from "./memory.js";

export function createMemoryService(): IMemoryService {
  const store = piMemoryStore(getAgentDir());
  return {
    async list({ projects }) {
      const entries = await store.list();
      const scopes = new Map([[globalMemory.scope, globalMemory]]);
      for (const project of projects) {
        if (!project.workspacePath) continue;
        const scope = projectMemory(project.workspacePath, project.workspaceIdentity);
        scopes.set(scope.scope, scope);
      }
      for (const { scope, label } of entries)
        if (!scopes.has(scope)) scopes.set(scope, { scope, label });
      return { scopes: Array.from(scopes.values()), entries };
    },
    add: ({ target, text }) => store.add(target, text),
    remove: (key) => store.remove(key),
  };
}
