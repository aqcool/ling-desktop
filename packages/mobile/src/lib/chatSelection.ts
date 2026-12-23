import type { SelectableUnit } from '../../../ui/src/components/chat/messageSelection/selectableUnits';
import type { ChatLine, HostFile } from '../../../ui/src/lib/opencode/native-host';

type Row = { unit: SelectableUnit; ids: string[]; files: HostFile[] };
export function shareRows(lines: ChatLine[]) {
  const rows: Row[] = [];
  let answer: Row | undefined;
  let prompt: string | undefined;
  let stopped = false;
  const refsByPrompt = new Map<string, { id: string; text: string }[]>();
  let open: string | undefined;
  let pending: { id: string; text: string }[] = [];
  for (const line of lines) {
    if (line.reference) {
      const ref = line.reference.payload;
      const text =
        ref.kind === 'chat-quote'
          ? [
              ref.quote
                .split('\n')
                .map((s) => '> ' + s)
                .join('\n'),
              ref.text,
            ]
              .filter(Boolean)
              .join('\n\n')
          : ref.title;
      const entry = { id: line.id, text };
      // The host may place an earlier context record after its prompt on a timestamp tie.
      if (open && line.id < open) refsByPrompt.get(open)?.push(entry);
      else pending.push(entry);
    } else if (line.kind === 'user') {
      open = line.id;
      refsByPrompt.set(line.id, pending);
      pending = [];
    } else if (
      line.kind === 'assistant' ||
      line.kind === 'error' ||
      line.event === 'compaction' ||
      line.event === 'shell' ||
      line.leadReply ||
      line.answer
    ) {
      pending = [];
      open = undefined;
    }
  }
  for (const line of lines) {
    if (line.kind === 'user') {
      const refs = (refsByPrompt.get(line.id) ?? [])
        .sort((a, b) => (a.id < b.id ? -1 : a.id === b.id ? 0 : 1))
        .map((ref) => ref.text);
      const files = line.attachments ?? [];
      const text = [
        ...refs,
        line.text,
        ...files.map((file) => file.name || file.mime),
        ...(line.agents ?? []).map((a) => '@' + a.name),
        ...(line.skills ?? []).map((s) => '$' + s.name),
      ]
        .filter(Boolean)
        .join('\n\n');
      answer = undefined;
      prompt = line.id;
      stopped = false;
      if (text)
        rows.push({
          unit: { kind: 'prompt', text, key: 'prompt:' + prompt, messageId: line.id },
          ids: [line.id],
          files,
        });
      continue;
    }
    if (line.kind !== 'assistant') {
      if (
        line.event === 'compaction' ||
        line.leadReply ||
        line.answer ||
        line.kind === 'error' ||
        (stopped && line.kind === 'event' && line.event !== 'shell')
      ) {
        answer = undefined;
        prompt = undefined;
        stopped = false;
      }
      continue;
    }
    stopped = !!line.turnEnd;
    if (!answer) {
      answer = {
        unit: {
          kind: 'answer',
          key: 'answer:' + (prompt ?? line.id),
          messageId: line.id,
          segments: [],
          providerID: null,
          modelID: null,
        },
        ids: [],
        files: [],
      };
      rows.push(answer);
    }
    answer.ids.push(line.id);
    const unit = answer.unit;
    if (unit.kind !== 'answer') continue;
    const parts = line.parts?.flatMap((p) => (p.type === 'text' && p.text.trim() ? [p.text] : [])) ?? [line.text];
    unit.segments.push(...parts.filter(Boolean));
    unit.messageId = line.id;
    unit.modelID = line.model?.id ?? unit.modelID;
    unit.providerID = line.model?.providerID ?? unit.providerID;
  }
  return rows.filter((r) => r.unit.kind === 'prompt' || r.unit.segments.length);
}

export function selectedRows(rows: Row[], keys: string[], fresh: Row[]) {
  const byKey = new Map(fresh.map((r) => [r.unit.key, r]));
  const selected = new Set(keys);
  return rows.filter(({ unit, files }) => {
    const match = byKey.get(unit.key);
    return (
      selected.has(unit.key) &&
      match &&
      JSON.stringify(unit) === JSON.stringify(match.unit) &&
      files.length === match.files.length &&
      files.every(
        (file, i) =>
          file.uri === match.files[i].uri && file.data === match.files[i].data && file.mime === match.files[i].mime
      )
    );
  });
}
