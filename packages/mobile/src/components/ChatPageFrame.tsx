'use dom';
import type { DOMProps } from 'expo/dom';
import { useEffect, useRef, useState } from 'react';
import {
  buildHtmlRenderDocument,
  readHtmlRenderFrameMessage,
  htmlRenderSubmitReply,
  htmlRenderAnswerStateMessage,
  type HtmlRenderSubmission,
  type HtmlRenderAnswerState,
  withPageNote,
} from '../../../ui/src/components/chat/message/parts/htmlRender';

type Props = {
  dom?: DOMProps;
  html: string;
  title: string;
  dark: boolean;
  state: HtmlRenderAnswerState;
  decline: string;
  note: string;
  noteLabel: string;
  link: (url: string) => Promise<void>;
  submit: (answer: HtmlRenderSubmission | null) => Promise<boolean>;
  drawn: () => Promise<void>;
  failure: string;
};
const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:">`;

export default function ChatPageFrame(props: Props) {
  const ref = useRef<HTMLIFrameElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const [height, resize] = useState(260);
  useEffect(() => {
    const frame = ref.current;
    if (!frame) return;
    let drawn = false;
    let active = true;
    const post = (message: unknown) => {
      if (active) frame.contentWindow?.postMessage(message, '*');
    };
    function receive(event: MessageEvent) {
      if (!active || event.source !== frame?.contentWindow || event.origin !== 'null') return;
      const message = readHtmlRenderFrameMessage(event);
      const current = latest.current;
      if (message?.kind === 'size') {
        resize(Math.max(64, Math.min(520, message.height)));
        if (!drawn) {
          drawn = true;
          void current.drawn();
        }
        return;
      }
      if (document.activeElement !== frame || (navigator.userActivation && !navigator.userActivation.isActive)) return;
      if (message?.kind === 'open-link') void current.link(message.url);
      if (!current.state.waiting) return;
      if (message?.kind === 'submit' && message.submission.summary) {
        const reply = (ok: boolean) => post(htmlRenderSubmitReply(message.id, ok ? undefined : current.failure));
        void current
          .submit(withPageNote(message.submission, current.note, current.noteLabel))
          .then(reply, () => reply(false));
      }
      if (message?.kind === 'decline')
        void current.submit(null).then((ok) => {
          if (!ok) post(htmlRenderAnswerStateMessage(latest.current.state));
        });
    }
    window.addEventListener('message', receive);
    const foreground = props.dark ? '#f5f5f7' : '#1d1d1f';
    const background = props.dark ? '#242426' : '#ffffff';
    frame.srcdoc =
      policy +
      buildHtmlRenderDocument(
        props.html,
        {
          appearance: props.dark ? 'dark' : 'light',
          variables: {
            '--foreground': foreground,
            '--background': background,
            '--primary': foreground,
            '--primary-foreground': background,
            '--font-sans': 'system-ui,sans-serif',
            '--font-mono': 'monospace',
            '--oc-text': '16px',
            '--oc-rem': '16px',
          },
        },
        { answerState: latest.current.state, declineLabel: props.decline }
      );
    return () => {
      active = false;
      window.removeEventListener('message', receive);
    };
  }, [props.html, props.dark, props.decline]);
  useEffect(() => {
    ref.current?.contentWindow?.postMessage(htmlRenderAnswerStateMessage(props.state), '*');
  }, [props.state]);
  return (
    <iframe
      title={props.title}
      ref={ref}
      sandbox="allow-scripts"
      referrerPolicy="no-referrer"
      style={{ display: 'block', border: 0, width: '100%', height }}
    />
  );
}
