import React from 'react';
import type { ChatDraftIdentity } from '@/lib/chatDraftPersistence';
import { pendingAttachmentRestore } from '@/sync/input-store';

export function useComposerAttachmentWork(identity: ChatDraftIdentity | null) {
    const pendingPastedAttachmentFilenamesRef = React.useRef<Set<string>>(new Set());

    const pendingAttachWorkRef = React.useRef<Set<Promise<void>>>(new Set());

    const waitForPendingAttachments = React.useCallback(async (): Promise<boolean> => {
        const pending = [...pendingAttachWorkRef.current];
        const restore = pendingAttachmentRestore(identity);
        if (restore) pending.push(restore);
        if (!pending.length) return false;
        await Promise.allSettled(pending);
        await new Promise<void>((resolve) => { setTimeout(resolve, 0); });
        return true;
    }, [identity]);

    return {
        pendingPastedAttachmentFilenamesRef, pendingAttachWorkRef, waitForPendingAttachments,
    };
}
