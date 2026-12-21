import { z } from 'zod';
import type { SqliteConnection } from '../message-search/sqlite.js';
import { squadSchema } from './contracts.js';
import { eligibleTasks, type Held } from './queue.js';

export function squadDemand(db: SqliteConnection, owner: string, squadId: string, revision: number) {
  const row = db.get('SELECT body FROM squads WHERE owner=? AND id=?', [owner, squadId]);
  if (!row) return null;
  const squad = squadSchema.parse(JSON.parse(z.string().parse(row.body)));
  if (squad.revision !== revision) return null;
  const resources = squad.tasks.flatMap((task) => task.state === 'queued' ? task.resources : []);
  const held: Held = new Map(resources.length ? db.all(`SELECT resource.value AS name,p.id AS squad,json_extract(task.value,'$.key') AS key FROM squads p,
    json_each(p.body,'$.tasks') task,json_each(task.value,'$.resources') resource
    WHERE p.active=1 AND json_extract(task.value,'$.attempt') IS NOT NULL
    AND resource.value IN (SELECT value FROM json_each(?))`, [JSON.stringify(resources)])
      .map((value) => [String(value.name), { squadId: String(value.squad), key: String(value.key) }]) : []);
  const ready = [...eligibleTasks(squad, held)];
  const running = squad.tasks.filter((task) => task.attempt).length;
  return {
    approvedConcurrency: squad.limit, running, ready: ready.length,
    blocked: squad.tasks.filter((task) => task.state === 'blocked').length,
    queued: squad.tasks.filter((task) => task.state === 'queued').length,
    candidates: ready.slice(0, 6).map(({ item, profile }) => ({
      key: item.key, role: profile.name, roleLimit: profile.limit ?? squad.limit,
      acceptance: item.acceptance?.slice(0, 200), resources: item.resources.slice(0, 6),
    })),
  };
}
