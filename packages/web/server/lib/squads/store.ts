import { hasOrchestrator, openOrchestrator } from '../orchestrator/database.js';
import { z } from 'zod';
import type { SqliteConnection } from '../message-search/sqlite.js';
import { itemSchema, squadSchema, squadState, type Squad } from './contracts.js';
import { eligibleTasks, projection } from './queue.js';
import { latest, page, publish } from './knowledge.js';
import { LingControlError } from '../ling-control/error.js';
import { isString } from '../shared/guards.js';

const row = z.object({ body: z.string() });
const summary = z.object({
  squadId: z.string(), goal: z.string(), state: squadState, revision: z.number(),
  total: z.number(), done: z.number(), running: z.number(), blocked: z.number(),
  questions: z.array(z.object({ key: z.string(), question: z.string() })),
});
function decode(body: string) {
  return squadSchema.parse(JSON.parse(body));
}

const planSchema = z.object({
  pid: z.number().optional(), stopping: z.boolean(), delivery: z.boolean(), ready: z.boolean(),
  workers: z.array(z.object({
    key: z.string().optional(), fence: z.string(), admitted: z.boolean(), sessionId: z.string().optional(), resources: z.array(z.string()),
    machine: z.object({ nodeId: z.string(), name: z.string(), directory: z.string() }).optional(),
  })),
});
export type SquadPlan = z.infer<typeof planSchema> & { id: string };
function planFor(squad: Squad) {
  return {
    pid: squad.pid, stopping: squad.state === 'stopping', delivery: squad.outbox.length > 0,
    ready: !eligibleTasks(squad, new Map()).next().done,
    workers: squad.tasks.flatMap(({ key, attempt, resources }) => attempt ? [{
      key, fence: attempt.fence, admitted: attempt.admitted, sessionId: attempt.sessionId, machine: attempt.placed, resources,
    }] : []),
  };
}
function queueFor({ tasks }: Squad) {
  const completed = new Set(tasks.filter(task => task.state === 'done').map(task => task.key));
  return tasks.map(task => {
    const { attempt, key, state, role, brief, question } = task;
    const machine = attempt ? attempt.placed : task.machine;
    const worker = attempt ? attempt.sessionId : task.machine === undefined ? undefined : task.sessionId;
    return { key, state, role, brief: brief.slice(0, 240), question: question?.slice(0, 240),
      waiting: state === 'queued' ? task.dependsOn.filter(id => !completed.has(id)).slice(0, 3) : [],
      model: attempt ? attempt.profile.model : task.model,
      sessionId: worker, machine: machine?.name, machineId: machine?.nodeId };
  });
}
const queueSchema = z.array(itemSchema.pick({ key: true, state: true, role: true, sessionId: true, model: true }).extend({
  brief: z.string(), question: z.string().optional(), waiting: z.array(z.string()),
  machine: z.string().optional(), machineId: z.string().optional(),
}));
function indexSquad(db: SqliteConnection, squad: Squad) {
  db.run('INSERT OR REPLACE INTO squad_schedule(id,revision,plan,queue) VALUES(?,?,?,?)',
    [squad.squadId, squad.revision, JSON.stringify(planFor(squad)), JSON.stringify(queueFor(squad))]);
}

export function createSquadStore(dataDir: string) {
  let connection: SqliteConnection | undefined;
  const open = () => connection ??= openOrchestrator(dataDir);
  const exists = () => Boolean(connection) || hasOrchestrator(dataDir, 'squads');
  const active = () => !exists() ? [] : open().all('SELECT body FROM squads WHERE active=1 ORDER BY rowid').map(value => decode(row.parse(value).body));
  const owned = (owner: string) => !exists() ? [] : open().all('SELECT summary AS body FROM squads WHERE owner=? ORDER BY rowid DESC', [owner])
    .map(value => summary.parse(JSON.parse(row.parse(value).body)));
  const get = (id: string) => {
    const value = open().all('SELECT body FROM squads WHERE id=?', [id])[0];
    return value ? decode(row.parse(value).body) : null;
  };
  function plans(squadId?: string) {
    if (!exists()) return [];
    const sql = `SELECT p.id,s.plan FROM squads p LEFT JOIN squad_schedule s ON s.id=p.id
      AND s.revision=json_extract(p.summary,'$.revision') WHERE `;
    const rows = squadId ? open().all(sql + 'p.id=?', [squadId]) : open().all(sql + 'p.active=1 ORDER BY p.rowid');
    return rows.flatMap(({ id, plan }) => {
      const key = z.string().parse(id);
      if (isString(plan)) return [{ id: key, ...planSchema.parse(JSON.parse(plan)) }];
      const squad = get(key);
      return squad ? [{ id: key, ...planFor(squad) }] : [];
    });
  }
  function details(sessionId: string, squadId: string, key?: string, selectedKey?: string) {
    const read = () => open().get(`SELECT s.revision, CASE WHEN ? IS NULL THEN s.queue END AS queue,
      CASE WHEN ? IS NOT NULL THEN (SELECT json_extract(p.body,'$.tasks['||j.key||']')
        FROM json_each(s.queue) j WHERE json_extract(j.value,'$.key')=? LIMIT 1) END AS task
      FROM squads p LEFT JOIN squad_schedule s ON s.id=p.id AND s.revision=json_extract(p.summary,'$.revision')
      WHERE p.owner=? AND p.id=?`, [key ?? null, key ?? selectedKey ?? null, key ?? selectedKey ?? null, sessionId, squadId]);
    let found = read();
    if (found?.revision === null) found = open().transaction(() => {
      const squad = get(squadId);
      if (squad?.owner === sessionId) indexSquad(open(), squad);
      return read();
    });
    if (!found) throw new LingControlError('Squad not found for this lead', 404);
    const revision = z.number().parse(found.revision);
    const task = isString(found.task) ? itemSchema.parse(JSON.parse(found.task)) : undefined;
    const details = task && {
      sessionId, squadId, revision, key: task.key, brief: task.brief, acceptance: task.acceptance,
      dependsOn: task.dependsOn, resources: task.resources, question: task.question, answer: task.answer,
      summary: task.attempt ? undefined : task.summary, evidence: task.attempt ? undefined : task.evidence,
    };
    if (!key) return { sessionId, squadId, revision, tasks: queueSchema.parse(JSON.parse(z.string().parse(found.queue))), details };
    if (!details) throw new LingControlError('Squad task not found', 404);
    return details;
  }
  function transaction<T>(change: (save: (squad: Squad) => void) => T) {
    const db = open();
    return db.transaction(() => change((squad) => {
      squad.revision++;
      if (squad.knowledge.length) {
        publish(db, squad.squadId, squad.knowledge);
        squad.knowledge = [];
      }
      const validated = squadSchema.parse(squad);
      const body = JSON.stringify(validated);
      indexSquad(db, validated);
      const live = squad.outbox.length > 0 || squad.state !== 'done' && squad.state !== 'stopped';
      db.run('INSERT INTO squads VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET active=excluded.active,body=excluded.body,summary=excluded.summary',
        [squad.squadId, squad.owner, Number(live), body, JSON.stringify(projection(squad))]);
    }));
  }
  return { active, owned, get, transaction, details, plans,
    latest: (id: string) => latest(open(), id),
    page: (id: string, input: Parameters<typeof page>[2]) => page(open(), id, input),
    exists, close() { connection?.close(); connection = undefined; } };
}
