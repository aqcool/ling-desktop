import React from 'react';
import { Icon } from '@/components/icon/Icon';
import { useBlobImageUrl } from '@/hooks/useBlobImageUrl';
import { useThumbnailBitmap } from '@/hooks/useThumbnailBitmap';
import { useI18n } from '@/lib/i18n';

const listeners = new WeakMap<Element, (visible: boolean) => void>();
let observer: IntersectionObserver | undefined;

export const AttachmentThumbnail = React.memo(function AttachmentThumbnail(
    { url, blob, side }: { url: string; blob?: Blob; side: number },
) {
    const { t } = useI18n();
    const [visible, setVisible] = React.useState(false);
    const watch = React.useCallback((node: HTMLSpanElement | null) => {
        if (!node) return undefined;
        observer ??= new IntersectionObserver((entries) => {
            for (const entry of entries) listeners.get(entry.target)?.(entry.isIntersecting);
        }, { rootMargin: '120px' });
        listeners.set(node, setVisible);
        observer.observe(node);
        return () => {
            observer?.unobserve(node);
            listeners.delete(node);
        };
    }, []);
    const blobUrl = useBlobImageUrl(visible ? blob : undefined);
    const source = React.useMemo(() => ({ url: blobUrl ?? url, square: true }), [blobUrl, url]);
    const { canvasRef, status } = useThumbnailBitmap(source, visible && (!blob || Boolean(blobUrl)), side);
    return (
        <span ref={watch} className="absolute inset-0 grid place-items-center">
            <canvas ref={canvasRef} width={0} height={0} aria-hidden="true" className="size-full!" hidden={status !== 'ready'} />
            {status === 'failed' && (
                <span role="img" aria-label={t('common.image.loadFailed')} className="text-muted-foreground">
                    <Icon name="image" className="size-5" />
                </span>
            )}
        </span>
    );
});
