import { classHighlighter, highlightCode } from '@lezer/highlight';
import { codeBlockLanguageResolver } from '../codemirror/languageByExtension';

export async function codeTokens(source: string, lang: string) {
  const resolved = codeBlockLanguageResolver(lang);
  if (!resolved) return;
  const language = 'parser' in resolved ? resolved : (await resolved.load()).language;
  const parts: { text: string; classes: string }[] = [];
  highlightCode(
    source,
    language.parser.parse(source),
    classHighlighter,
    (text, classes) => parts.push({ text, classes }),
    () => parts.push({ text: '\n', classes: '' })
  );
  return parts;
}
