import React from 'react';
import { z } from 'zod';
import { runtimeFetch } from '@/lib/runtime-fetch';
import { useLeadVisible } from './useLeadOverview';

import type { SquadRequest } from '@/lib/opencode/team-schemas';
export { queueSchema, taskSchema, type SquadRequest } from '@/lib/opencode/team-schemas';

export function useSquadDetails<T extends SquadRequest & { key?: string }>(
  { sessionId, squadId, revision }: SquadRequest, directory: string, schema: z.ZodType<T>, key?: string,
  selectedKey?: string, supplied?: T,
) {
  const visible = useLeadVisible();
  const selected = React.useRef(selectedKey);
  React.useLayoutEffect(() => { selected.current = selectedKey; }, [selectedKey]);
  const [data, setData] = React.useState<T>();
  const [failed, setFailed] = React.useState(false);
  const [retry, reload] = React.useReducer((n: number) => n + 1, 0);
  React.useEffect(() => {
    if (!visible || supplied || (data && data.sessionId === sessionId && data.squadId === squadId && data.key === key && data.revision >= revision)) return;
    const controller = new AbortController();
    const { signal } = controller;
    const read = async () => {
      const response = await runtimeFetch('/api/ling/control', {
        method: 'POST', signal, directory, headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'lead.squadDetails', input: { sessionId, squadId, key, selectedKey: selected.current } }),
      });
      if (!response.ok) throw new Error(`Squad: ${response.status}`);
      const result = schema.parse(await response.json());
      if (result.sessionId !== sessionId || result.squadId !== squadId || result.key !== key || result.revision < revision) {
        throw new Error('Unexpected squad response');
      }
      if (!signal.aborted) setData(result);
    };
    setFailed(false);
    void read().catch(() => { if (!signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [sessionId, directory, squadId, revision, schema, key, retry, visible, supplied, data]);
  return { data: supplied ?? data, failed: !supplied && failed, reload };
}
