import {
  createContext,
  useContext,
  useLayoutEffect,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import type { SessionLease } from "@/sessions/sessionDataLayer.js";
import { PRIMARY_PANE_ID } from "@/workbench/paneLayoutTree.js";

interface Source {
  workspaceKey: string;
  remoteSessionId?: string | null;
  lease: SessionLease;
  open: boolean;
}

const SourceContext = createContext<Source | null>(null);
const BindContext = createContext<Dispatch<SetStateAction<Source | null>> | null>(null);

export function TaskMonitorProvider({ children }: { children: ReactNode }) {
  const [source, setSource] = useState<Source | null>(null);
  return (
    <BindContext.Provider value={setSource}>
      <SourceContext.Provider value={source}>{children}</SourceContext.Provider>
    </BindContext.Provider>
  );
}

export function useBindTaskMonitor(
  {
    paneId,
    workspacePath,
    workspaceIdentity,
    remoteSessionId,
    sessionId,
  }: {
    paneId: string;
    workspacePath: string;
    workspaceIdentity?: string;
    remoteSessionId?: string | null;
    sessionId: string | null;
  },
  lease: SessionLease | null,
) {
  const bind = useContext(BindContext);
  const active = useContext(SourceContext);
  const workspaceKey = workspaceIdentity?.trim() || workspacePath;
  useLayoutEffect(() => {
    // 标题栏只借用主面板的订阅。分屏、辅助会话和旧面板的卸载不能替换当前会话。
    if (!bind || paneId !== PRIMARY_PANE_ID || !lease || lease.sessionId !== sessionId) return;
    const source = { workspaceKey, remoteSessionId, lease, open: false };
    bind(source);
    return () => bind((current) => (current?.lease === lease ? null : current));
  }, [bind, paneId, workspaceKey, remoteSessionId, sessionId, lease]);
  if (
    !active?.open ||
    active.lease !== lease ||
    paneId !== PRIMARY_PANE_ID ||
    active.workspaceKey !== workspaceKey ||
    active.remoteSessionId !== remoteSessionId ||
    lease.sessionId !== sessionId
  )
    return null;
  return () => bind?.((current) => (current === active ? { ...current, open: false } : current));
}

export function useTaskMonitorToggle(
  workspaceKey: string,
  remoteSessionId: string | undefined,
  sessionId: string,
) {
  const source = useContext(SourceContext);
  const bind = useContext(BindContext);
  return source?.workspaceKey === workspaceKey &&
    (source.remoteSessionId ?? undefined) === remoteSessionId &&
    source.lease.sessionId === sessionId
    ? {
        lease: source.lease,
        open: source.open,
        toggle: () =>
          bind?.((current) => (current === source ? { ...current, open: !current.open } : current)),
      }
    : null;
}
