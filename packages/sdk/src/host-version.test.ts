import { describe, expect, test } from 'bun:test';

import {
  compareLingVersions,
  hostMeetsLingEngine,
  lingEngineMinimum,
  parseLingVersion,
} from './host-version.ts';

describe('ling host version', () => {
  test('parses core semver', () => {
    expect(parseLingVersion('1.22.0')).toEqual({ major: 1, minor: 22, patch: 0 });
    expect(parseLingVersion('v1.22.0-beta.1')).toEqual({ major: 1, minor: 22, patch: 0 });
    expect(parseLingVersion('junk')).toBeNull();
  });

  test('compares versions', () => {
    expect(compareLingVersions('1.22.0', '1.21.9')).toBeGreaterThan(0);
    expect(compareLingVersions('1.22.0', '1.22.0')).toBe(0);
    expect(compareLingVersions('1.21.0', '1.22.0')).toBeLessThan(0);
  });

  test('normalizes engines.openchamber floors', () => {
    expect(lingEngineMinimum('1.22.0')).toBe('1.22.0');
    expect(lingEngineMinimum('>=1.22.0')).toBe('1.22.0');
    expect(lingEngineMinimum('^1.22.0')).toBeNull();
  });

  test('checks host against engines.openchamber', () => {
    expect(hostMeetsLingEngine('1.22.0', '>=1.22.0')).toBe(true);
    expect(hostMeetsLingEngine('1.22.0', '1.22.0')).toBe(true);
    expect(hostMeetsLingEngine('1.21.9', '>=1.22.0')).toBe(false);
    expect(hostMeetsLingEngine('unknown', '>=1.22.0')).toBe(false);
  });
});
