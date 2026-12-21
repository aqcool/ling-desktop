import React from 'react';
import { LingLogo } from './LingLogo';

interface LevitatingLogoProps {
  size: number;
  onDone: () => void;
}

export const LevitatingLogo: React.FC<LevitatingLogoProps> = ({ size, onDone }) => {
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const animation = ref.current?.animate(
      [{ transform: 'translateY(0)' }, { transform: 'translateY(-20%)' }, { transform: 'translateY(0)' }],
      { duration: 3000, iterations: 3, easing: 'ease-in-out' },
    );
    if (!animation) return onDone();
    animation.onfinish = onDone;
    return () => animation.cancel();
  }, [onDone]);

  return (
    <div ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0">
      <LingLogo width={size} height={size} isAnimated />
    </div>
  );
};
