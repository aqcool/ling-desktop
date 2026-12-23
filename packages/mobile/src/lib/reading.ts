import {sanitizeStarterRefs,type DraftStarterRef} from '../../../ui/src/lib/draftStarters';
import { requireOptionalNativeModule } from 'expo';
import { useRef, useState } from 'react';
import type { ReadingPreferences } from '@/components/AppSettings';
import type { Appearance } from '@/components/Settings';
import type { HostSession } from '../../../ui/src/lib/opencode/native-host';
import { locales } from './pageLabels';

type Defaults = Pick<HostSession, 'model' | 'agent'>;
export type Reading = ReadingPreferences & {
  preference: Appearance;
  phoneDefaults?: Defaults;
  starters?: DraftStarterRef[];
  language?: string;
  dictation: boolean;
  dictationLanguage?: string;
  dictationAutoSend: boolean;
  pushEnabled: boolean;
  pushRemovalPending: boolean;
  lineHeight: number;
  spell: boolean;
  tools: boolean;
  collapseUser: boolean;
  promptNavigator: boolean;
  chatWidth: 'standard' | 'wider' | 'full';
  speechButton: boolean;
  autoRead: boolean;
  speechRate: number;
  speechPitch: number;
  notifications: boolean;
  notifyOnCompletion: boolean;
  notifyOnWaitingOnYou: boolean;
  notifyOnError: boolean;
  costAlert: boolean;
  warnAt: number;
  criticalAt: number;
};

function parseDefaults(value: unknown): Defaults {
  if (!value || typeof value !== 'object') return {};
  const agent = 'agent' in value && typeof value.agent === 'string' ? value.agent : undefined;
  const model = 'model' in value ? value.model : undefined;
  if (
    !model ||
    typeof model !== 'object' ||
    !('id' in model) ||
    typeof model.id !== 'string' ||
    !model.id ||
    !('providerID' in model) ||
    typeof model.providerID !== 'string' ||
    !model.providerID
  )
    return { agent };
  return {
    agent,
    model: {
      id: model.id,
      providerID: model.providerID,
      variant: 'variant' in model && typeof model.variant === 'string' ? model.variant : undefined,
    },
  };
}
type Storage = {
  isSpeaking(): Promise<boolean>;
  speak(text: string, language: string, rate: number, pitch: number): Promise<boolean>;
  reading(): string;
  saveReading(value: string): void;
};
const storage = requireOptionalNativeModule<Storage>('LingEngine');

export async function speak(text: string, language: string, reading: Reading) {
  return storage?.speak(text, language, reading.speechRate, reading.speechPitch) ?? false;
}
export async function isSpeaking() {
  return storage?.isSpeaking?.().catch(() => false) ?? false;
}
export function stopReading() {
  void storage?.speak?.('', 'en', 1, 1).catch(() => {});
}

function load(): Reading {
  let raw: unknown;
  try {
    raw = JSON.parse(storage?.reading() ?? '{}');
  } catch {
    raw = {};
  }
  const settings = raw && typeof raw === 'object' ? raw : {};
  const size = 'size' in settings ? settings.size : undefined;
  const scheme = 'preference' in settings ? settings.preference : undefined;
  const get = (key: string): unknown => Reflect.get(settings, key);
  const flag = (key: string, fallback = false) => (typeof get(key) === 'boolean' ? get(key) === true : fallback);
  const number = (key: string, fallback: number, min: number, max: number) => {
    const value = get(key);
    return typeof value === 'number' && value >= min && value <= max ? value : fallback;
  };
  const language = get('language');
  const dictationLanguage = get('dictationLanguage');
  const warn = number('warnAt', 5, 0.01, 1000000);
  const critical = number('criticalAt', 20, 0.01, 1000000);
  return {
    dictation: flag('dictation', true),
    dictationLanguage:
      typeof dictationLanguage === 'string' && locales.includes(dictationLanguage) ? dictationLanguage : undefined,
    dictationAutoSend: flag('dictationAutoSend'),
    pushEnabled: flag('pushEnabled'),
    pushRemovalPending: flag('pushRemovalPending'),
    language: typeof language === 'string' && locales.includes(language) ? language : undefined,
    lineHeight: number('lineHeight', 1.6, 1.2, 2.2),
    spell: flag('spell', true),
    tools: flag('tools', true),
    collapseUser: flag('collapseUser'),
    promptNavigator: flag('promptNavigator'),
    chatWidth: get('chatWidth') === 'wider' ? 'wider' : get('chatWidth') === 'full' ? 'full' : 'standard',
    speechButton: flag('speechButton'),
    autoRead: flag('autoRead'),
    speechRate: number('speechRate', 1, 0.5, 2),
    speechPitch: number('speechPitch', 1, 0.5, 2),
    notifications: flag('notifications'),
    notifyOnCompletion: flag('notifyOnCompletion', true),
    notifyOnWaitingOnYou: flag('notifyOnWaitingOnYou', true),
    notifyOnError: flag('notifyOnError', true),
    costAlert: flag('costAlert'),
    warnAt: warn < critical ? warn : 5,
    criticalAt: warn < critical ? critical : 20,
    starters:Array.isArray(get('starters')) ? sanitizeStarterRefs(get('starters')) : undefined,
    phoneDefaults: 'phoneDefaults' in settings ? parseDefaults(settings.phoneDefaults) : undefined,
    size: size === 'small' || size === 'large' ? size : 'normal',
    preference: scheme === 'dark' || scheme === 'light' ? scheme : 'system',
    opaque: 'opaque' in settings && settings.opaque === true,
    quiet: 'quiet' in settings && settings.quiet === true,
    enter: 'enter' in settings && typeof settings.enter === 'boolean' ? settings.enter : true,
    compact: 'compact' in settings && settings.compact === true,
  };
}

export function useReading() {
  const [value, set] = useState(load);
  const current = useRef(value);
  return {
    value,
    patch(change: Partial<Reading>) {
      const next = { ...current.current, ...change };
      storage?.saveReading(JSON.stringify(next));
      current.current = next;
      set(next);
    },
  };
}
export type ReadingState = ReturnType<typeof useReading>;
