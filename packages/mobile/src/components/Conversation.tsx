import { BlurTargetView } from 'expo-blur';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  type TextInputInstance,
  useColorScheme,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { styles } from '@/lib/styles';
import { palettes, SurfaceContext, usePalette } from '@/lib/theme';
import { useI18n } from '@/lib/i18n';
import type { Appearance } from './Settings';
import { Icon } from './Icon';
import { Glass } from './Glass';
import { Circle } from './Controls';

type ScreenProps = {
  preference: Appearance;
  opaque: boolean;
  quiet: boolean;
  host: 'phone' | 'mac';
  title: string;
  subtitle: string;
  inspecting?: boolean;
  pending?: boolean;
  sessions: () => void;
  details: () => void;
  workspace: () => void;
  children: ReactNode;
  composer: ReactNode;
  panels?: ReactNode;
};

export function Conversation({
  preference,
  opaque,
  quiet,
  host,
  title,
  subtitle,
  inspecting,
  pending,
  sessions,
  details,
  workspace,
  children,
  composer,
  panels,
}: ScreenProps) {
  const { t, rtl } = useI18n();
  const [solid, setSolid] = useState(false);
  const target = useRef(null);
  const system = useColorScheme();
  const scheme = preference === 'system' ? (system === 'dark' ? 'dark' : 'light') : preference;
  const c = palettes[scheme];
  const insets = useSafeAreaInsets();
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    const subscription = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setSolid);
    void AccessibilityInfo.isReduceTransparencyEnabled().then(setSolid);
    return () => subscription.remove();
  }, []);
  return (
    <SurfaceContext.Provider value={{ scheme, solid: solid || opaque, target, quiet }}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[s.page, { backgroundColor: c.bg, direction: rtl ? 'rtl' : 'ltr' }]}
      >
        <View style={[s.column, { paddingTop: insets.top + 8, paddingBottom: Math.max(12, insets.bottom) }]}>
          <View style={s.header}>
            <View>
              <Circle
                label={t(inspecting ? 'back' : 'sessions')}
                icon={inspecting ? 'back' : 'menu'}
                onPress={sessions}
              />
              {!inspecting && pending && (
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    end: 1,
                    top: 1,
                    width: 9,
                    height: 9,
                    borderRadius: 5,
                    backgroundColor: c.ink,
                  }}
                />
              )}
            </View>
            <Glass style={{ maxWidth: '63%' }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('status') + ' · ' + title}
                onPress={details}
                style={s.title}
              >
                <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '700', color: c.ink }}>
                  {title}
                </Text>
                <View style={s.line}>
                  <Icon name={host} size={12} color={c.muted} />
                  <Text numberOfLines={1} style={{ fontSize: 12, color: c.muted, flexShrink: 1 }}>
                    {subtitle}
                  </Text>
                  <Icon name="down" size={12} color={c.muted} />
                </View>
              </Pressable>
            </Glass>
            <Circle label={t('workspace')} icon="folder" onPress={workspace} />
          </View>
          <BlurTargetView ref={target} style={{ flex: 1 }}>
            {children}
          </BlurTargetView>
          <Glass style={{ marginHorizontal: 14, padding: 7, marginTop: -100 }}>{composer}</Glass>
        </View>
        {panels}
      </KeyboardAvoidingView>
    </SurfaceContext.Provider>
  );
}

type ComposerProps = {
  input?: Ref<TextInputInstance>;
  cursor?: (offset: number) => void;
  draft: string;
  edit: (text: string) => void;
  placeholder?: string;
  enter: boolean;
  spell?: boolean;
  model: string;
  pick?: () => void;
  add?: () => void;
  voice?: () => void;
  send: () => void;
  canSend: boolean;
  stop?: () => void;
  busy?: boolean;
  children?: ReactNode;
};

export function Composer({
  input,
  cursor,
  draft,
  edit,
  placeholder,
  enter,
  spell,
  model,
  pick,
  add,
  voice,
  send,
  canSend,
  stop,
  busy,
  children,
}: ComposerProps) {
  const { t } = useI18n();
  const c = usePalette();
  const enabled = !busy && (!!stop || canSend);
  return (
    <>
      {children}
      <TextInput
        ref={input}
        onSelectionChange={cursor ? (event) => cursor(event.nativeEvent.selection.end) : undefined}
        spellCheck={spell}
        autoCorrect={spell}
        submitBehavior={enter ? 'submit' : 'newline'}
        onSubmitEditing={() => {
          if (enter && enabled && !stop) send();
        }}
        multiline
        numberOfLines={1}
        value={draft}
        onChangeText={edit}
        style={[s.input, { color: c.ink }]}
        placeholderTextColor={c.muted}
        placeholder={placeholder ?? t('message')}
        accessibilityLabel={t('message')}
      />
      <View style={s.line}>
        {add && (
          <Pressable accessibilityLabel={t('add')} accessibilityRole="button" style={styles.circle} onPress={add}>
            <Icon name="plus" size={21} />
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('model')}
          disabled={!pick}
          onPress={pick}
          style={[s.line, { flex: 1, minHeight: 44 }]}
        >
          <Icon name="sparkles" size={15} />
          <Text numberOfLines={1} style={{ color: c.ink, fontSize: 13, flexShrink: 1, fontWeight: '500' }}>
            {model}
          </Text>
          <Icon name={pick ? 'down' : 'lock'} size={14} />
        </Pressable>
        {voice && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('voiceInput')}
            style={styles.circle}
            onPress={voice}
          >
            <Icon name="mic" />
          </Pressable>
        )}
        {stop && canSend && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('send')}
            disabled={busy}
            style={styles.circle}
            onPress={send}
          >
            <Icon name="send" />
          </Pressable>
        )}
        <Pressable
          disabled={!enabled}
          accessibilityState={{ disabled: !enabled }}
          accessibilityLabel={t(stop ? 'stop' : 'send')}
          accessibilityRole="button"
          onPress={stop ?? send}
          style={[styles.circle, { borderRadius: 24, backgroundColor: enabled ? c.ink : c.secondary }]}
        >
          {busy ? (
            <ActivityIndicator color={c.muted} />
          ) : (
            <Icon name={stop ? 'pause' : 'send'} color={enabled ? c.bg : c.muted} />
          )}
        </Pressable>
      </View>
    </>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, alignItems: 'center' },
  column: { flex: 1, width: '100%', maxWidth: 620 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 15 },
  title: {
    minHeight: 52,
    minWidth: 160,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    gap: 3,
  },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  input: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 16,
    lineHeight: 22,
    minHeight: 44,
    maxHeight: 120,
    writingDirection: 'auto',
  },
});
