import { describe, expect, test } from 'bun:test';

import { LING_ACTION_VERB_KEYS } from '@/components/chat/message/parts/lingToolEnvelope';
import { lingToolOutputI18n } from './ling-tool-output.i18n';

const locales = ['en', 'de', 'fr', 'nl', 'es', 'ja', 'pt-BR', 'uk', 'ko', 'pl', 'zh-CN', 'zh-TW', 'tr', 'ar', 'he', 'it', 'gl'] as const;

describe('Ling tool output translations', () => {
  test('every locale has every key, filled', () => {
    const keys = Object.keys(lingToolOutputI18n.en).sort();
    for (const locale of locales) {
      const dictionary: Record<string, string> = lingToolOutputI18n[locale];
      expect(Object.keys(dictionary).sort()).toEqual(keys);
      for (const key of keys) expect(dictionary[key]?.trim()).toBeTruthy();
    }
  });

  test('every action verb has a key', () => {
    for (const key of Object.values(LING_ACTION_VERB_KEYS)) {
      expect(key in lingToolOutputI18n.en).toBe(true);
    }
  });
});
