import { describe, expect, test } from 'bun:test';

import { updateDialogChangelogI18n } from './update-dialog-changelog.i18n';

const locales = ['en', 'de', 'fr', 'nl', 'es', 'ja', 'pt-BR', 'uk', 'ko', 'pl', 'zh-CN', 'zh-TW', 'tr', 'ar', 'he', 'it', 'gl'] as const;

describe('update dialog changelog translations', () => {
  test('provides every key in every supported locale, translated', () => {
    const english: Record<string, string> = updateDialogChangelogI18n.en;
    const keys = Object.keys(english);
    for (const locale of locales) {
      const translated: Record<string, string> = updateDialogChangelogI18n[locale];
      expect(Object.keys(translated)).toEqual(keys);
      for (const key of keys) {
        expect(translated[key]).toBeTruthy();
        if (locale !== 'en') expect(translated[key]).not.toBe(english[key]);
      }
    }
  });

  test('keeps the placeholders in every locale', () => {
    for (const locale of locales) {
      const messages: Record<string, string> = updateDialogChangelogI18n[locale];
      expect(messages['updateDialog.changelog.showMore']).toContain('{count}');
    }
  });
});
