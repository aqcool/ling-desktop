import React, { useMemo } from 'react';
import { useReducedMotion } from 'motion/react';
import { useOptionalThemeSystem } from '@/contexts/useThemeSystem';
import { useI18n } from '@/lib/i18n';
import { useWaitingPhase } from '@/hooks/useDurationTicker';
import { OPEN_CHAMBER_LOGO_ART as ART } from './lingLogoArt';

interface LingLogoProps {
  className?: string;
  width?: number;
  height?: number;
  isAnimated?: boolean;
  variant?: 'default' | 'splash';
}

export const LingLogo: React.FC<LingLogoProps> = ({
  className = '',
  width = 70,
  height = 70,
  isAnimated = false,
  variant = 'default',
}) => {
  const { t } = useI18n();
  const themeContext = useOptionalThemeSystem();
  const reducedMotion = useReducedMotion();
  const animated = isAnimated && !reducedMotion;
  const litTier = useWaitingPhase(animated, ART.tiers.length);

  const color = useMemo(() => {
    if (variant === 'splash') {
      return 'var(--splash-stroke, var(--surface-foreground))';
    }
    if (themeContext) {
      return themeContext.currentTheme.colors.surface.foreground;
    }
    if (typeof window !== 'undefined') {
      const fromVars = getComputedStyle(document.documentElement).getPropertyValue('--splash-stroke').trim();
      if (fromVars) {
        return fromVars;
      }
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'white' : 'black';
    }
    return 'white';
  }, [themeContext, variant]);

  const tierOpacity = (index: number) => {
    if (!animated) return ART.tierOpacity[index];
    return index === litTier ? ART.tierLit[index] : ART.tierRest[index];
  };

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label={t('lingLogo.aria.logo')}
    >
      {ART.tiers.map((path, index) => (
        <path key={index} d={path} fill={color} fillOpacity={tierOpacity(index)} />
      ))}
    </svg>
  );
};
