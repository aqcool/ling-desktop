export type { Nodes as MarkdownNode } from 'mdast';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { renderMermaidASCII, renderMermaidSVG } from 'beautiful-mermaid';
import { renderToString } from 'katex';
import { fenceReplyUiBlocks, replyUiBlockProgram } from '../../components/chat/uiBlocks/taggedBlocks';
import { parseUiBlock, type ExtensionBlocks } from '../../components/chat/uiBlocks/catalog';
import { uiBlockKey } from '../../components/chat/uiBlocks/answer';

export function markdown(text: string) {
  try {
    const source = fenceReplyUiBlocks(text);
    return { source, nodes: fromMarkdown(source).children };
  } catch {
    return { source: text, nodes: [{ type: 'text' as const, value: text }] };
  }
}
export function diagramImage(text: string, bg: string, fg: string) {
  if (text.length > 32000) return;
  try {
    const svg = renderMermaidSVG(text, { bg, fg });
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  } catch {
    return;
  }
}
export function diagram(text: string) {
  try {
    return renderMermaidASCII(text);
  } catch {
    return text;
  }
}
export function formula(text: string) {
  try {
    return renderToString(text, { output: 'mathml', throwOnError: true, trust: false, maxExpand: 500, maxSize: 20 });
  } catch {
    return null;
  }
}
export function replyProgram(value: string, meta?: string | null, extensions?: ExtensionBlocks) {
  const code = value ? value + '\n' : '';
  return { block: uiBlockKey(code), parsed: parseUiBlock(replyUiBlockProgram(code, meta), true, false, extensions) };
}

export function pipeTable(value: string) {
  const lines = value.trim().split(/\r?\n/);
  if (lines.length < 2 || !lines[0].includes('|') || !lines[1].includes('|')) return;
  const cells = (row: string) => {
    const text = row.trim().replace(/^\|/, '');
    const result: string[] = [];
    let value = '';
    for (let i = 0; i < text.length; i++) {
      if (text[i] === '\\' && i + 1 < text.length) {
        const char = text[++i];
        value += char === '|' ? char : '\\' + char;
      } else if (text[i] === '|') {
        result.push(value.trim());
        value = '';
      } else value += text[i];
    }
    if (value || !text.endsWith('|')) result.push(value.trim());
    return result;
  };
  const header = cells(lines[0]);
  const bars = cells(lines[1]);
  if (bars.length !== header.length || !bars.every((cell) => /^:?-+:?$/.test(cell))) return;
  const rows = lines.slice(2).map(cells);
  if (rows.some((row) => row.length > header.length) || header.length * (rows.length + 1) > 1000) return;
  return [header, ...rows.map((row) => header.map((_, i) => row[i] ?? ''))];
}
