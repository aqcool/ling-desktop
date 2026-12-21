import { expect, test } from 'bun:test';
import path from 'node:path';
import { configureDevDataDir } from './dev-data-dir.mjs';

test('unpackaged desktop defaults to separate data and records the injected value', () => {
  const env = {};
  configureDevDataDir(env, false, '/home/test');
  expect(env.LING_DATA_DIR).toBe(path.join('/home/test', '.config', 'ling-dev'));
  expect(env.LING_INJECTED_ENV).toBe('LING_DATA_DIR');
});

test('explicit paths and packaged desktop keep their existing data location', () => {
  const explicit = { LING_DATA_DIR: '/custom' };
  configureDevDataDir(explicit, false, '/home/test');
  expect(explicit).toEqual({ LING_DATA_DIR: '/custom' });
  const packaged = {};
  configureDevDataDir(packaged, true, '/home/test');
  expect(packaged).toEqual({});
});
