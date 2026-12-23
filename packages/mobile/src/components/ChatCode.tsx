'use dom';
import type { DOMProps } from 'expo/dom';
import { useEffect, useState } from 'react';
import { codeTokens } from '../../../ui/src/lib/opencode/native-highlight';

export default function ChatCode({
  source,
  lang,
  dark,
}: {
  dom?: DOMProps;
  source: string;
  lang: string;
  dark: boolean;
}) {
  const [parts, show] = useState<Awaited<ReturnType<typeof codeTokens>>>();
  useEffect(() => {
    let cancelled = false;
    void codeTokens(source, lang).then(
      (data) => {
        if (!cancelled) show(data);
      },
      () => {
        if (!cancelled) show(undefined);
      }
    );
    return () => {
      cancelled = true;
    };
  }, [source, lang]);
  return (
    <>
      <style>{`
      body {margin:0;font:14px/1.6 monospace}
      .tok-keyword,.tok-operator,.tok-typeName {font-weight:bold}
      .tok-string,.tok-number,.tok-bool {color:${dark ? '#a9dabe' : '#286044'}}
      .tok-comment {font-style:italic;opacity:.65}
      .tok-propertyName,.tok-tagName {color:${dark ? '#adcaff' : '#355889'}}
    `}</style>
      <pre
        style={{
          color: dark ? '#f5f5f7' : '#1d1d1f',
          margin: 0,
          padding: 12,
          whiteSpace: 'pre-wrap',
          overflowWrap: 'anywhere',
        }}
      >
        {parts
          ? parts.map((part, i) => (
              <span key={i} className={part.classes}>
                {part.text}
              </span>
            ))
          : source}
      </pre>
    </>
  );
}
