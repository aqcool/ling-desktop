'use dom';

import type { DOMProps } from 'expo/dom';
import { useMemo } from 'react';
import { lake } from '@/lib/lake';
import { routes, type Route } from '@/lib/demo';

// A bundled example extension. Its only native action selects one of two routes.
export default function RouteScene({
  route,
  onSelect,
}: {
  route: Route;
  onSelect: (route: Route) => Promise<void>;
  dom?: DOMProps;
}) {
  const image = useMemo(() => lake(route === 'sunset'), [route]);
  return (
    <div
      style={{
        width: '100%',
        height: 145,
        position: 'relative',
        overflow: 'hidden',
        fontFamily: 'system-ui',
        color: 'white',
        direction: 'ltr',
      }}
    >
      <img
        src={image}
        alt=""
        style={{ position: 'absolute', width: '100%', height: '100%', objectFit: 'cover', filter: 'saturate(.7)' }}
      />
      <div
        style={{
          position: 'absolute',
          top: 9,
          right: 9,
          display: 'flex',
          padding: 2,
          borderRadius: 28,
          backgroundColor: '#14141466',
          backdropFilter: 'blur(14px)',
        }}
      >
        {(['morning', 'sunset'] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            aria-label={routes[mode].title}
            aria-pressed={mode === route}
            onClick={() => void onSelect(mode)}
            style={{
              width: 44,
              height: 40,
              border: 0,
              borderRadius: 24,
              background: mode === route ? '#fff' : 'transparent',
              color: mode === route ? '#141414' : '#fff',
              cursor: 'pointer',
            }}
          >
            <svg
              width="19"
              height="19"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M2 18h20M5 21h14M6 17a6 6 0 0 1 12 0M2 12l1 1m18 0 1-1M5 7l1 1m12 0 1-1" />
              <path d={mode === 'sunset' ? 'M12 2v6m-3-3 3 3 3-3' : 'M12 8V2M9 5l3-3 3 3'} />
            </svg>
          </button>
        ))}
      </div>
      <div
        style={{
          position: 'absolute',
          inset: 'auto 0 0',
          padding: '20px 16px 12px',
          background: 'linear-gradient(transparent,#10101699)',
        }}
      >
        <strong style={{ fontSize: 18 }}>{routes[route].title}</strong>
        <div style={{ fontSize: 12, marginTop: 3 }}>步行约 2 公里　·　预留 2 小时</div>
      </div>
    </div>
  );
}
