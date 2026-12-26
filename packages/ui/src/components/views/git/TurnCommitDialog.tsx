import React from 'react';
import { toast } from '@/components/ui';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { useRuntimeAPIs } from '@/hooks/useRuntimeAPIs';
import type { GitTurnSelection } from '@/lib/api/git-turn';
import { useI18n } from '@/lib/i18n';
import { useGitStore } from '@/stores/useGitStore';
import { useLastTurnDiff } from '../useLastTurnDiff';
import type { TurnSnapshotDiff } from '../turnSnapshotDiff';
import { captureGitActionRuntime } from './gitActionRuntime';

type Files = GitTurnSelection['files'];
type Action = GitTurnSelection['action'];

function turnFiles(diffs: readonly TurnSnapshotDiff[]): Files {
  return diffs.flatMap(({ file, patch }) => {
    const hunks = patch?.split(/(?=^@@ )/m).filter(hunk => hunk.startsWith('@@ ')) ?? [];
    return file && hunks.length ? [{ file, hunks, selected: hunks.map((_, index) => index) }] : [];
  });
}

type DialogProps = { directory: string; diffs: readonly TurnSnapshotDiff[] };

export function TurnCommitDialog({ directory, diffs }: DialogProps) {
  const { t } = useI18n();
  const [open, setOpen] = React.useState(false);
  if (!diffs.some(entry => entry.file && /^@@ /m.test(entry.patch ?? ''))) return null;
  return <>
    <Button size="xs" variant="outline" onClick={() => setOpen(true)}>{t('gitView.turn.commit')}</Button>
    {open && <Review directory={directory} diffs={diffs} action="commit" close={() => setOpen(false)} />}
  </>;
}

type Request = { sessionId: string; turnId?: string; action: Action; directory: string; close: () => void };

export default function ChatTurnReview({ sessionId, turnId, action, directory, close }: Request) {
  const { t } = useI18n();
  const { diffs, error, settled } = useLastTurnDiff(sessionId, directory, { enabled: true, live: false, from: turnId });
  if (settled && diffs.some(entry => entry.file && /^@@ /m.test(entry.patch ?? ''))) {
    return <Review directory={directory} diffs={diffs} action={action} close={close} />;
  }
  return <Dialog open onOpenChange={next => { if (!next) close(); }}>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{t(action === 'commit' ? 'gitView.turn.commit' : 'gitView.turn.revert')}</DialogTitle>
        <DialogDescription>{error || t(settled ? 'diffView.state.noLastTurnChanges' : 'diffView.state.loadingChanges')}</DialogDescription>
      </DialogHeader>
    </DialogContent>
  </Dialog>;
}

function Review({ directory, diffs, action, close }: DialogProps & Pick<Request, 'action' | 'close'>) {
  const { git } = useRuntimeAPIs();
  const { t } = useI18n();
  const [rows, setRows] = React.useState(() => turnFiles(diffs));
  const [draft, setDraft] = React.useState<string>();
  const [mixed, setMixed] = React.useState<string[]>([]);
  const [reverting, setReverting] = React.useState(action === 'revert');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const files = rows.filter(row => row.selected.length > 0);
  const names = files.map(row => row.file.split('/').pop()).slice(0, 3).join(', ');
  const message = draft ?? t('gitView.turn.message', { files: files.length > 3 ? names + ' …' : names });
  const reset = () => {
    setError('');
    setMixed([]);
    setReverting(action === 'revert');
  };
  const select = (row: Files[number], selected: number[]) => {
    reset();
    setRows(current => current.map(item => item === row ? { ...item, selected } : item));
  };

  const submit = async (action: Action) => {
    if (!git.applyGitTurn || busy || !files.length) return;
    const { inVisit } = captureGitActionRuntime(directory, git);
    setBusy(true);
    setError('');
    try {
      const result = await inVisit(git.applyGitTurn(directory, { action, files, confirmed: mixed, message: action === 'commit' ? message : undefined }));
      if (!result.success) {
        setMixed(result.mixed);
        return;
      }
      const store = useGitStore.getState();
      store.bumpIndexRevision(directory);
      void Promise.allSettled([store.fetchStatus(directory, git, { force: true }), store.fetchLog(directory, git), store.fetchBranches(directory, git)]);
      toast.success(t(action === 'commit' ? 'gitView.toast.commitCreated' : 'gitView.operation.state.succeeded'));
      close();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('gitView.operation.state.failed'));
    } finally {
      setBusy(false);
    }
  };

  const title = t(reverting ? 'gitView.turn.revert' : 'gitView.turn.commit');
  return <Dialog open onOpenChange={next => { if (!next && !busy) close(); }}>
      <DialogContent className="flex max-h-[85dvh] max-w-2xl flex-col gap-3">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{t('gitView.turn.hint')}</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 overflow-auto rounded-lg border border-border">
          {rows.map(row => <div key={row.file} className="border-b border-border px-3 py-2 last:border-0">
            <div className="flex items-center gap-2">
              <Checkbox checked={row.selected.length === row.hunks.length} disabled={busy}
                indeterminate={row.selected.length > 0 && row.selected.length < row.hunks.length}
                ariaLabel={row.file} onChange={on => select(row, on ? row.hunks.map((_, i) => i) : [])} />
              <bdi className="truncate typography-ui-label" dir="ltr">{row.file}</bdi>
            </div>
            {row.hunks.map((hunk, index) => <div key={index} className="mt-2 flex items-start gap-2 ps-4">
              <Checkbox checked={row.selected.includes(index)} disabled={busy} ariaLabel={row.file + ' ' + hunk.split('\n', 1)[0]}
                onChange={on => select(row, on ? [...row.selected, index] : row.selected.filter(value => value !== index))} />
              <pre dir="ltr" className="max-h-40 min-w-0 flex-1 overflow-auto rounded bg-muted p-2 text-start font-mono typography-meta">{hunk}</pre>
            </div>)}
          </div>)}
        </div>
        {mixed.length > 0 && <p role="alert" className="break-words typography-meta text-[var(--status-warning)]">{t('gitView.turn.mixed')} <bdi>{mixed.join(', ')}</bdi></p>}
        {error && <p role="alert" className="break-words typography-meta text-destructive">{error}</p>}
        {reverting
          ? <p className="typography-meta text-destructive">{t(files.length === 1 ? 'gitView.changes.revertAllDescriptionSingle' : 'gitView.changes.revertAllDescriptionPlural', { count: files.length })}</p>
          : <Textarea rows={2} disabled={busy} aria-label={t('gitView.commit.messagePlaceholder')} value={message} onChange={event => setDraft(event.currentTarget.value)} />}
        <DialogFooter>
          {!reverting && <Button variant="ghost" className="me-auto text-destructive" disabled={busy || !files.length} onClick={() => {
            reset();
            setReverting(true);
          }}>{t('gitView.turn.revert')}</Button>}
          <Button variant="outline" disabled={busy} onClick={() => reverting && action === 'commit' ? reset() : close()}>{t('gitView.common.cancel')}</Button>
          <Button variant={reverting ? 'destructive' : 'default'} disabled={busy || !files.length || (!reverting && !message.trim())}
            onClick={() => void submit(reverting ? 'revert' : 'commit')}>{busy ? t('gitView.common.processing') : title}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>;
}
