import React from 'react';
import { Icon } from '@/components/icon/Icon';
import { SettingsCheckboxRow, SettingsChipGroup } from '@/components/sections/shared/SettingsSection';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ScrollableOverlay } from '@/components/ui/ScrollableOverlay';
import { Spinner } from '@/components/ui/spinner';
import { useI18n } from '@/lib/i18n';
import { getIntlLocale } from '@/lib/i18n/intl';
import { cn, formatDirectoryName } from '@/lib/utils';
import { useGlobalSessionsStore } from '@/stores/useGlobalSessionsStore';
import { useProjectsStore } from '@/stores/useProjectsStore';
import { SessionSearchInput } from '../SessionSearchInput';
import { groupByProject } from './importProjects';
import { sources, useSessionImport, type ImportPlan, type ImportSession } from './useSessionImport';

const names = { codex: 'Codex', antigravity: 'Antigravity', claude: 'Claude Code', zcode: 'ZCode' };
const pageSize = 40;

export function SessionImportDialog({ projectId, onClose }: { projectId: string | null; onClose: () => void }) {
  const { t, locale } = useI18n();
  const { data, active, reload, phase, done, run, outcome, error } = useSessionImport();
  const loading = phase === 'loading';
  const importing = phase === 'importing';
  const existing = useGlobalSessionsStore(s => s.entityById);
  const projects = useProjectsStore(s => s.projects);
  const scope = projects.find(p => p.id === projectId);
  const [onlyProject, setOnlyProject] = React.useState(Boolean(projectId));
  const [search, setSearch] = React.useState('');
  const [selected, setSelected] = React.useState(new Set<string>());
  const [expanded, setExpanded] = React.useState(new Map<string, boolean>());
  const date = React.useMemo(() => new Intl.DateTimeFormat(getIntlLocale(locale), { dateStyle: 'short' }), [locale]);
  const groups = React.useMemo(() => data ? groupByProject(data.sessions, projects) : [], [data, projects]);
  const query = search.toLowerCase();
  const imported = (id: string) => existing.has(id) || done.has(id);
  const visible = groups.flatMap(group => {
    if (onlyProject && scope && group.projectId !== scope.id) return [];
    const items = !query || group.name.toLowerCase().includes(query) || group.path?.toLowerCase().includes(query)
      ? group.items : group.items.filter(item => item.title.toLowerCase().includes(query) || item.directory.toLowerCase().includes(query));
    if (!items.length) return [];
    const available = group.path ? items.filter(item => !imported(item.id)) : [];
    return [{ ...group, items, available }];
  });
  const available = visible.flatMap(group => group.available);
  const chosen = available.filter(item => selected.has(item.id));
  const select = (items: ImportSession[], checked: boolean) => setSelected(previous => {
    const next = new Set(previous);
    for (const item of items) {
      if (checked) next.add(item.id);
      else next.delete(item.id);
    }
    return next;
  });
  const importSelected = () => {
    const plan: ImportPlan = new Map();
    for (const group of visible) {
      const ids = group.available.filter(item => selected.has(item.id)).map(item => item.id);
      if (group.path && ids.length) plan.set(group.path, { projectId: group.projectId, ids });
    }
    void run(plan);
  };
  const failed = new Set(outcome?.failed);
  const refresh = t('sessionImport.refresh');
  const status = [
    data && error && t(error),
    outcome && t('sessionImport.result', {
      imported: outcome.imported.length, skipped: outcome.skipped.length, failed: outcome.failed.length,
    }),
    data && data.unreadable > 0 && t('sessionImport.partial', { count: data.unreadable }),
  ].filter(Boolean).join(' · ');

  return (
    <Dialog open onOpenChange={open => { if (!open && !importing) onClose(); }}>
      <DialogContent showCloseButton={!importing} className="h-[min(38rem,85vh)] max-w-2xl gap-3">
        <DialogHeader>
          <DialogTitle>{t('sessionImport.title')}</DialogTitle>
          <DialogDescription>{t('sessionImport.notice')}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SettingsChipGroup
            aria-label={t('sessionImport.title')}
            value={active}
            options={sources.map(value => ({
              value, label: names[value], disabled: importing || (data && !data.sources.includes(value)),
            }))}
            onChange={value => {
              if (value === active) return;
              setSelected(new Set());
              setExpanded(new Map());
              reload(value);
            }}
          />
          {scope && <SettingsCheckboxRow
            label={<>{t('sessionImport.onlyProject')}<bdi className="ms-1">{scope.label || formatDirectoryName(scope.path)}</bdi></>}
            checked={onlyProject} disabled={importing} onChange={checked => { setSelected(new Set()); setOnlyProject(checked); }} />}
        </div>
        <SessionSearchInput
          value={search} onSearch={setSearch} active={!importing} debounceMs={0}
          placeholder={t('sessions.sidebar.header.search.placeholder')} clearLabel={t('sessions.sidebar.header.search.clear')}
          trailing={
            <Button variant="ghost" size="icon" disabled={loading || importing} aria-label={refresh} title={refresh}
              onClick={() => { setSelected(new Set()); reload(); }}>
              <Icon name="refresh" className="size-4" />
            </Button>
          }
        />
        <ScrollableOverlay key={active + search + onlyProject} outerClassName="min-h-24 flex-1" disableHorizontal>
          {!data && error ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 px-4 text-center typography-ui-label">
              <p role="alert" className="text-[var(--status-error-text)]">{t(error)}</p>
              <Button variant="outline" onClick={() => reload()}>{t('sessions.sidebar.group.empty.retry')}</Button>
            </div>
          ) : loading || !visible.length ? (
            <div className="py-8 text-center typography-ui-label text-muted-foreground" role="status">
              {loading ? <Spinner className="mx-auto" aria-label={t('sessions.sidebar.group.empty.loadingSessions')} />
                : !data?.sources.length ? t('sessionImport.none') : t('sessions.sidebar.empty.noMatches.title')}
            </div>
          ) : visible.map(group => {
            const name = group.name || t('chat.textSelection.toast.noProject');
            const folder = group.path ?? group.items[0]?.directory;
            const count = group.available.filter(item => selected.has(item.id)).length;
            const total = group.available.length;
            return (
              <Collapsible key={group.key} className="pb-1"
                open={query ? undefined : expanded.get(group.key) ?? visible.length === 1}
                defaultOpen={Boolean(query)}
                onOpenChange={open => {
                  if (!query) setExpanded(previous => new Map(previous).set(group.key, open));
                }}>
                <div className="flex items-center gap-1 ps-2">
                  <Checkbox checked={total > 0 && count === total} indeterminate={count > 0 && count < total}
                    disabled={!total || importing} ariaLabel={`${t('sessionImport.selectAll')} ${name}`}
                    onChange={checked => select(group.available, checked)} />
                  <CollapsibleTrigger className="group min-w-0 flex-1 gap-2 typography-ui-label">
                    <Icon name="folder" className="size-4 shrink-0 text-muted-foreground" />
                    <span className="flex min-w-0 flex-1 items-baseline gap-2">
                      <bdi className="max-w-1/2 truncate font-medium" title={name}>{name}</bdi>
                      {folder && <span className="min-w-0 flex-1 truncate typography-meta text-muted-foreground" dir="ltr" title={folder}>{folder}</span>}
                    </span>
                    <span className="flex shrink-0 items-center gap-2 typography-meta text-muted-foreground">
                      {!group.path ? t('sessionImport.projectUnavailable') : !group.projectId && total > 0 && t('sessionImport.newProject')}
                      <span className="tabular-nums" dir="ltr">{count ? `${count}/${total}` : group.items.length}</span>
                      <Icon name="arrow-right-s" className="size-4 group-aria-expanded:rotate-90 rtl:group-aria-expanded:-rotate-90" />
                    </span>
                  </CollapsibleTrigger>
                </div>
                <CollapsibleContent>
                  <SessionRows items={group.items} render={item => {
                    const copied = imported(item.id);
                    const line = outcome?.invalidLines[item.id];
                    const disabled = copied || importing || !group.path;
                    return (
                      <label key={item.id} className={cn('flex items-center gap-2 py-1.5 ps-8 pe-2 typography-ui-label',
                        disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer text-foreground/80 hover:text-foreground')}>
                        <Checkbox checked={!copied && selected.has(item.id)} disabled={disabled} ariaLabel={item.title}
                          onChange={checked => select([item], checked)} />
                        <span className="min-w-0 flex-1 truncate oc-ui-start-align" dir="auto" title={item.title}>{item.title}</span>
                        <span className="inline-flex shrink-0 items-center gap-2 typography-meta text-muted-foreground">
                          {copied ? <span>{t('sessionImport.imported')}</span>
                            : failed.has(item.id) ? (
                              <span className="text-[var(--status-error-text)]">
                                {line ? t('sessionImport.invalidLine', { line }) : t('sessionImport.itemFailed')}
                              </span>
                            )
                            : item.archived && <span>{t('sessionImport.archived')}</span>}
                          {item.updated > 0 && <span>{date.format(item.updated)}</span>}
                        </span>
                      </label>
                    );
                  }} />
                </CollapsibleContent>
              </Collapsible>
            );
          })}
        </ScrollableOverlay>
        <p role="status" title={status} className={cn('min-h-5 shrink-0 truncate typography-meta',
          error || failed.size ? 'text-[var(--status-error-text)]' : 'text-muted-foreground')}>
          {status}
        </p>
        <DialogFooter className="items-center">
          <label className="me-auto flex items-center gap-2 typography-ui-label">
            <Checkbox checked={available.length > 0 && chosen.length === available.length}
              indeterminate={chosen.length > 0 && chosen.length < available.length}
              onChange={checked => select(available, checked)}
              disabled={!available.length || importing || loading} ariaLabel={t('sessionImport.selectAll')} />
            {t('sessionImport.selectAll')} ({available.length})
          </label>
          <Button variant="outline" disabled={importing} onClick={onClose}>{t('dialog.common.actions.close')}</Button>
          <Button disabled={!chosen.length || loading || importing} onClick={importSelected}>
            {importing && <Spinner aria-hidden />}
            {importing ? t('sessionImport.busy') : <>{t('settings.common.actions.import')} ({chosen.length})</>}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SessionRows({ items, render }: { items: ImportSession[]; render: (item: ImportSession) => React.ReactNode }) {
  const { t } = useI18n();
  const [limit, setLimit] = React.useState(pageSize);
  return (
    <>
      {items.slice(0, limit).map(render)}
      {items.length > limit && (
        <Button variant="ghost" className="w-full" onClick={() => setLimit(limit + pageSize)}>{t('sessions.sidebar.group.showMore')}</Button>
      )}
    </>
  );
}
