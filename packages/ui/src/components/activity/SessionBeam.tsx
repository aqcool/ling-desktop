import React from 'react';
import { useI18n } from '@/lib/i18n';
import { useActivityVisuals } from '@/stores/useActivityVisuals';
import { colors, useAnimation } from './animation';

export function ActiveSessionBeam({ waiting }: { waiting: boolean }) {
  const enabled = useActivityVisuals((s) => s.sidebar);
  return enabled ? <SessionBeam waiting={waiting} /> : null;
}

export function SessionBeam({ waiting }: { waiting: boolean }) {
  const { rowStyle, rowSpeed, rowGlow, rowPalette, palette } = useActivityVisuals();
  const { direction } = useI18n();
  const ref = React.useRef<HTMLSpanElement>(null);
  const light = React.useRef<HTMLSpanElement>(null);
  const sweep = !waiting && rowStyle === 'sweep';
  const outer = waiting || rowStyle === 'outer';
  const shades = waiting ? ['#e68c17', '#ffbf40', '#ed9222'] : colors[rowPalette === 'sync' ? palette : rowPalette];
  const gradient = 'linear-gradient(90deg, transparent, ' + shades.join(', ') + ', transparent)';
  useAnimation(ref, React.useCallback((_, now, still) => {
    const node = light.current;
    if (!node) return;
    const phase = still ? 0.5 : (now * rowSpeed / 2600) % 1;
    if (sweep) node.style.transform = 'translateX(' + (phase * 300 - 100) * (direction === 'rtl' ? -1 : 1) + '%)';
    else node.style.opacity = String((0.22 + rowGlow * 0.66) * (0.62 - 0.38 * Math.cos(phase * Math.PI * 2)));
  }, [rowSpeed, rowGlow, sweep, direction]));

  return (
    <span ref={ref} aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] text-primary"
      style={{ overflow: outer ? 'visible' : 'hidden' }}>
      <span ref={light} className="absolute bottom-0 inset-s-0" style={{
        width: sweep ? '50%' : '100%', height: sweep ? 2 : outer ? 3 : '58%',
        background: gradient, borderRadius: 'inherit',
        maskImage: sweep || outer ? undefined : 'linear-gradient(transparent, rgb(0 0 0 / 0.22) 80%, black)',
        transform: sweep ? 'translateX(50%)' : undefined,
      }}>
        <span className="absolute inset-x-0 bottom-0 h-[3px]" style={{
          background: gradient, opacity: rowGlow, filter: 'blur(3px)',
          transform: outer ? 'translateY(1px) scaleY(2)' : 'translateY(-2px) scaleY(2)',
        }} />
      </span>
    </span>
  );
}
