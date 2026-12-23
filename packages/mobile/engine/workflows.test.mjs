import { expect, test } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { startWorkflows } from './workflows.mjs';

test('a disabled engine keeps proposals and rebinds only the opened parent after an iOS container move', async () => {
  const dataDir = await mkdtemp(path.join(tmpdir(), 'ling-runs-'));
  try {
    const delivered = [];
    const auth = {
      dataDir,
      getOpenCodeAuthHeaders: () => ({}),
      buildOpenCodeUrl: (pathname) => 'http://127.0.0.1' + pathname,
      async fetchImpl(url) {
        delivered.push(url);
        return new Response(null, { status: 204 });
      },
    };
    const hub = { subscribeEvent: () => () => {}, subscribeStatus: () => () => {} };
    const folder = (id) =>
      path.join(dataDir, 'Containers/Data/Application', id, 'Library/Application Support/LingEngine/workspace');
    const directory = folder('11111111-1111-1111-1111-111111111111');
    const relocated = folder('22222222-2222-2222-2222-222222222222');
    const sessionId = 'ses_one';
    const active = await startWorkflows(auth, hub, directory, () => true);
    const script = "export const meta = { name: 'review', description: 'Review', phases: ['Read'] }\nreturn 1";
    const { runId } = await active.executeAction('workflow.run', { script }, { directory, sessionId });
    const reopened = await startWorkflows(auth, hub, relocated, () => false);
    await reopened.bind('ses_other');
    expect(await reopened.list({ sessionId })).toEqual([]);
    await reopened.bind(sessionId);
    expect(await reopened.list({ sessionId })).toMatchObject([
      { id: runId, state: 'awaiting-approval', directory: relocated },
    ]);
    await expect(reopened.approve({ runId })).rejects.toThrow('turned off');
    expect(await reopened.decline({ runId })).toMatchObject({ state: 'declined' });
    expect(delivered).toEqual(['http://127.0.0.1/api/session/ses_one/synthetic']);
  } finally {
    await rm(dataDir, { recursive: true, force: true });
  }
});
