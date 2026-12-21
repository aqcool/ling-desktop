import React from 'react';
import type { IconName } from '@/components/icon/icons';
import { iconSpriteData } from '@/components/icon/sprite';
import { ClockPausedContext } from '@/hooks/clockPausedContext';
import { cn } from '@/lib/utils';

const activityIcons = {
  running: 'record-circle',
  workflow: 'flow-chart',
  subagent: 'robot-2',
  shell: 'terminal',
  image: 'image',
  pullRequest: 'git-pull-request',
  extensionWait: 'timer',
  projectAction: 'pulse',
  question: 'question',
  permission: 'shield',
} as const satisfies Record<string, IconName>;

export type Activity = keyof typeof activityIcons;

export const ProgressGlyph: React.FC<{ state: Activity; className?: string }> = ({ state, className }) => {
  const paused = React.useContext(ClockPausedContext);
  // Expose Kubai's named layers to CSS. A sprite <use> hides them in a shadow tree.
  const markup = iconSpriteData[activityIcons[state]];
  return (
    <svg viewBox="0 0 24 24" className={cn('size-3 shrink-0', className)}
      data-progress-glyph={state} data-paused={paused ? '' : undefined} aria-hidden="true">
      <g data-kubai-motion="" dangerouslySetInnerHTML={{ __html: markup }} />
    </svg>
  );
};
