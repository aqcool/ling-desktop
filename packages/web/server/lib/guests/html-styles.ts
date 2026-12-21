import { GUEST_SCROLLBAR_CSS, GUEST_SCROLLBAR_SCRIPT } from '@ling/sdk';
import { GUEST_UI_LOOK_CSS } from '@ling/sdk/ui';

const GUEST_COLOR_SCHEME_META = '<meta name="color-scheme" content="light dark">';
const LEADING_DOCTYPE = /^\s*<!doctype[^>]*>/i;

const declareColorScheme = (html: string) => {
  const doctype = LEADING_DOCTYPE.exec(html)?.[0] ?? '';
  return `${doctype}${GUEST_COLOR_SCHEME_META}${html.slice(doctype.length)}`;
};

export const injectGuestDocumentStyles = (html: string) => `${declareColorScheme(html)}\n<style data-ling-guest-styles>${GUEST_SCROLLBAR_CSS}${GUEST_UI_LOOK_CSS}</style>\n<script data-ling-guest-scrollbar>${GUEST_SCROLLBAR_SCRIPT}</script>`;
