'use dom';
import { useEffect, useEffectEvent, useRef } from 'react';
import type { SelectableUnit } from '../../../ui/src/components/chat/messageSelection/selectableUnits';
import type { DOMProps } from 'expo/dom';

type Turn = { prompt: boolean; author: string; text: string; images: string[] };
export default function ChatImage({
  turns,
  markdown,
  copy,
}: {
  dom?: DOMProps;
  turns: Turn[];
  markdown?: SelectableUnit[];
  copy: (value: string) => Promise<void>;
}) {
  const selection = useRef({ turns, markdown });
  const deliver = useEffectEvent(copy);
  useEffect(() => {
    const { turns, markdown } = selection.current;
    let cancelled = false;
    async function render() {
      if (markdown) {
        let result = '';
        try {
          const { formatSelectionMarkdown } = await import(
            '../../../ui/src/components/chat/messageSelection/selectionMarkdown'
          );
          result = formatSelectionMarkdown(markdown);
        } catch {
          result = '';
        }
        if (!cancelled) await deliver(result);
        return;
      }
      let image = '';
      try {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error();
        const images = new Map<string, HTMLImageElement>();
        let pixels = 0;
        for (const uri of new Set(turns.flatMap((turn) => turn.images))) {
          if (cancelled) return;
          const photo = new Image();
          photo.src = uri;
          await photo.decode();
          pixels += photo.width * photo.height;
          if (pixels > 24_000_000) throw new Error('Image too large');
          images.set(uri, photo);
        }
        const heights: number[] = [];
        const layout = (paint: boolean) => {
          let y = 24;
          for (const [i, { author, text, prompt, images: photos }] of turns.entries()) {
            const top = y;
            const left = prompt ? 78 : 24;
            const max = prompt ? 372 : 440;
            if (paint && prompt) {
              ctx.fillStyle = '#f1f1f3';
              ctx.beginPath();
              if (typeof ctx.roundRect === 'function') ctx.roundRect(left - 14, y, max + 28, heights[i], 18);
              else ctx.rect(left - 14, y, max + 28, heights[i]);
              ctx.fill();
            }
            y += prompt ? 30 : 18;
            ctx.font = '16px system-ui';
            ctx.fillStyle = '#1d1d1f';
            let row = '';
            const newline = () => {
              if (paint) ctx.fillText(row, left, y);
              row = '';
              y += 25;
              if (y > 8100) throw new Error('Image too long');
            };
            for (const char of text) {
              if (char === '\n') {
                newline();
                continue;
              }
              if (row && ctx.measureText(row + char).width > max) newline();
              row += char;
            }
            newline();
            for (const uri of photos) {
              const photo = images.get(uri);
              if (!photo) continue;
              const width = Math.min(max, photo.width),
                height = (width * photo.height) / photo.width;
              if (paint) ctx.drawImage(photo, left, y, width, height);
              y += height + 10;
            }
            if (!prompt) {
              ctx.font = 'bold 13px system-ui';
              ctx.fillStyle = '#5b5b62';
              if (paint) ctx.fillText(author, left, y, max);
              y += 12;
            }
            heights[i] = y - top;
            y += 18;
            if (y > 8100) throw new Error('Image too long');
          }
          return y;
        };
        canvas.width = 976;
        canvas.height = 2 * layout(false);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.scale(2, 2);
        layout(true);
        image = canvas.toDataURL('image/png').split(',')[1] ?? '';
      } catch {
        image = '';
      }
      if (!cancelled) void deliver(image);
    }
    void render();
    return () => {
      cancelled = true;
    };
  }, []);
  return null;
}
