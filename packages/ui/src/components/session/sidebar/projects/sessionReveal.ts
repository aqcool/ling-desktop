import { create } from 'zustand';
import { captureRuntimeInstance } from '@/lib/runtime-switch';
import { useUIStore } from '@/stores/useUIStore';
import { clearSidebarFocus } from '../sections/sectionActions';

type Request = { sessionId: string; isCurrentRuntime: () => boolean };

export const useSessionReveal = create<{ request: Request | null }>(() => ({ request: null }));

export function revealProjectSession(sessionId: string) {
  clearSidebarFocus();
  useUIStore.getState().setSidebarOpen(true);
  useSessionReveal.setState({ request: { sessionId, isCurrentRuntime: captureRuntimeInstance() } });
}
