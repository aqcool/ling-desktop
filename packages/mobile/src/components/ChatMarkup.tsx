'use dom';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { DOMProps } from 'expo/dom';

type Point = { x: number; y: number };
type Stroke = { region: boolean; points: Point[] };

export default function ChatMarkup({
  uri,
  labels,
  dark,
  accept,
}: {
  dom?: DOMProps;
  uri: string;
  labels: { draw: string; region: string; undo: string; add: string; error: string };
  dark: boolean;
  accept: (image: string) => Promise<void>;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [region, select] = useState(false);
  const [count, update] = useState(0);
  const [failed, fail] = useState(false);
  const [busy, saving] = useState(false);
  const original = useRef<HTMLImageElement | null>(null);
  const strokes = useRef<Stroke[]>([]);
  function paint() {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !original.current) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(original.current, 0, 0, canvas.width, canvas.height);
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.strokeStyle = '#f04438';
    ctx.lineWidth = Math.max(canvas.width, canvas.height) / 200;
    for (const stroke of strokes.current) {
      const first = stroke.points[0],
        last = stroke.points[stroke.points.length - 1];
      if (stroke.region) ctx.strokeRect(first.x, first.y, last.x - first.x, last.y - first.y);
      else {
        ctx.beginPath();
        ctx.moveTo(first.x, first.y);
        for (const p of stroke.points) ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }
    }
  }
  useEffect(() => {
    const image = new Image();
    image.onload = () => {
      const canvas = ref.current;
      if (!canvas) return;
      const scale = Math.min(1, 2048 / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      original.current = image;
      paint();
    };
    image.onerror = () => fail(true);
    image.src = uri;
    return () => {
      image.onload = null;
      image.onerror = null;
    };
  }, [uri]);
  function point(e: PointerEvent<HTMLCanvasElement>) {
    const canvas = e.currentTarget,
      box = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - box.x) * canvas.width) / box.width,
      y: ((e.clientY - box.y) * canvas.height) / box.height,
    };
  }
  return (
    <div style={{ colorScheme: dark ? 'dark' : 'light', color: dark ? 'white' : 'black' }}>
      <style>
        {
          'body{margin:0}button{min-height:44px;font:15px system-ui;border:none;border-radius:20px;padding:0 12px}button[aria-pressed=true]{box-shadow:inset 0 0 0 2px currentColor}'
        }
      </style>
      <canvas
        ref={ref}
        aria-label={labels.draw}
        style={{ display: 'block', maxHeight: 420, maxWidth: '100%', margin: 'auto', touchAction: 'none' }}
        onPointerDown={(e) => {
          if (!e.isPrimary || !original.current || busy) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          strokes.current.push({ region, points: [point(e)] });
          update(strokes.current.length);
        }}
        onPointerMove={(e) => {
          if (!e.isPrimary || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const line = strokes.current.at(-1);
          if (!line) return;
          if (line.region) line.points[1] = point(e);
          else line.points.push(point(e));
          paint();
        }}
      />
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', paddingTop: 8 }}>
        <button aria-pressed={!region} onClick={() => select(false)}>
          {labels.draw}
        </button>
        <button aria-pressed={region} onClick={() => select(true)}>
          {labels.region}
        </button>
        <button
          disabled={!count || busy}
          onClick={() => {
            strokes.current.pop();
            update(strokes.current.length);
            paint();
          }}
        >
          {labels.undo}
        </button>
        <button
          disabled={!count || busy}
          onClick={async () => {
            saving(true);
            try {
              const value = ref.current?.toDataURL('image/png');
              if (!value?.startsWith('data:image/png;base64,')) throw new Error();
              await accept(value);
            } catch {
              fail(true);
              saving(false);
            }
          }}
        >
          {labels.add}
        </button>
      </div>
      {failed && <p role="alert">{labels.error}</p>}
    </div>
  );
}
