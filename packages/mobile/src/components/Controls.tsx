import { useContext, type ReactNode, type ComponentPropsWithRef } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Modal,
  Pressable,
  TextInput,
  Switch,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '@/lib/i18n';
import { styles } from '@/lib/styles';
import { SurfaceContext, usePalette } from '@/lib/theme';
import { Glass } from './Glass';
import { Icon, type IconName } from './Icon';

type Action = { label: string; onPress: () => void };
export function Circle({ label, onPress, icon }: Action & { icon: IconName }) {
  return (
    <Glass>
      <Pressable accessibilityRole="button" accessibilityLabel={label} style={styles.circle} onPress={onPress}>
        <Icon name={icon} />
      </Pressable>
    </Glass>
  );
}

export function ActionButton({ label, onPress, icon, disabled }: Action & { icon: IconName; disabled?: boolean }) {
  const c = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      accessibilityState={{ disabled }}
      onPress={onPress}
      style={[styles.button, { backgroundColor: c.ink, opacity: disabled ? 0.45 : 1 }]}
    >
      <Icon name={icon} color={c.bg} size={16} />
      <Text style={{ color: c.bg, fontWeight: '600', flexShrink: 1 }}>{label}</Text>
    </Pressable>
  );
}

export function Row({
  label,
  onPress,
  icon,
  checked,
  disabled,
  value,
  detail,
  link,
}: Action & {
  icon?: IconName;
  checked?: boolean;
  disabled?: boolean;
  value?: string;
  detail?: string;
  link?: boolean;
}) {
  const c = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      accessibilityState={{ selected: checked, disabled }}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed || checked ? c.secondary : 'transparent' }]}
      onPress={onPress}
    >
      {icon && <Icon name={icon} />}
      <View style={{ flex: 1, gap: 3 }}>
        <Text numberOfLines={2} style={{ color: c.ink, fontSize: 16, fontWeight: '500' }}>
          {label}
        </Text>
        {!!detail && (
          <Text numberOfLines={2} style={{ color: c.muted, fontSize: 13 }}>
            {detail}
          </Text>
        )}
      </View>
      {!!value && (
        <Text style={{ fontSize: 13, color: c.muted, maxWidth: '42%' }} numberOfLines={1}>
          {value}
        </Text>
      )}
      {link && <Icon name="next" color={c.muted} size={16} />}
      {checked && <Icon name="check" size={17} />}
    </Pressable>
  );
}

export function Sheet({
  title,
  close,
  children,
  scroll,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  scroll?: Pick<
    ComponentPropsWithRef<typeof ScrollView>,
    'ref' | 'onScroll' | 'onContentSizeChange' | 'scrollEventThrottle' | 'removeClippedSubviews'
  >;
}) {
  const c = usePalette();
  const { t, rtl } = useI18n();
  const insets = useSafeAreaInsets();
  return (
    <Modal transparent visible onRequestClose={close} animationType="none">
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.overlay}>
        <View
          style={{
            flex: 1,
            width: '100%',
            alignItems: 'center',
            justifyContent: 'flex-end',
            direction: rtl ? 'rtl' : 'ltr',
            paddingTop: insets.top + 16,
          }}
        >
          <Pressable accessibilityLabel={t('close')} onPress={close} style={StyleSheet.absoluteFill} />
          <View style={[styles.sheet, { backgroundColor: c.bg, paddingBottom: insets.bottom + 18 }]}>
            <View style={styles.heading}>
              <Text
                numberOfLines={2}
                accessibilityRole="header"
                style={{ fontWeight: '700', fontSize: 21, color: c.ink, flexShrink: 1 }}
              >
                {title}
              </Text>
              <Circle icon="close" label={t('close')} onPress={close} />
            </View>
            <ScrollView {...scroll} contentContainerStyle={{ gap: 6 }} keyboardShouldPersistTaps="handled">
              {children}
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function Pages({ back, children }: { back: () => void; children: ReactNode }) {
  const { rtl } = useI18n();
  const surface = useContext(SurfaceContext);
  const c = usePalette();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible onRequestClose={back} animationType="none">
      <SurfaceContext.Provider value={{ ...surface, target: null }}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1, backgroundColor: c.bg, direction: rtl ? 'rtl' : 'ltr', alignItems: 'center' }}
        >
          <View
            style={{
              flex: 1,
              width: '100%',
              maxWidth: 620,
              paddingTop: insets.top + 8,
              paddingBottom: Math.max(12, insets.bottom),
              paddingHorizontal: 18,
            }}
          >
            {children}
          </View>
        </KeyboardAvoidingView>
      </SurfaceContext.Provider>
    </Modal>
  );
}

