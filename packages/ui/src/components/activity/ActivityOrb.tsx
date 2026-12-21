import React from 'react';
import { useActivityVisuals } from '@/stores/useActivityVisuals';
import { colors, useAnimation } from './animation';

export type OrbPhase = 'thinking' | 'search' | 'working' | 'composing' | 'delegate';

const tau = 2 * Math.PI;
const points = Array.from({ length: 96 }, (_, i) => {
  const y = 1 - (i + 0.5) / 48;
  return { angle: i * 2.399963, y, radius: Math.sqrt(1 - y * y) };
});

function position(phase: OrbPhase, i: number, t: number) {
  let { angle, y, radius } = points[i];
  switch (phase) {
    case 'thinking':
      angle = (i % 12) * tau / 12;
      y = Math.cos((Math.floor(i / 12) + 0.5) * Math.PI / 8);
      radius = Math.sqrt(1 - y * y);
      break;
    case 'search':
      radius *= 0.82 + 0.18 * Math.cos(6 * y - t * 4);
      angle += y * Math.sin(t);
      break;
    case 'working':
      angle += y * 2.8 + t;
      radius *= 0.84 + 0.16 * Math.sin(3 * angle + t * 2);
      break;
    case 'composing':
      angle = (i % 16) * tau / 16;
      y = (Math.floor(i / 16) - 2.5) / 3;
      radius = Math.sqrt(1 - y * y) * (0.86 + 0.14 * Math.cos(y * 4 - t * 4));
      break;
    case 'delegate':
      angle += 0.2 * Math.sin(i + t);
      radius *= 0.93;
      break;
  }
  const x = Math.sin(angle + t) * radius;
  const z = Math.cos(angle + t) * radius;
  const tilt = phase === 'composing' ? 0.28 : 0.45 * Math.sin(t * 0.7);
  return { x, y: y * Math.cos(tilt) - z * Math.sin(tilt), z: y * Math.sin(tilt) + z * Math.cos(tilt) };
}

export function ActivityOrb({ phase }: { phase: OrbPhase | 'waiting' }) {
  const palette = useActivityVisuals((s) => s.orbPalette);
  const speed = useActivityVisuals((s) => s.orbSpeed);
  const ref = React.useRef<HTMLCanvasElement>(null);
  const particles = React.useRef<ReturnType<typeof position>[]>([]);
  useAnimation(ref, React.useCallback((canvas, now, still) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const waiting = phase === 'waiting';
    const t = still ? 0.8 : now / (waiting ? 3500 : 1200) * speed;
    const shades = waiting || palette === 'theme' || palette === 'accent' ? [getComputedStyle(canvas).color] : colors[palette];
    ctx.clearRect(0, 0, 96, 96);
    const nodes = particles.current;
    for (let i = 0; i < points.length; i++) {
      const target = position(waiting ? 'thinking' : phase, i, t);
      const p = nodes[i] ?? target;
      const ratio = still ? 1 : 0.24;
      p.x += (target.x - p.x) * ratio;
      p.y += (target.y - p.y) * ratio;
      p.z += (target.z - p.z) * ratio;
      nodes[i] = p;
      if (phase === 'delegate' && i >= 30) continue;
      const x = 48 + p.x * 42;
      const y = 48 + p.y * 42;
      const depth = (1 + p.z) / 2;
      ctx.fillStyle = shades[i % shades.length];
      if (phase === 'delegate') {
        ctx.globalAlpha = 0.24;
        ctx.strokeStyle = ctx.fillStyle;
        ctx.beginPath();
        for (let j = 0; j < i; j++) {
          const q = nodes[j];
          if ((p.x-q.x)**2 + (p.y-q.y)**2 + (p.z-q.z)**2 < 0.61) {
            ctx.moveTo(x, y);
            ctx.lineTo(48 + q.x * 42, 48 + q.y * 42);
          }
        }
        ctx.stroke();
      }
      ctx.globalAlpha = (0.15 + 0.8 * depth * depth) * (waiting ? 0.7 + 0.3 * Math.sin(t * 6) : 1);
      ctx.beginPath();
      ctx.arc(x, y, 1 + depth * (phase === 'delegate' ? 1.9 : 1.25), 0, tau);
      ctx.fill();
    }
  }, [palette, speed, phase]));
  return <canvas aria-hidden ref={ref} width={96} height={96}
    className={'size-10 shrink-0 rounded-full bg-foreground/[0.025] ring-1 ring-border/40 ' + (phase === 'waiting' ? 'text-status-warning' : palette === 'accent' ? 'text-primary' : 'text-foreground')} />;
}
