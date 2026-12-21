import type { HostedSurface } from '@/lib/runtimeSurface';

declare global {
  interface Window {
    __LING_SURFACE__?: HostedSurface;
  }
}