export function Page({
  title,
  subtitle,
  back,
  close,
  children,
  footer,
  leading,
}: {
  title?: string;
  subtitle?: string;
  back?: () => void;
  close: () => void;
  children: ReactNode;
  footer?: ReactNode;
  leading?: ReactNode;
}) {
  const c = usePalette();
  const { t } = useI18n();
  return (
    <>
      <View style={[styles.heading, { minHeight: 48, gap: 10 }]}>
        {leading ?? (back ? <Circle label={t('back')} icon="back" onPress={back} /> : <View style={styles.circle} />)}
        {!!title && (
          <View style={{ flex: 1, alignItems: 'center', gap: 3 }}>
            <Text
              numberOfLines={1}
              accessibilityRole="header"
              style={{ color: c.ink, fontSize: 18, fontWeight: '700' }}
            >
              {title}
            </Text>
            {!!subtitle && (
              <Text numberOfLines={1} style={{ color: c.muted, fontSize: 12 }}>
                {subtitle}
              </Text>
            )}
          </View>
        )}
        <Circle label={t('close')} icon="close" onPress={close} />
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ gap: 12, paddingBottom: 20 }}
      >
        {children}
      </ScrollView>
      {footer}
    </>
  );
}

export function Card({ children }: { children: ReactNode }) {
  const c = usePalette();
  return <View style={{ backgroundColor: c.tile, borderRadius: 22, padding: 5 }}>{children}</View>;
}

export function Caption({ children }: { children: ReactNode }) {
  const c = usePalette();
  return (
    <Text style={{ color: c.muted, fontSize: 14, lineHeight: 20, marginHorizontal: 5, marginTop: 6 }}>{children}</Text>
  );
}

export function Info({ label, value }: { label: string; value: string }) {
  const c = usePalette();
  return (
    <View style={styles.row}>
      <Text style={{ color: c.ink, fontSize: 15, flex: 1 }}>{label}</Text>
      <Text style={{ color: c.muted, flexShrink: 1, maxWidth: '65%', textAlign: 'right' }}>{value}</Text>
    </View>
  );
}

export function Search({
  placeholder,
  value,
  onChange,
}: {
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const c = usePalette();
  const { t } = useI18n();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: c.tile,
        borderRadius: 24,
        paddingStart: 14,
        gap: 8,
      }}
    >
      <Icon name="search" color={c.muted} />
      <TextInput
        accessibilityLabel={placeholder}
        placeholder={placeholder}
        placeholderTextColor={c.muted}
        value={value}
        onChangeText={onChange}
        autoCorrect={false}
        returnKeyType="search"
        style={{ flex: 1, minHeight: 46, color: c.ink, fontSize: 16 }}
      />
      {!!value && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('close')}
          style={styles.circle}
          onPress={() => onChange('')}
        >
          <Icon name="close" size={16} />
        </Pressable>
      )}
    </View>
  );
}

export function Toggle({
  disabled,
  label,
  value,
  onChange,
}: {
  label: string;
  disabled?: boolean;
  value: boolean;
  onChange: (enabled: boolean) => void;
}) {
  const c = usePalette();
  return (
    <View style={styles.row}>
      <Text style={{ color: c.ink, flex: 1, fontSize: 16 }}>{label}</Text>
      <Switch
        disabled={disabled}
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        trackColor={{ true: c.ink, false: c.secondary }}
        thumbColor={value ? c.bg : c.tile}
        {...(Platform.OS === 'web' && { activeThumbColor: c.bg })}
      />
    </View>
  );
}

export function Segments<T extends string>({
  items,
  value,
  onChange,
  label,
}: {
  items: readonly T[];
  value: T;
  onChange: (value: T) => void;
  label: (item: T) => string;
}) {
  const c = usePalette();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: c.secondary, borderRadius: 24, padding: 3 }}>
      {items.map((item) => (
        <Pressable
          key={item}
          accessibilityRole="tab"
          accessibilityState={{ selected: value === item }}
          onPress={() => onChange(item)}
          style={{
            flex: 1,
            minHeight: 44,
            borderRadius: 22,
            justifyContent: 'center',
            padding: 4,
            backgroundColor: item === value ? c.tile : 'transparent',
          }}
        >
          <Text style={{ fontWeight: item === value ? '600' : '400', fontSize: 14, textAlign: 'center', color: c.ink }}>
            {label(item)}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Field({
  label,
  value,
  onChange,
  multiline = false,
  maxLength,
  placeholder,
  secureTextEntry,
  editable = true,
}: {
  label: string;
  value: string;
  onChange: (text: string) => void;
  multiline?: boolean;
  maxLength?: number;
  placeholder?: string;
  secureTextEntry?: boolean;
  editable?: boolean;
}) {
  const c = usePalette();
  return (
    <View style={{ gap: 6 }}>
      <Caption>{label}</Caption>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        editable={editable}
        secureTextEntry={secureTextEntry}
        multiline={multiline}
        maxLength={maxLength ?? (multiline ? 360 : 80)}
        autoCapitalize="none"
        autoCorrect={false}
        placeholder={placeholder}
        placeholderTextColor={c.muted}
        style={{
          backgroundColor: c.tile,
          color: c.ink,
          fontSize: 16,
          borderRadius: 18,
          padding: 14,
          minHeight: multiline ? 115 : 48,
          textAlignVertical: multiline ? 'top' : 'center',
        }}
      />
    </View>
  );
}
