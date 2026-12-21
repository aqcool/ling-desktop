import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MENU_LOCALE_DICTIONARIES } from './menu-locales.mjs';
import { computerLabels } from './computer-locales.mjs';

test('each desktop language explains window access and foreground confirmation', () => {
  const english = computerLabels('en');
  for (const locale of Object.keys(MENU_LOCALE_DICTIONARIES)) {
    const copy = computerLabels(locale);
    for (const field of ['instruction', 'reveal', 'accessibility', 'screen']) assert.ok(copy[field]?.trim());
    assert.equal(computerLabels(locale, '27.2.1').accessibility, copy.deviceControl);
    assert.equal(computerLabels(locale, '27.3').accessibility, computerLabels(locale, '26.5').accessibility);
    assert.deepEqual(Object.keys(copy), Object.keys(english));
    if (locale !== 'en') {
      assert.notEqual(copy.project, english.project);
      assert.notEqual(copy.foreground, english.foreground);
    }
  }
});

test('matches the device control list in macOS 27.2 System Settings', () => {
  assert.equal(computerLabels('zh-CN', '27.2.1').accessibility, '设备控制和数据访问');
  assert.equal(computerLabels('zh-CN', '26.5').accessibility, '辅助功能');
});
