import type { ChatLine } from '../../../ui/src/lib/opencode/native-host';

export function searchText(line: ChatLine) {
  return [line.text, ...(line.tools ?? []), ...(line.attachments ?? []).map((f) => f.name)].filter(Boolean).join(' ');
}

export function findMatches(lines: ChatLine[], term: string, prompts: boolean) {
  const rows: { line: ChatLine; offset: number }[] = [];
  const pattern = new RegExp(term.replace(/[.*+?^$}{()|[\]\\]/g, '\\$&'), 'giu');
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (prompts && line.kind !== 'user') continue;
    if (!term) {
      rows.push({ line, offset: 0 });
      continue;
    }
    for (const match of searchText(line).matchAll(pattern)) {
      rows.push({ line, offset: match.index });
      if (prompts) break;
    }
  }
  return rows;
}
