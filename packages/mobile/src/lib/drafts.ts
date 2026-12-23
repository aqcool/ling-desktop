import type { PromptAttachment } from '../../../ui/src/lib/opencode/native-host';
export type Draft = {
  text: string;
  id?: string;
  commandUnknown?: boolean;
  queued?: boolean;
  attachments: PromptAttachment[];
};
type Storage = {
  read(key: string): Draft | undefined;
  write(key: string, draft?: Draft): boolean;
};

export class Drafts {
  private readonly entries = new Map<string, Draft>();
  private readonly loaded = new Set<string>();
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  private storage?: Storage;
  constructor(storage?: Storage) {
    this.storage = storage;
  }
  private get(key: string) {
    if (this.storage && !this.loaded.has(key)) {
      const draft = this.storage.read(key);
      if (draft) this.entries.set(key, draft);
      this.loaded.add(key);
    }
    return this.entries.get(key);
  }
  private save(key: string, defer = false) {
    if (!this.storage) return true;
    clearTimeout(this.timers.get(key));
    this.timers.delete(key);
    if (defer)
      this.timers.set(
        key,
        setTimeout(() => this.save(key), 350)
      );
    else return this.storage.write(key, this.entries.get(key));
    return true;
  }
  flush() {
    for (const key of this.timers.keys()) this.save(key);
  }
  get hasDrafts() {
    return this.entries.size > 0;
  }
  snapshot(session: string) {
    return this.get(session);
  }
  read(session: string) {
    return this.get(session)?.text ?? '';
  }
  attachments(session: string) {
    return this.get(session)?.attachments ?? [];
  }
  commandFailed(session: string, id: string, queued = false) {
    const entry = this.get(session);
    if (entry?.id === id) {
      entry.commandUnknown = true;
      entry.queued = queued;
      this.save(session);
    }
  }
  commandUnknown(session: string) {
    return !!this.get(session)?.commandUnknown;
  }
  pending(session: string) {
    return this.get(session)?.id;
  }
  write(session: string, text: string, attachments = this.attachments(session)) {
    const prior = this.get(session);
    if (!text && !attachments.length) this.entries.delete(session);
    else if (prior?.text !== text || prior.attachments !== attachments)
      this.entries.set(session, { text, attachments });
    else return;
    this.save(session, !!text && !prior?.id && prior?.attachments === attachments);
  }
  attach(session: string, attachment: PromptAttachment) {
    this.write(session, this.read(session), [...this.attachments(session), attachment]);
  }
  submit(session: string, allocate: () => string, command = false) {
    const draft = this.get(session);
    if (!draft || (!draft.text.trim() && !draft.attachments.length)) return;
    draft.id ??= allocate();
    // A command can complete without a prompt receipt, including during process termination.
    if (command) draft.commandUnknown = true;
    if (!this.save(session)) throw new Error('Could not save pending message');
    return { id: draft.id, text: draft.text.trim(), attachments: draft.attachments };
  }
  move(from: string, to: string) {
    const draft = this.get(from);
    if (!draft || from === to) return;
    if (this.get(to)) throw new Error('Conflicting draft');
    if (this.storage && !this.storage.write(to, draft)) throw new Error('Could not move draft');
    this.entries.set(to, draft);
    this.entries.delete(from);
    this.save(from);
  }
  confirm(session: string, id: string) {
    if (this.get(session)?.id !== id) return false;
    this.entries.delete(session);
    this.save(session);
    return true;
  }
  reconcile(session: string, lines: readonly { id: string; kind: string }[]) {
    const id = this.get(session)?.id;
    if (!id || !lines.some((line) => line.id === id && (line.kind === 'user' || line.kind === 'queued'))) return false;
    return this.confirm(session, id);
  }
}
