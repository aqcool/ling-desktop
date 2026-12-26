import React from 'react';
import { RuntimeAPIContext } from '@/contexts/runtimeAPIContext';
import { getRuntimeKey } from '@/lib/runtime-switch';
import { TurnActions, type TurnAction } from './message/turnActions';

const ChatTurnReview = React.lazy(() => import('@/components/views/git/TurnCommitDialog'));

export function TurnActionProvider({ children, sessionId, directory, enabled }: React.PropsWithChildren<{
    sessionId: string | null;
    directory?: string | null;
    enabled: boolean;
}>) {
    const runtime = React.useContext(RuntimeAPIContext);
    const [request, setRequest] = React.useState<TurnAction & { scope: string }>();
    const scope = JSON.stringify([getRuntimeKey(), directory, sessionId]);
    const open = React.useCallback((action: TurnAction) => setRequest({ ...action, scope }), [scope]);
    const available = enabled && runtime?.git?.applyGitTurn && sessionId && directory;
    if (request && (!available || request.scope !== scope)) setRequest(undefined);
    return <TurnActions.Provider value={available ? open : null}>
        {children}
        {available && request?.scope === scope && <React.Suspense fallback={null}>
            <ChatTurnReview sessionId={sessionId} directory={directory} action={request.action} turnId={request.turnId} close={() => setRequest(undefined)} />
        </React.Suspense>}
    </TurnActions.Provider>;
}
