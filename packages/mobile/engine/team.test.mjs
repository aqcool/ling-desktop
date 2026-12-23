import { expect, test } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { teamPlugin } from './team.mjs';

test('the model sees only the tools for its role, including after a handover', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'phone-team-'));
  try {
    const { default: plugin } = await import(path.join(await teamPlugin(dir), 'index.js'));
    const hooks = new Map();
    let session = {};
    const tools = {};
    await plugin.setup({
      agent: { transform: (fn) => fn({ update: (_id, fn) => fn({}) }) },
      session: {
        get: async () => session,
        hook: (key, callback) => hooks.set(key, [...(hooks.get(key) ?? []), callback]),
      },
      tool: {
        transform: (transform) =>
          transform({
            add: (tool) => {
              tools[tool.name] = tool;
            },
          }),
      },
    });
    async function visible(row) {
      session = row;
      const draft = { sessionID: 'ses_current', tools: { ...tools, read: {} } };
      for (const hook of hooks.get('context')) await hook(draft);
      return Object.keys(draft.tools).sort();
    }
    const review = { agent: 'ling-private-review', options: {}, messages: [], tools: { ...tools, read: {} } };
    for (const hook of hooks.get('context')) await hook(review);
    expect(Object.keys(review.tools).sort()).toEqual(['review_read', 'review_submit']);
    const worker = { metadata: { ling: { kind: 'operator-child', parentID: 'ses_lead' } } };
    const ordinary = await visible({});
    expect(ordinary).toContain('squad_create');
    expect(ordinary).not.toContain('review_read');
    expect(ordinary).not.toContain('review_submit');
    expect(tools.squad_create.input.properties.squad.type).toBe('object');
    expect(ordinary).not.toContain('ling_report');
    expect(ordinary).not.toContain('session_create');
    expect(await visible(worker)).toEqual([...ordinary, 'ling_report'].sort());
    expect(await visible({ ...worker, parentID: 'ses_agent' })).toEqual(['read', 'squad_knowledge']);
    const lead = await visible({ metadata: { ling: { lead: { at: 100 } } } });
    expect(lead).toContain('lead_brief');
    expect(lead).toContain('lead_digest');
    expect(lead).toContain('session_create');
    expect(lead).not.toContain('ling_report');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
