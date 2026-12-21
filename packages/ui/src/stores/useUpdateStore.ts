import { APP_UPDATES_ENABLED } from '@/lib/updateChannel';
import { create } from 'zustand';
import { z } from 'zod';
import type { UpdateInfo, UpdateProgress } from '@/lib/desktop';
import type { IdleDesktopUpdate } from '@/lib/idle-desktop-update';
import {
  checkForDesktopUpdates,
  downloadDesktopUpdate,
  restartToApplyUpdate,
  isElectronShell,
  isVSCodeRuntime,
  isWebRuntime,
} from '@/lib/desktop';
import { cancelIdleDesktopUpdate, queueIdleDesktopUpdate } from '@/lib/idle-desktop-update';
import { formatMessage, useI18nStore } from '@/lib/i18n/store';
import { getUpdateInstallErrorMessage } from '@/lib/updateInstallError';
import { getUpdateCheckErrorMessage } from '@/lib/updateCheckError';
import { runtimeFetch } from '@/lib/runtime-fetch';
import { getClientPlatform, isCapacitorApp } from '@/lib/platform';

declare const __APP_VERSION__: string | undefined;

type UpdateState = {
  checking: boolean;
  available: boolean;
  downloading: boolean;
  downloaded: boolean;
  installing: boolean;
  idlePhase: IdleDesktopUpdate['phase'];
  idleReason: string | null;
  idleRemainingMs: number;
  info: UpdateInfo | null;
  progress: UpdateProgress | null;
  error: string | null;
  runtimeType: 'desktop' | 'web' | 'vscode' | 'mobile' | null;
  lastChecked: number | null;
  nextCheckInSec: number | null;
};

interface UpdateStore extends UpdateState {
  checkForUpdates: () => Promise<number | null>;
  downloadUpdate: () => Promise<void>;
  restartToUpdate: () => Promise<void>;
  queueIdleInstall: () => Promise<boolean>;
  cancelIdleInstall: () => Promise<void>;
  applyIdleUpdate: (status: IdleDesktopUpdate) => void;
  markDownloaded: (version: string) => void;
  dismiss: () => void;
  reset: () => void;
}

export function parseUpdateCheckResponse(data: {
  available?: boolean;
  version?: string;
  currentVersion?: string;
  body?: string;
  releaseUrl?: string;
  downloadUrl?: string;
  nextSuggestedCheckInSec?: number;
  packageManager?: string;
  updateCommand?: string;
  installBlocked?: string;
  requiredOpenCodeVersion?: string;
  openCodeVersion?: string;
}): UpdateInfo {
  const openCodeTooOld = data.installBlocked === 'opencode-version'
    && Boolean(data.requiredOpenCodeVersion && data.openCodeVersion);
  return {
    available: data.available ?? false,
    version: data.version,
    currentVersion: data.currentVersion ?? 'unknown',
    body: data.body,
    releaseUrl: data.releaseUrl,
    downloadUrl: data.downloadUrl,
    nextSuggestedCheckInSec:
      typeof data.nextSuggestedCheckInSec === 'number' && Number.isFinite(data.nextSuggestedCheckInSec)
        ? data.nextSuggestedCheckInSec
        : undefined,
    packageManager: data.packageManager,
    updateCommand: data.updateCommand,
    installBlocked: openCodeTooOld ? 'opencode-version' : data.installBlocked === 'service-manager'
      || data.installBlocked === 'manual-install'
      || data.installBlocked === 'desktop-host'
      ? data.installBlocked
      : undefined,
    requiredOpenCodeVersion: openCodeTooOld ? data.requiredOpenCodeVersion : undefined,
    openCodeVersion: openCodeTooOld ? data.openCodeVersion : undefined,
  };
}

// Older remote servers opt into usage reporting when this parameter is missing.
const webUpdateParams = () => new URLSearchParams({ appType: 'web', reportUsage: 'false' });

