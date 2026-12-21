import { describe, expect, test } from 'bun:test';

import { LOCALES } from '../runtime';
import { lingToolsLayoutI18n } from './ling-tools-layout.i18n';

describe('Ling Tools layout translations', () => {
  test('every locale has every key, filled in', () => {
    const englishKeys = Object.keys(lingToolsLayoutI18n.en).sort();
    for (const locale of LOCALES) {
      const dictionary: Record<string, string> = lingToolsLayoutI18n[locale];
      expect(Object.keys(dictionary).sort()).toEqual(englishKeys);
      for (const key of englishKeys) {
        expect(dictionary[key]?.trim()).toBeTruthy();
      }
    }
  });

  test('group headings are translated, not copied from English', () => {
    for (const locale of LOCALES) {
      if (locale === 'en') continue;
      for (const key of ['settings.ling.tools.group.work', 'settings.ling.tools.group.chat', 'settings.ling.tools.group.knowledge'] as const) {
        expect(`${locale} ${lingToolsLayoutI18n[locale][key]}`).not.toBe(`${locale} ${lingToolsLayoutI18n.en[key]}`);
      }
    }
  });
});
