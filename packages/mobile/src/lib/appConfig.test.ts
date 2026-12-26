import { deepStrictEqual, equal, throws } from 'node:assert/strict';
import { test } from 'node:test';
import configure from '../../app.config.js';

test('Expo can inspect an empty project and merge platform settings for a signed build', () => {
  delete process.env.LING_BUILD;
  delete process.env.LING_APNS_ENV;
  delete process.env.LING_GOOGLE_SERVICES_FILE;
  const defaults = configure({ config: {} });
  equal(defaults.ios.entitlements['aps-environment'], 'development');
  deepStrictEqual(defaults.ios.infoPlist.UIBackgroundModes, ['remote-notification']);

  process.env.LING_BUILD = '42';
  process.env.LING_GOOGLE_SERVICES_FILE = '/build/google-services.json';
  const build = configure({ config: {
    ios: { entitlements: { existing: true }, infoPlist: { UIBackgroundModes: ['audio', 'remote-notification'] } },
  } });
  deepStrictEqual(build.ios.entitlements, { existing: true, 'aps-environment': 'production' });
  deepStrictEqual(build.ios.infoPlist.UIBackgroundModes, ['audio', 'remote-notification']);
  equal(build.ios.buildNumber, '42');
  equal(build.android.versionCode, 42);
  equal(build.android.googleServicesFile, process.env.LING_GOOGLE_SERVICES_FILE);
  process.env.LING_APNS_ENV = 'invalid';
  throws(() => configure({ config: {} }), /Invalid APNs environment/);
});
