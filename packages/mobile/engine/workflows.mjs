import fsPromises from 'node:fs/promises';
import path from 'node:path';
import { iosWorkspace } from '../../ui/src/lib/opencode/native-workspace.ts';
import { createWorkflowAgentSessions } from '../../web/server/lib/workflows/agent-session.ts';
import { createWorkflowRuntime, lightenWorkflowRun } from '../../web/server/lib/workflows/runtime.ts';
import { createWorkflowRunStore } from '../../web/server/lib/workflows/store.ts';

// Saved scripts live under .ling/workflows. Resolve only ordinary files inside this workspace.
function workspaceFiles(workspace) {
  async function checked(file) {
    const relative = path.relative(workspace, file);
    if (relative !== '.ling/workflows' && !/^\.ling\/workflows\/[a-z0-9][a-z0-9-]{0,63}\.js$/.test(relative))
      throw new Error('Invalid workflow path');
    if ((await fsPromises.realpath(workspace)) !== workspace) throw new Error('Workspace changed');
    for (const part of new Set(['.ling', '.ling/workflows', relative])) {
      try {
        if ((await fsPromises.lstat(path.join(workspace, part))).isSymbolicLink())
          throw new Error('Invalid workflow path');
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
    }
    return file;
  }
  return {
    access: async (file) => fsPromises.access(await checked(file)),
    readFile: async (file, encoding) => fsPromises.readFile(await checked(file), encoding),
    writeFile: async (file, text, encoding) => fsPromises.writeFile(await checked(file), text, encoding),
    mkdir: async (file, options) => fsPromises.mkdir(await checked(file), options),
    readdir: async (file) => fsPromises.readdir(await checked(file)),
  };
}

export async function startWorkflows(auth, globalEventHub, workspace, isEnabled, onQuestionChange) {
  const agentSessions = createWorkflowAgentSessions({ ...auth, globalEventHub });
  const store = createWorkflowRunStore({ fsPromises, path, dataDir: auth.dataDir, lighten: lightenWorkflowRun });
  // The phone has a single runtime. Never resume a run against an obsolete container path.
  const runtime = createWorkflowRuntime({
    store: {
      ...store,
      list: async () => (await store.list()).filter((row) => row.directory === workspace),
      async get(id) {
        const row = await store.get(id);
        return row?.directory === workspace ? row : null;
      },
    },
    fsPromises: workspaceFiles(workspace),
    path,
    agentSessions,
    postSynthetic: agentSessions.postSynthetic,
    isEnabled,
    onQuestionChange,
    readProcessStart: async () => null,
    isProcessAlive: () => false,
  });
  await runtime.start();
  if (isEnabled()) await runtime.resumeInterrupted();
  void runtime.deliverPending();
  globalEventHub.subscribeStatus(() => void runtime.deliverPending());

  const container = iosWorkspace.exec(workspace)?.[1];
  const previous = container
    ? (await store.list()).filter(
        (row) => row.directory !== workspace && iosWorkspace.exec(row.directory)?.[1] === container
      )
    : [];
  let moving = Promise.resolve();
  // The caller verifies the current session with OpenCode before rebinding its private records.
  async function bind(sessionId) {
    if (!previous.some((row) => row.parentSessionId === sessionId)) return;
    const work = moving.then(async () => {
      for (const prior of previous.filter((row) => row.parentSessionId === sessionId)) {
        const row = await store.get(prior.id);
        if (row?.parentSessionId === sessionId && row.directory === prior.directory) {
          const next = { ...row, directory: workspace };
          // A relocated script must not run against a different path without a user resume.
          if (next.state === 'running' || (next.state === 'waiting' && next.wakePending)) {
            next.state = 'stopped';
            next.endedAt = Date.now();
            next.error = 'Workspace moved. Resume to continue.';
          }
          await store.save(next);
        }
        previous.splice(previous.indexOf(prior), 1);
      }
      if (isEnabled()) await runtime.resumeInterrupted();
      void runtime.deliverPending();
    });
    moving = work.catch(() => {});
    return work;
  }
  return { ...runtime, bind };
}
