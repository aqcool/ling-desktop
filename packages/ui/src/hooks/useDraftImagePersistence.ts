import React from 'react';
import type { AttachedFile } from '@/stores/types/sessionTypes';
import { recordAttachmentChanges } from '@/sync/attachmentDraftJournal';

export function useDraftImagePersistence(key: string | null, images: readonly AttachedFile[], shell: boolean) {
    const [removed] = React.useState(() => new WeakSet<AttachedFile>());
    const last = React.useRef({ key, images });
    React.useEffect(() => {
        if (shell) return;
        if (key && last.current.key === key && last.current.images !== images) {
            const visible = new Set(images.map((file) => file.id));
            const dropped = last.current.images.filter((file) => !visible.has(file.id));
            const restored = images.filter((file) => removed.delete(file));
            for (const file of dropped) removed.add(file);
            if (dropped.length || restored.length) recordAttachmentChanges(key, dropped, restored);
        }
        last.current = { key, images };
    }, [key, images, shell, removed]);
}