async function checkForWebUpdates(runtime: 'web' | 'mobile'): Promise<UpdateInfo | null> {
  try {
    const params = webUpdateParams();
    if (runtime === 'mobile') {
      params.set('appType', 'mobile-capacitor');
      params.set('platform', getClientPlatform());
      if (typeof __APP_VERSION__ !== 'undefined') params.set('currentVersion', __APP_VERSION__);
    }
    const response = await runtimeFetch(`/api/ling/update-check?${params.toString()}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      priority: 'low',
    });

    if (!response.ok) {
      throw new Error(`Server responded with ${response.status}`);
    }

    return parseUpdateCheckResponse(await response.json());
  } catch (error) {
    console.warn('Failed to check for updates:', error);
    return null;
  }
}

const updateCheckFailure = z.object({ error: z.string().trim().min(1) });

export async function checkConnectedServerForUpdates(): Promise<UpdateInfo> {
  const params = webUpdateParams();
  const response = await runtimeFetch(`/api/ling/update-check?${params.toString()}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const failure = updateCheckFailure.safeParse(payload);
    throw new Error(failure.success ? failure.data.error : `Server responded with ${response.status}`);
  }
  return parseUpdateCheckResponse(payload ?? {});
}

function detectRuntimeType(): 'desktop' | 'web' | 'mobile' | null {
  if (isCapacitorApp()) {
    return 'mobile';
  }
  if (isElectronShell()) {
    return 'desktop';
  }
  if (isVSCodeRuntime()) return null;
  if (isWebRuntime()) return 'web';
  return null;
}

let lastDownloadedDesktopVersion: string | null = null;

const initialState: UpdateState = {
  checking: false,
  available: false,
  downloading: false,
  downloaded: false,
  installing: false,
  idlePhase: 'idle',
  idleReason: null,
  idleRemainingMs: 0,
  info: null,
  progress: null,
  error: null,
  runtimeType: null,
  lastChecked: null,
  nextCheckInSec: null,
};

export const useUpdateStore = create<UpdateStore>()((set, get) => ({
  ...initialState,

  checkForUpdates: async () => {
    if (!APP_UPDATES_ENABLED) return null;
    const runtime = detectRuntimeType();
    if (!runtime) return null;

    set({ checking: true, error: null, runtimeType: runtime });

    try {
      if (runtime === 'desktop') {
        const desktopInfo = await checkForDesktopUpdates();
        if (!desktopInfo) {
          throw new Error(formatMessage(useI18nStore.getState().dictionary, 'updateDialog.error.restartUnavailable'));
        }
        const suggestedSec = desktopInfo.nextSuggestedCheckInSec ?? null;
        const previousVersion = get().info?.version ?? null;
        const offeredVersion = desktopInfo.version ?? null;
        const versionChanged =
          previousVersion !== null &&
          offeredVersion !== null &&
          previousVersion !== offeredVersion;
        if (!desktopInfo.available || (offeredVersion && lastDownloadedDesktopVersion && lastDownloadedDesktopVersion !== offeredVersion)) {
          lastDownloadedDesktopVersion = null;
        }
        const isDownloaded = desktopInfo.available && (
          desktopInfo.downloaded === true
          || (offeredVersion !== null && lastDownloadedDesktopVersion === offeredVersion)
          || (!versionChanged && get().downloaded)
        );
        set({
          checking: false,
          available: desktopInfo.available,
          info: desktopInfo,
          lastChecked: Date.now(),
          nextCheckInSec: suggestedSec,
          downloaded: isDownloaded,
          ...(!desktopInfo.available || versionChanged
            ? { progress: null }
            : {}),
        });

        return suggestedSec;
      }

      const info = await checkForWebUpdates(runtime);
      const suggestedSec = info?.nextSuggestedCheckInSec ?? null;
      set({
        checking: false,
        available: info?.available ?? false,
        info,
        lastChecked: Date.now(),
        nextCheckInSec: suggestedSec,
      });
      return suggestedSec;
    } catch (error) {
      set({
        checking: false,
        error: error instanceof Error ? getUpdateCheckErrorMessage(error) : 'Failed to check for updates',
      });
      return null;
    }
  },

  downloadUpdate: async () => {
    const { available, runtimeType, downloading } = get();

    if (runtimeType !== 'desktop' || !available || downloading) {
      return;
    }

    set({ downloading: true, error: null, progress: null });

    try {
      const desktopInfo = await checkForDesktopUpdates();
      if (!desktopInfo?.available) {
        throw new Error('Update detected, but desktop package is not ready yet. Retry in a moment.');
      }

      set((state) => ({
        info: state.info
          ? {
            ...state.info,
            ...desktopInfo,
            body: state.info.body || desktopInfo.body,
            available: state.info.available,
          }
          : desktopInfo,
      }));

      const ok = await downloadDesktopUpdate((progress) => {
        if (get().info?.version === desktopInfo.version && get().available) set({ progress });
      });
      if (!ok) {
        throw new Error('Desktop update only works on Local instance');
      }
      const stillOffered = get().available && get().info?.version === desktopInfo.version;
      set({ downloading: false, downloaded: stillOffered, ...(stillOffered ? {} : { progress: null }) });
    } catch (error) {
      set({
        downloading: false,
        error: error instanceof Error ? error.message : 'Failed to download update',
      });
    }
  },

  restartToUpdate: async () => {
    const { downloaded, installing, runtimeType } = get();

    if (runtimeType !== 'desktop' || !downloaded || installing) {
      return;
    }

    set({ error: null, installing: true });

    try {
      const ok = await restartToApplyUpdate();
      if (!ok) {
        throw new Error(formatMessage(useI18nStore.getState().dictionary, 'updateDialog.error.restartUnavailable'));
      }
    } catch (error) {
      set({ installing: false, error: getUpdateInstallErrorMessage(error instanceof Error ? error : new Error(String(error))) });
    }
  },

  applyIdleUpdate: (status) => {
    const current = get();
    let installing = current.installing;
    let error = current.error;
    if (status.phase === 'installing') {
      installing = true;
      error = null;
    }
    if (status.reason === 'install-failed') installing = false;
    set({
      runtimeType: 'desktop',
      idlePhase: status.phase,
      idleReason: status.reason,
      idleRemainingMs: status.remainingMs,
      installing,
      error,
    });
  },

  queueIdleInstall: async () => {
    const { downloaded, installing, runtimeType, idlePhase } = get();
    if (runtimeType !== 'desktop' || !downloaded || installing) return false;
    if (idlePhase === 'waiting' || idlePhase === 'counting' || idlePhase === 'installing') return false;
    set({ error: null });
    try {
      const status = await queueIdleDesktopUpdate();
      if (!status) {
        throw new Error(formatMessage(useI18nStore.getState().dictionary, 'updateDialog.error.restartUnavailable'));
      }
      get().applyIdleUpdate(status);
      return status.phase === 'waiting' || status.phase === 'counting';
    } catch (error) {
      set({ error: getUpdateInstallErrorMessage(error instanceof Error ? error : new Error(String(error))) });
      return false;
    }
  },

  cancelIdleInstall: async () => {
    if (get().runtimeType !== 'desktop' || get().idlePhase === 'installing') return;
    try {
      const status = await cancelIdleDesktopUpdate();
      if (status) get().applyIdleUpdate(status);
    } catch (error) {
      set({ error: getUpdateInstallErrorMessage(error instanceof Error ? error : new Error(String(error))) });
    }
  },

  markDownloaded: (version) => {
    lastDownloadedDesktopVersion = version;
    set((state) => (
      state.runtimeType === 'desktop' && state.available && state.info?.version === version
        ? { downloaded: true, downloading: false, progress: null }
        : {}
    ));
  },

  dismiss: () => {
    lastDownloadedDesktopVersion = null;
    set({ available: false, downloaded: false, installing: false, idlePhase: 'idle', idleReason: null, idleRemainingMs: 0, info: null });
  },

  reset: () => {
    lastDownloadedDesktopVersion = null;
    set(initialState);
  },
}));
