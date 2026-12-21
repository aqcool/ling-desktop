import React from 'react';
import { Icon } from '@/components/icon/Icon';
import { SettingsCheckboxRow, SettingsChipGroup } from '@/components/sections/shared/SettingsSection';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ScrollableOverlay } from '@/components/ui/ScrollableOverlay';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { useI18n } from '@/lib/i18n';
import { getIntlLocale } from '@/lib/i18n/intl';
import { traitsOf } from '@/lib/locations/traits';
import { resolveProjectForSessionDirectory } from '@/lib/projectResolution';
import { cn, formatDirectoryName } from '@/lib/utils';
import { useGlobalSessionsStore } from '@/stores/useGlobalSessionsStore';
import { useProjectsStore } from '@/stores/useProjectsStore';
import { useSessionUIStore } from '@/sync/session-ui-store';
import { SessionSearchInput } from '../SessionSearchInput';
import { useProjectsInSidebarOrder } from '../sidebar/list/useProjectsInSidebarOrder';
import { sources, useSessionImport } from './useSessionImport';

const names = { codex: 'Codex', antigravity: 'Antigravity', claude: 'Claude Code', zcode: 'ZCode' };
const pageSize = 80;

export function SessionImportDialog({ projectId, onClose }: { projectId: string | null; onClose: () => void }) {
  const { t, locale } = useI18n();
  const { data, active, reload, phase, done, run, outcome, error } = useSessionImport();
  const loading = phase === 'loading';
  const importing = phase === 'importing';
  const existing = useGlobalSessionsStore(s => s.entityById);
  const ordered = useProjectsInSidebarOrder(useProjectsStore(s => s.projects));
  const projects = React.useMemo(() => ordered.filter(p => !traitsOf(p.path).foreignDisk), [ordered]);
  const worktrees = useSessionUIStore(s => s.availableWorktreesByProject);
  const [targetId, setTargetId] = React.useState(() => projectId ?? useProjectsStore.getState().activeProjectId ?? '');
  const target = projects.find(p => p.id === targetId);
  const [onlyProject, setOnlyProject] = React.useState(Boolean(projectId));
  const [search, setSearch] = React.useState('');
  const [limit, setLimit] = React.useState(pageSize);
  const [selected, setSelected] = React.useState(new Set<string>());
  const date = React.useMemo(() => new Intl.DateTimeFormat(getIntlLocale(locale), { dateStyle: 'short' }), [locale]);
  const scoped = React.useMemo(() => {
    if (!onlyProject) return data?.sessions ?? [];
    if (!target || !data) return [];
    return data.sessions.filter(item => resolveProjectForSessionDirectory(projects, worktrees, item.directory)?.id === target.id);
  }, [data, onlyProject, projects, worktrees, target]);
  const query = search.toLowerCase();
  const sessions = query ? scoped.filter(item => item.title.toLowerCase().includes(query) || item.directory.toLowerCase().includes(query)) : scoped;
  const available = sessions.filter(item => !existing.has(item.id) && !done.has(item.id));
  const ids = available.filter(item => selected.has(item.id)).map(item => item.id);
  const failed = new Set(outcome?.failed);
  const reset = () => {
    setSelected(new Set());
    setLimit(pageSize);
  };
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
        <SettingsChipGroup
          className="self-start"
          aria-label={t('sessionImport.title')}
          value={active}
          options={sources.map(value => ({
            value, label: names[value], disabled: importing || (data && !data.sources.includes(value)),
          }))}
          onChange={value => { if (value !== active) { reset(); reload(value); } }}
        />
        <div className="flex flex-wrap items-center gap-3">
          <Select value={target?.id ?? ''} disabled={importing || !projects.length} onValueChange={id => { reset(); setTargetId(id); }}>
            <SelectTrigger className="min-w-0 flex-1" aria-label={t('settings.common.scope.project')} title={target?.path}>
              <SelectValue placeholder={projects.length ? t('settings.common.scope.project') : t('sessions.sidebar.empty.noProjects.title')}>
                {target && (target.label || formatDirectoryName(target.path))}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {projects.map(project => (
                <SelectItem key={project.id} value={project.id}>
                  <bdi>{project.label || formatDirectoryName(project.path)}</bdi>
                  <span dir="ltr" className="ms-2 truncate typography-meta text-muted-foreground">{project.path}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <SettingsCheckboxRow label={t('sessionImport.onlyProject')} checked={onlyProject} disabled={importing}
            onChange={checked => { reset(); setOnlyProject(checked); }} />
        </div>
        <SessionSearchInput
          value={search} onSearch={value => { reset(); setSearch(value); }} active={!importing} debounceMs={0}
          placeholder={t('sessions.sidebar.header.search.placeholder')} clearLabel={t('sessions.sidebar.header.search.clear')}
          trailing={
            <Button variant="ghost" size="icon" disabled={loading || importing} aria-label={refresh} title={refresh}
              onClick={() => { reset(); reload(); }}>
              <Icon name="refresh" className="size-4" />
            </Button>
          }
        />
        <ScrollableOverlay key={active + search + targetId + onlyProject} outerClassName="min-h-24 flex-1" disableHorizontal>
          {!data && error ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 px-4 text-center typography-ui-label">
              <p role="alert" className="text-[var(--status-error-text)]">{t(error)}</p>
              <Button variant="outline" onClick={() => reload()}>{t('sessions.sidebar.group.empty.retry')}</Button>
            </div>
          ) : loading || !sessions.length ? (
            <div className="py-8 text-center typography-ui-label text-muted-foreground" role="status">
              {loading ? <Spinner className="mx-auto" aria-label={t('sessions.sidebar.group.empty.loadingSessions')} />
                : !data?.sources.length ? t('sessionImport.none') : t('sessions.sidebar.empty.noMatches.title')}
            </div>
          ) : sessions.slice(0, limit).map(item => {
            const imported = existing.has(item.id) || done.has(item.id);
            const disabled = imported || importing;
            return (
              <label key={item.id} className={cn('flex items-center gap-2 px-2 py-1.5 typography-ui-label',
                disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer text-foreground/80 hover:text-foreground')}>
                <Checkbox
                  checked={!imported && selected.has(item.id)} disabled={disabled} ariaLabel={item.title}
                  onChange={checked => setSelected(previous => {
                    const next = new Set(previous);
                    if (checked) next.add(item.id);
                    else next.delete(item.id);
                    return next;
                  })}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate oc-ui-start-align" dir="auto" title={item.title}>{item.title}</span>
                  {item.directory && (
                    <span className="block truncate oc-ui-start-align typography-meta text-muted-foreground" dir="ltr" title={item.directory}>
                      {item.directory}
                    </span>
                  )}
                </span>
                <span className="inline-flex shrink-0 items-center gap-2 typography-meta text-muted-foreground">
                  {imported ? <span>{t('sessionImport.imported')}</span>
                    : failed.has(item.id) ? <span className="text-[var(--status-error-text)]">{t('sessionImport.itemFailed')}</span>
                    : item.archived && <span>{t('sessionImport.archived')}</span>}
                  {item.updated > 0 && <span>{date.format(item.updated)}</span>}
                </span>
              </label>
            );
          })}
          {!loading && sessions.length > limit && (
            <Button variant="ghost" className="w-full" onClick={() => setLimit(limit + pageSize)}>{t('sessions.sidebar.group.showMore')}</Button>
          )}
        </ScrollableOverlay>
        <p role="status" title={status} className={cn('min-h-5 shrink-0 truncate typography-meta',
          error || failed.size ? 'text-[var(--status-error-text)]' : 'text-muted-foreground')}>
          {status}
        </p>
        <DialogFooter className="items-center">
          <label className="me-auto flex items-center gap-2 typography-ui-label">
            <Checkbox checked={available.length > 0 && ids.length === available.length}
              indeterminate={ids.length > 0 && ids.length < available.length}
              onChange={checked => setSelected(new Set(checked ? available.map(item => item.id) : []))}
              disabled={!available.length || importing || loading} ariaLabel={t('sessionImport.selectAll')} />
            {t('sessionImport.selectAll')} ({available.length})
          </label>
          <Button variant="outline" disabled={importing} onClick={onClose}>{t('dialog.common.actions.close')}</Button>
          <Button disabled={!target || !ids.length || loading || importing} onClick={() => target && void run(target, ids)}>
            {importing && <Spinner aria-hidden />}
            {importing ? t('sessionImport.busy') : <>{t('settings.common.actions.import')} ({ids.length})</>}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
