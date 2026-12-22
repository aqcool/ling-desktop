import React from 'react';
import { z } from 'zod';
import type { I18nKey } from '@/lib/i18n';
import { opencodeClient } from '@/lib/opencode/client';
import { requestOpenCodeTrust } from '@/lib/opencodeTrust';
import { runtimeFetch } from '@/lib/runtime-fetch';
import { captureRuntimeInstance } from '@/lib/runtime-switch';
import { refreshGlobalSessionsForDirectories, useGlobalSessionsStore } from '@/stores/useGlobalSessionsStore';
import { useProjectsStore } from '@/stores/useProjectsStore';
import { getAllSyncSessions } from '@/sync/sync-refs';

export type ImportPlan = Map<string, { projectId?: string; ids: string[] }>;

const source = z.enum(['codex', 'antigravity', 'claude', 'zcode']);
type Source = z.infer<typeof source>;
export const sources = source.options;
const listing = z.object({
  active: source,
  sources: z.array(source),
  sessions: z.array(z.object({
    id: z.string(), title: z.string(), directory: z.string(), projectPath: z.string().nullable(),
    updated: z.number(), archived: z.boolean(),
  })),
  unreadable: z.number(),
});
export type ImportSession = z.infer<typeof listing>['sessions'][number];
const result = z.object({
  imported: z.array(z.string()), skipped: z.array(z.string()), failed: z.array(z.string()),
  invalidLines: z.record(z.string(), z.number().int().positive()).default({}),
});

async function requestError(response: Response, fallback: I18nKey): Promise<I18nKey> {
  const body = z.object({ code: z.string() }).safeParse(await response.json().catch(() => null));
  switch (body.data?.code) {
    case 'opencode_trust_required': return 'sessionImport.trustRequired';
    case 'desktop_only': return 'sessionImport.desktopRequired';
    case 'opencode_not_ready': return 'sessionImport.notReady';
    case 'local_runtime_required': return 'sessionImport.localRequired';
    case 'local_project_required':
    case 'project_unavailable': return 'sessionImport.projectUnavailable';
    case 'history_unreadable': return 'sessionImport.readFailed';
    default: return fallback;
  }
}

export function useSessionImport() {
  const [request, setRequest] = React.useState<{ source?: Source }>({});
  const [data, setData] = React.useState<z.infer<typeof listing>>();
  const [phase, setPhase] = React.useState<'loading' | 'ready' | 'importing'>('loading');
  const [error, setError] = React.useState<I18nKey>();
  const [outcome, setOutcome] = React.useState<z.infer<typeof result>>();
  const [done, setDone] = React.useState(new Set<string>());
  const [current] = React.useState<() => boolean>(captureRuntimeInstance);
  const active = request.source ?? data?.active ?? 'codex';

  const reload = (source = data?.sources.length ? data.active : request.source) => {
    setPhase('loading');
    setData(undefined);
    setError(undefined);
    setOutcome(undefined);
    setRequest({ source });
  };

  React.useEffect(() => {
    const controller = new AbortController();
    const live = () => current() && !controller.signal.aborted;
    const load = async () => {
      try {
        const response = await runtimeFetch('/api/session-import/sessions', {
          query: request, signal: controller.signal, isCurrentVisit: live,
        });
        if (!response.ok) {
          const key = await requestError(response, 'sessionImport.listFailed');
          if (live()) setError(key);
          return;
        }
        const page = listing.parse(await response.json());
        if (live()) setData(page);
      } catch {
        if (live()) setError('sessionImport.listFailed');
      } finally {
        if (live()) setPhase('ready');
      }
    };
    void load();
    return () => controller.abort();
  }, [request, current]);

  const run = async (plan: ImportPlan) => {
    if (!data || !current() || !plan.size || phase !== 'ready') return;
    setPhase('importing');
    setError(undefined);
    setOutcome(undefined);
    const summary: z.infer<typeof result> = { imported: [], skipped: [], failed: [], invalidLines: {} };
    const refresh = new Set<string>();
    const unconfirmed: string[] = [];
    const approved: ImportPlan = new Map();
    const additions: string[] = [];
    const fail = (ids: string[], key: I18nKey) => {
      summary.failed.push(...ids);
      setError(previous => previous ?? key);
    };
    try {
      for (const [path, group] of plan) {
        const trusted = await requestOpenCodeTrust(path, { deliberate: true, isCurrent: current });
        if (!current()) return;
        if (!trusted) {
          fail(group.ids, 'sessionImport.trustRequired');
          continue;
        }
        approved.set(path, group);
        if (!group.projectId) additions.push(path);
      }
      if (additions.length) {
        const verified = await opencodeClient.getDirectoryRealPaths(additions);
        if (!current()) return;
        const paths = additions.filter(path => verified.get(path) === path);
        if (paths.length) await useProjectsStore.getState().addProjects(paths, 'import').catch(() => {
          if (current()) setError('directoryExplorerDialog.toast.failedToAddProject');
        });
      }
      if (!current()) return;
      const registered = new Map(useProjectsStore.getState().projects.map(project => [project.path, project.id]));
      for (const [path, { projectId, ids }] of approved) {
        const id = registered.get(path);
        if (!id || (projectId && projectId !== id)) {
          fail(ids, 'sessionImport.projectUnavailable');
          continue;
        }
        for (let offset = 0; offset < ids.length; offset += 1000) {
          const sessionIds = ids.slice(offset, offset + 1000);
          try {
            const response = await runtimeFetch('/api/session-import/import', {
              method: 'POST', headers: { 'Content-Type': 'application/json' }, isCurrentVisit: current,
              body: JSON.stringify({ source: data.active, projectId: id, sessionIds }),
            });
            if (!response.ok) {
              const key = await requestError(response, 'sessionImport.failed');
              if (!current()) return;
              fail(ids.slice(offset), key);
              break;
            }
            const batch = result.parse(await response.json());
            if (!current()) return;
            summary.imported.push(...batch.imported);
            summary.skipped.push(...batch.skipped);
            summary.failed.push(...batch.failed);
            Object.assign(summary.invalidLines, batch.invalidLines);
            if (batch.imported.length || batch.skipped.length) refresh.add(path);
          } catch {
            if (!current()) return;
            refresh.add(path);
            unconfirmed.push(...sessionIds);
          }
        }
      }
      if (refresh.size) {
        const snapshot = await refreshGlobalSessionsForDirectories(refresh, getAllSyncSessions()).catch(() => null);
        if (!current()) return;
        const known = useGlobalSessionsStore.getState().entityById;
        for (const id of unconfirmed) {
          if (known.has(id)) summary.imported.push(id);
          else fail([id], 'sessionImport.failed');
        }
        if (!snapshot || summary.imported.some(id => !known.has(id))) {
          setError(previous => previous ?? 'sessions.sidebar.group.empty.loadFailed');
        }
      }
      setDone(previous => new Set([...previous, ...summary.imported, ...summary.skipped]));
      setOutcome(summary);
    } catch {
      if (current()) setError('sessionImport.failed');
    } finally {
      if (current()) setPhase('ready');
    }
  };

  return { data, active, reload, phase, error, outcome, done, run };
}
