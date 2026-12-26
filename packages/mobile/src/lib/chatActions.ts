import { Alert, Linking, Share } from 'react-native';
import { useRouter } from 'expo-router';
import { setStringAsync } from 'expo-clipboard';
import type { ChatLine, HostSession } from '../../../ui/src/lib/opencode/native-host';
import { useI18n } from './i18n';
import { chatTarget } from './chatLinks';

export function linkFor(item: HostSession, line?: ChatLine) {
  return 'ling://session/' + encodeURIComponent(item.id) + (line ? '?message=' + encodeURIComponent(line.id) : '');
}

export function useExport() {
  const { t } = useI18n();
  return async (item: HostSession, lines: ChatLine[]) => {
    const parts = lines.map((line) => {
      const heading =
        line.kind === 'user'
          ? t('message')
          : line.kind === 'assistant'
          ? 'Ling'
          : line.kind === 'error'
          ? t('errors')
          : line.event ?? t('queue');
      const body =
        line.parts
          ?.flatMap((p) =>
            p.type === 'text'
              ? [p.text]
              : p.type === 'tool'
              ? [p.name, ...(p.state.content?.map((o) => (o.type === 'text' ? o.text : o.name || o.mime)) ?? [])]
              : []
          )
          .join('\n\n') ?? line.text;
      return ['## ' + heading, body, ...(line.attachments?.map((f) => f.name ?? f.mime) ?? [])].join('\n\n');
    });
    try {
      await Share.share({ message: ['# ' + (item.title || item.id), ...parts].join('\n\n') });
    } catch {
      Alert.alert(t('actionFailed'));
    }
  };
}

export function useCopy() {
  const { t } = useI18n();
  return async (text: string) => {
    try {
      if (!(await setStringAsync(text))) throw new Error();
    } catch {
      Alert.alert(t('actionFailed'));
    }
  };
}

export function useOpenLink() {
  const { t } = useI18n();
  const router = useRouter();
  return (href: string, onOpened?: () => void) => {
    const target = href.startsWith('ling://') ? chatTarget(href) : undefined;
    if (target) {
      Alert.alert(t('sessions'), href, [
        { text: t('cancel'), style: 'cancel' },
        {
          text: t('confirm'),
          onPress: () => {
            router.setParams(target);
            onOpened?.();
          },
        },
      ]);
      return;
    }
    let url: URL;
    try {
      url = new URL(href);
      if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw new Error();
    } catch {
      Alert.alert(t('actionFailed'));
      return;
    }
    Alert.alert(url.host, url.href, [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('confirm'),
        onPress: () =>
          void Linking.openURL(url.href).then(
            () => onOpened?.(),
            () => Alert.alert(t('actionFailed'))
          ),
      },
    ]);
  };
}
