import { MAX_INLINE_ATTACHMENT_BYTES } from '@/sync/input-store';
import type { GalleryItem } from './imagePreviewSource';
import { annotationRegion, type Mark } from './imageAnnotation';
import type { Size } from './imageViewerMath';

export function canExportPicture(item: GalleryItem, bytes: Blob | undefined) {
    if (bytes) return true;
    if (item.protected) return false;
    if (/^(?:data|blob):/i.test(item.url)) return true;
    try {
        return new URL(item.url, window.location.href).origin === window.location.origin;
    } catch {
        return false;
    }
}

const MAX_EXPORT_EDGE = 16_384;
const MAX_EXPORT_PIXELS = 16_000_000;

export function exportSize({ width, height }: Size) {
    const factor = Math.min(1, MAX_EXPORT_EDGE / Math.max(width, height), Math.sqrt(MAX_EXPORT_PIXELS / (width * height)));
    return { width: Math.max(1, Math.floor(width * factor)), height: Math.max(1, Math.floor(height * factor)) };
}

export function annotatedName(name: string, jpeg: boolean) {
    const stem = name.replace(/\.[^.]+$/, '').replace(/(-annotated)+$/i, '') || 'image';
    return `${stem}-annotated.${jpeg ? 'jpg' : 'png'}`;
}

export function mosaicPixels(image: HTMLImageElement, region: Size & { x: number; y: number }, block: number) {
    const sample = document.createElement('canvas');
    sample.width = Math.max(1, Math.min(256, Math.floor(region.width / block)));
    sample.height = Math.max(1, Math.min(256, Math.floor(region.height / block)));
    const context = sample.getContext('2d');
    if (!context) throw new Error('Canvas unavailable');
    context.drawImage(image, region.x, region.y, region.width, region.height, 0, 0, sample.width, sample.height);
    return sample.toDataURL('image/png');
}

export function annotationSource(layer: SVGGElement, size: Size, output: Size, x = 0, y = 0) {
    const content = new XMLSerializer().serializeToString(layer);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${output.width}" height="${output.height}" viewBox="${x} ${y} ${size.width} ${size.height}" preserveAspectRatio="none">${content}</svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

export async function exportAnnotation(image: HTMLImageElement, layer: SVGGElement, name: string, signal: AbortSignal, crop?: Mark) {
    signal.throwIfAborted();
    const size = { width: image.naturalWidth, height: image.naturalHeight };
    if (!size.width || !size.height) throw new Error('Image unavailable');
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas unavailable');
    const region = crop ? annotationRegion(crop.points, size) : { x: 0, y: 0, ...size };
    if (!region) throw new Error('Empty crop');
    let { width, height } = exportSize(region);
    const ink = new Image();
    ink.src = annotationSource(layer, region, { width, height }, region.x, region.y);
    await ink.decode();
    const encode = (type: string) => new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Encoding failed')), type, 0.92);
    });
    let jpeg = false;
    try {
        while (width && height) {
            signal.throwIfAborted();
            canvas.width = width;
            canvas.height = height;
            if (jpeg) {
                context.fillStyle = 'white';
                context.fillRect(0, 0, width, height);
            }
            context.drawImage(image, region.x, region.y, region.width, region.height, 0, 0, width, height);
            context.drawImage(ink, 0, 0, width, height);
            const blob = await encode(jpeg ? 'image/jpeg' : 'image/png');
            signal.throwIfAborted();
            if (blob.size <= MAX_INLINE_ATTACHMENT_BYTES) {
                return new File([blob], annotatedName(name, jpeg), { type: blob.type });
            }
            if (jpeg) {
                width = Math.floor(width * 0.8);
                height = Math.floor(height * 0.8);
            }
            jpeg = true;
        }
        throw new Error('Image exceeds attachment limit');
    } finally {
        canvas.width = canvas.height = 0;
    }
}
