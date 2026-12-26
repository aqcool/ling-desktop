'use dom';
import type { DOMProps } from 'expo/dom';
import { useEffect, useEffectEvent } from 'react';
import { richTextFromClipboard } from '../../../ui/src/components/chat/composer/richTextPaste';

export default function ChatPaste({
  html,
  plain,
  accept,
}: {
  dom?: DOMProps;
  html: string;
  plain: string;
  accept: (text: string) => Promise<void>;
}) {
  const deliver = useEffectEvent(accept);
  useEffect(() => {
    const markdown = richTextFromClipboard(
      {
        types: ['text/html', 'text/plain'],
        getData: (type) => (type === 'text/html' ? html : type === 'text/plain' ? plain : ''),
      },
      { isReferenceLink: (url) => url.startsWith('ling://session/') }
    );
    void deliver(markdown ?? plain);
  }, [html, plain]);
  return null;
}
