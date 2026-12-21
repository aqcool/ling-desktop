import React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useActivityVisuals } from '@/stores/useActivityVisuals';
import { colors, useAnimation } from './animation';

// Sample by distance, so the beam moves at the same speed on long edges and short ones.
function roundedTrack(width: number, height: number, radius: number) {
  const r = Math.min(radius, width / 2, height / 2);
  const x = width - 2 * r;
  const y = height - 2 * r;
  const corner = Math.PI * r / 2;
  const half = x + y + 2 * corner;
  const point = (distance: number) => {
    let d = distance % (2 * half);
    const flip = d >= half;
    if (flip) d -= half;
    let px = r + d;
    let py = 0;
    if (d >= x + corner && d < x + corner + y) {
      px = width;
      py = r + d - x - corner;
    } else if (d >= x && r > 0) {
      const bottom = d >= x + corner + y;
      const angle = bottom ? (d - x - corner - y) / r : (d - x) / r - Math.PI / 2;
      px = width - r + r * Math.cos(angle);
      py = (bottom ? height - r : r) + r * Math.sin(angle);
    }
    return flip ? [width - px, height - py] : [px, py];
  };
  return { length: 2 * half, point };
}

function Border({ waiting }: { waiting: boolean }) {
  const ref = React.useRef<HTMLCanvasElement>(null);
  const { speed, glow, thickness, palette } = useActivityVisuals();
  const track = React.useRef<ReturnType<typeof roundedTrack> | null>(null);
  const [sizeRevision, resized] = React.useReducer((n: number) => n + 1, 0);
  React.useLayoutEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width <= 12 || height <= 12) return;
      const scale = Math.min(window.devicePixelRatio, 2);
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      canvas.getContext('2d')?.setTransform(scale, 0, 0, scale, 6 * scale, 6 * scale);
      track.current = roundedTrack(width - 12, height - 12, parseFloat(getComputedStyle(canvas).borderTopLeftRadius) || 0);
      resized();
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);
  useAnimation(ref, React.useCallback((canvas, now, still) => {
    const ctx = canvas.getContext('2d');
    if (!ctx || !sizeRevision || !track.current) return;
    const { length, point } = track.current;
    const shades = waiting ? ['#ed8b14', '#ffbb38', '#eb891c'] : colors[palette];
    const size = Math.min(340, length * 0.2);
    const phase = still || waiting ? 0.18 : (now * speed / 5200) % 1;
    const start = phase * length;
    const alpha = waiting && !still ? 0.7 + 0.28 * Math.sin(now / 500) : 1;
    ctx.clearRect(-6, -6, canvas.width, canvas.height);
    ctx.lineWidth = 1.5 * thickness;
    ctx.lineCap = 'round';
    const accent = palette === 'accent' ? getComputedStyle(canvas).color : '';
    ctx.shadowBlur = glow * 10;
    ctx.lineJoin = 'round';
    // One stroke per colour interval keeps blur passes independent of the border length.
    const sections = Math.max(6, (shades.length - 1) * 2);
    const arc = size / sections;
    const shade = (i: number) => {
      if (!i || i === sections) return 'transparent';
      if (accent && !waiting) return accent;
      return shades[Math.round((i - 1) * (shades.length - 1) / (sections - 2))];
    };
    for (let i = 0; i < sections; i++) {
      const d = start + arc * i;
      const [x, y] = point(d);
      const [nx, ny] = point(d + arc);
      const gradient = ctx.createLinearGradient(x, y, nx, ny);
      gradient.addColorStop(0, shade(i));
      gradient.addColorStop(1, shade(i + 1));
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let offset = 3; offset < arc; offset += 3) {
        const [px, py] = point(d + offset);
        ctx.lineTo(px, py);
      }
      ctx.lineTo(nx, ny);
      ctx.globalAlpha = alpha * Math.sin(Math.PI * (i + 0.5) / sections);
      ctx.shadowColor = shade(i || 1);
      ctx.strokeStyle = gradient;
      ctx.stroke();
    }
  }, [palette, speed, thickness, waiting, glow, sizeRevision]));

  return <canvas aria-hidden ref={ref} className="pointer-events-none absolute -inset-[6px] z-10 rounded-[inherit] text-primary"
    style={{ width: 'calc(100% + 12px)', height: 'calc(100% + 12px)' }} />;
}

export function ComposerBeam({ active, waiting }: { active: boolean; waiting: boolean }) {
  const enabled = useActivityVisuals((s) => s.composer);
  const show = enabled && (active || waiting);
  const reduced = useReducedMotion();
  return (
    <AnimatePresence>
      {show && (
        <motion.div key="beam" aria-hidden className="pointer-events-none absolute inset-0 z-10 rounded-[inherit]"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0 : 0.28 }}>
          <Border waiting={waiting} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
