import { AttachmentThumbnail } from '../../AttachmentThumbnail';
import { Icon } from '@/components/icon/Icon';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import { removeImageCitations } from '../attachments/imagePreviews';
import type { ComposerEditorViewStore } from '../editor/viewStore';

interface ComposerImagePreviewsProps {
    images: readonly { filename: string; dataUrl: string }[];
    onOpen: (filename: string) => void;
    editor: ComposerEditorViewStore;
}

export function ComposerImagePreviews({ images, onOpen, editor }: ComposerImagePreviewsProps) {
    const { t } = useI18n();
    const remove = (filename: string) => {
        const view = editor.view;
        if (view && removeImageCitations(filename)(view)) view.focus();
    };

    return (
        <div className="relative z-10 flex shrink-0 gap-2.5 overflow-x-auto px-3 pt-3 pb-1">
            {images.map(({ filename, dataUrl }, index) => (
                <div key={filename} className="group/image relative size-30 shrink-0 max-sm:size-20">
                    <button
                        type="button"
                        className="oc-raised relative block size-full cursor-zoom-in overflow-hidden rounded-xl bg-muted ring-1 ring-border/60 hover:brightness-90 focus-visible:ring-2 focus-visible:ring-ring"
                        title={filename}
                        aria-label={`[${index + 1}] ${filename}`}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => onOpen(filename)}
                    >
                        <AttachmentThumbnail url={dataUrl} side={120} />
                        <span className="absolute bottom-1.5 inset-s-1.5 rounded-md bg-background/90 px-1.5 py-0.5 typography-micro font-medium tabular-nums text-foreground">
                            <bdi dir="ltr">[{index + 1}]</bdi>
                        </span>
                    </button>
                    <Button
                        variant="secondary"
                        size="icon"
                        className="absolute top-1.5 inset-e-1.5 size-6 rounded-full shadow-sm opacity-0 group-hover/image:opacity-100 group-focus-within/image:opacity-100 pointer-coarse:size-8 pointer-coarse:opacity-100"
                        aria-label={`${t('chat.chatInput.contextPreview.remove')} ${filename}`}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => remove(filename)}
                    >
                        <Icon name="close" className="size-4" />
                    </Button>
                </div>
            ))}
        </div>
    );
}
