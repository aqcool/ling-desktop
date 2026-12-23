import { equal } from 'node:assert/strict';
import { test } from 'node:test';
import { dropTarget } from './dragOrder.ts';

test('drag targets use measured row centers and refuse incomplete layouts', () => {
  const centers = new Map([
    ['a', 24],
    ['b', 178],
    ['c', 332],
  ]);
  equal(dropTarget(['a', 'b', 'c'], centers, 'c', -205), 'b');
  equal(dropTarget(['a', 'b', 'c'], centers, 'a', 20), 'a');
  equal(dropTarget(['a', 'd', 'c'], centers, 'a', 320), undefined);
});
