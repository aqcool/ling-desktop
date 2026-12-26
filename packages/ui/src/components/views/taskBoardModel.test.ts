import { expect, test } from 'bun:test';
import type { Session } from '@/lib/opencode/model';
import { boardTasks } from './taskBoardModel';

function task(id: string, updated: number, props: Partial<Session> = {}): Session {
  return {
    id, title: id, time: { created: 1, updated }, projectID: 'project-' + id, directory: '/' + id,
    cost: 0, tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } }, ...props,
  };
}

test('live requests and active work override old outcomes across projects', () => {
  const sessions = [
    task('last', 5, { outcome: 'succeeded' }), task('busy', 2, { outcome: 'failed' }),
    task('blocked', 1, { parentID: 'busy' }), task('unknown', 6), task('stopped', 4, { outcome: 'interrupted' }),
    task('child', 7, { parentID: 'busy' }), task('old', 10, { time: { created: 1, updated: 10, archived: 11 } }),
  ];
  const rows = boardTasks(sessions, new Set(['busy', 'blocked', 'old']), new Set(['blocked']));
  expect(rows.map(({ session, state }) => [session.id, state])).toEqual([
    ['blocked', 'waiting'], ['busy', 'running'], ['unknown', 'idle'], ['last', 'succeeded'], ['stopped', 'interrupted'],
  ]);
  expect(boardTasks(sessions, new Set(), new Set()).map((row) => row.state)).toEqual(['idle', 'succeeded', 'interrupted', 'failed']);
});
