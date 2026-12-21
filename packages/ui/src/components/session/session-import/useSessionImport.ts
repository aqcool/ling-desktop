import React from 'react';
import { z } from 'zod';
import type { ProjectEntry } from '@/lib/api/types';
import type { I18nKey } from '@/lib/i18n';
import { runtimeFetch } from '@/lib/runtime-fetch';
import { captureRuntimeInstance } from '@/lib/runtime-switch';
import { refreshGlobalSessionsForDirectories, useGlobalSessionsStore } from '@/stores/useGlobalSessionsStore';
import { getAllSyncSessions } from '@/sync/sync-refs';

const source = z.enum(['codex', 'antigravity', 'claude', 'zcode']);
type Source = z.infer<typeof source>;
export const sources = source.options;
const listing = z.object({
  active: source,
  sources: z.array(source),
  sessions: z.array(z.object({
    id: z.string(), title: z.string(), directory: z.string(), updated: z.number(), archived: z.boolean(),
  })),
  unreadable: z.number(),
});
const result = z.object({
  imported: z.array(z.string()), skipped: z.array(z.string()), failed: z.array(z.string()),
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

  const run = async (target: ProjectEntry, ids: string[]) => {
    if (!data || !current() || !ids.length || phase !== 'ready') return;
    setPhase('importing');
    setError(undefined);
    setOutcome(undefined);
    const summary: z.infer<typeof result> = { imported: [], skipped: [], failed: [] };
    let unconfirmed = false;
    try {
      for (let offset = 0; offset < ids.length; offset += 1000) {
        const response = await runtimeFetch('/api/session-import/import', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, isCurrentVisit: current,
          body: JSON.stringify({ source: data.active, projectId: target.id, sessionIds: ids.slice(offset, offset + 1000) }),
        });
        if (!response.ok) {
          const key = await requestError(response, 'sessionImport.failed');
          if (current()) setError(key);
          break;
        }
        const batch = result.parse(await response.json());
        if (!current()) return;
        summary.imported.push(...batch.imported);
        summary.skipped.push(...batch.skipped);
        summary.failed.push(...batch.failed);
        setDone(previous => new Set([...previous, ...batch.imported, ...batch.skipped]));
      }
    } catch {
      // The server may have written a batch before its response was lost.
      unconfirmed = true;
    }
    if (!current()) return;
    if (summary.imported.length || summary.skipped.length || summary.failed.length) setOutcome(summary);
    if (summary.imported.length || summary.skipped.length || unconfirmed) {
      const snapshot = await refreshGlobalSessionsForDirectories([target.path], getAllSyncSessions()).catch(() => null);
      if (!current()) return;
      // The store may return its previous snapshot when the directory fetch fails.
      const known = useGlobalSessionsStore.getState().entityById;
      if (unconfirmed && ids.some(id => !known.has(id))) {
        setError('sessionImport.failed');
      } else if (!snapshot || summary.imported.some(id => !known.has(id))) {
        setError(previous => previous ?? 'sessions.sidebar.group.empty.loadFailed');
      }
    }
    setPhase('ready');
  };

  return { data, active, reload, phase, error, outcome, done, run };
}
