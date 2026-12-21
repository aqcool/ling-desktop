import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installLinkEvent, installLinkUrl, takePendingInstalls } from './install-links.mjs';

const link = (type, raw) => ({ type, value: 'install', raw });

test('reads an https install URL and routes extensions and themes to their own event', () => {
  assert.equal(installLinkUrl(link('themes', 'ling://themes/install?url=https%3A%2F%2Fopenchamber.dev%2Fx.octheme')), 'https://openchamber.dev/x.octheme');
  assert.equal(installLinkUrl(link('themes', 'ling://themes/install?url=http%3A%2F%2Fopenchamber.dev%2Fx')), null);
  assert.equal(installLinkUrl({ type: 'themes', value: 'other', raw: 'ling://themes/other?url=https%3A%2F%2Fa.dev' }), null);
  assert.equal(installLinkEvent('themes'), 'ling:install-theme');
  assert.equal(installLinkEvent('extensions'), 'ling:install-extension');
});

test('takes only the pending links of the asked type, oldest first', () => {
  const pending = [
    link('themes', 'ling://themes/install?url=https%3A%2F%2Fa.dev%2F1'),
    link('extensions', 'ling://extensions/install?url=https%3A%2F%2Fa.dev%2F2'),
    link('themes', 'ling://themes/install?url=https%3A%2F%2Fa.dev%2F3'),
  ];
  assert.deepEqual(takePendingInstalls(pending, 'themes'), ['https://a.dev/1', 'https://a.dev/3']);
  assert.equal(pending.length, 1);
  assert.equal(pending[0].type, 'extensions');
});
