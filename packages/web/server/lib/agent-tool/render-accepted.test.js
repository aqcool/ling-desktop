import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import express from 'express';
import { afterEach, expect, it, vi } from 'vitest';

import { createLingControlService } from '../ling-control/service.js';
import { createAgentToolRuntime } from './runtime.js';

const cleanups = [];
afterEach(async () => {
  vi.unstubAllEnvs();
  for (const cleanup of cleanups.splice(0)) await cleanup();
});

const startRenderTool = async () => {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ling-render-accepted-'));
  cleanups.push(() => fs.rm(dataDir, { recursive: true, force: true }));
  const service = createLingControlService({ sessionService: { resolveDirectory: async () => '/repo' } });
  const runtime = createAgentToolRuntime({
    crypto,
    fsPromises: fs,
    path,
    instanceDir: dataDir,
    getActivePort: () => 3901,
    resolveSessionDirectory: async () => '/repo',
    executeAction: (...args) => service.execute(...args),
  });
  const directory = await runtime.materializePlugin({ includeControl: false, includeWeb: false, includeMemory: false, includeRender: true });
  const app = express();
  runtime.registerRoutes(app, express);
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  cleanups.push(() => new Promise((resolve) => server.close(resolve)));
  vi.stubEnv('LING_AGENT_TOOL_URL', `http://127.0.0.1:${server.address().port}/api/ling/agent-tool`);
  vi.stubEnv('LING_AGENT_TOOL_TOKEN', runtime.createChildEnv().LING_AGENT_TOOL_TOKEN);
  const plugin = await import(pathToFileURL(path.join(directory, 'index.js')).href);
  let tool;
  await plugin.default.setup({
    tool: { transform: (edit) => edit({ add: (added) => { tool = added; }, remove: () => {}, namespace: () => {} }) },
    session: { hook: async () => {} },
  });
  const call = async (parameters, onProgress = () => {}) => {
    const progress = [];
    const result = await tool.execute({ action: 'render.page', parameters }, {
      sessionID: 'ses_1',
      id: 'call_1',
      signal: new AbortController().signal,
      progress: async ({ ling_render: update }) => {
        progress.push(update);
        onProgress(update);
      },
    });
    return { result: JSON.parse(result.content), progress };
  };
  return { service, call };
};

it('tells the chat an accepted page is accepted while the call still runs, and returns what the chat reports', async () => {
  const { service, call } = await startRenderTool();
  const { result, progress } = await call({ ui: 'root = Stack([missingThing])', title: 'Probe' }, (update) => {
    if (update.accepted && update.ok === undefined) service.answerPage({ sessionId: 'ses_1', callId: 'call_1', notDrawn: ['Undefined names: missingThing'] });
  });
  expect(result).toMatchObject({ ok: true, data: { answer: { reason: 'ui-not-drawn' }, note: expect.stringContaining('Undefined names: missingThing') } });
  expect(progress.map(({ accepted, ok }) => ({ accepted, ok }))).toEqual([
    { accepted: undefined, ok: undefined },
    { accepted: true, ok: undefined },
    { accepted: true, ok: true },
  ]);
});

it('never reports a refused page as accepted', async () => {
  const { call } = await startRenderTool();
  const { result, progress } = await call({ ui: 'root = Stack([])', html: '<p>hi</p>', title: 'Probe' });
  expect(result).toMatchObject({ ok: false, error: { message: expect.stringContaining('not both') } });
  expect(progress.some(({ accepted }) => accepted)).toBe(false);
});
