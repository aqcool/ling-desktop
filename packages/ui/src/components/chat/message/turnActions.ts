import { createContext } from 'react';
import type { GitTurnSelection } from '@/lib/api/git-turn';

export type TurnAction = { action: GitTurnSelection['action']; turnId?: string };
export const TurnActions = createContext<((request: TurnAction) => void) | null>(null);
export const turnActionClass = 'h-7 rounded-md px-1.5 typography-meta text-muted-foreground hover:bg-interactive-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring';
