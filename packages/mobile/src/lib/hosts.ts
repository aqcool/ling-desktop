import { uuid, requireOptionalNativeModule } from 'expo';
import { fetch as nativeFetch } from 'expo/fetch';
import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import {
  parsePairingConnectionPayloadString,
  type PairingEndpointCandidate,
} from '../../../ui/src/lib/connectionPayload';
import { readPairingResponse } from '../../../ui/src/lib/pairingResponse';
import {
  savedDraft,
  phoneLibrary,
  boundedPreview,
  createNativeHost,
  type HostSession,
} from '../../../ui/src/lib/opencode/native-host';
import type { NativeSpace } from '../../../ui/src/lib/locations/native-space';
import type { PhoneSettings } from '../../../ui/src/lib/opencode/native-settings';
import { Drafts } from './drafts';
import { acceptsMobilePairing, directAddress, relayAddress } from './address';

type Relay = { url: string; key: string; disconnect: () => void; retry: () => Promise<void> };

function connect(baseUrl: string, authorization: string, workspace?: string, relay?: Relay): Connection {
  const spaces = new Map<string, Connection>();
  const root = instance(baseUrl, authorization, workspace, relay);
  return {
    ...root,
    disconnect() {
      root.stopRuns();
      for (const child of spaces.values()) child.stopRuns();
      relay?.disconnect();
    },
    hasDrafts: () => root.drafts.hasDrafts || Array.from(spaces.values()).some((child) => child.drafts.hasDrafts),
    enterSpace(space) {
      if (workspace) throw new Error('Space unavailable');
      const previous = spaces.get(space.id);
      if (previous?.space?.directory === space.directory) return previous;
      previous?.stopRuns();
      const child = instance(baseUrl, authorization, undefined, relay, space);
      spaces.set(space.id, child);
      return child;
    },
  };
}
function instance(baseUrl: string, authorization: string, workspace?: string, relay?: Relay, space?: NativeSpace) {
  const origin = new URL(relay?.url ?? baseUrl).origin;
  const request: typeof globalThis.fetch = async (input, init) => {
    const target = new URL(typeof input === 'string' ? input : 'url' in input ? input.url : input.href);
    if (target.origin !== origin || !target.pathname.startsWith('/api/') || target.username || target.password)
      throw new Error('Invalid host request');
    const headers = new Headers(init?.headers);
    if (workspace && /^\/api\/(?:_ling\/|guests(?:\/|$))/.test(target.pathname)) {
      const channel = await controlChannel(init?.signal);
      headers.delete('Authorization');
      headers.set('x-ling-relay', channel.secret);
      headers.set('x-opencode-directory', encodeURIComponent(workspace));
      return nativeFetch(channel.url + target.pathname.replace(/^\/api\/_ling\//, '/api/') + target.search, {
        ...init,
        headers,
        credentials: 'omit',
        redirect: 'error',
      });
    }
    headers.set('Authorization', authorization);
    if (relay) headers.set('x-ling-relay', relay.key);
    const response = await nativeFetch(input, { ...init, headers, credentials: 'omit', redirect: 'error' });
    return target.pathname.startsWith(space ? '/api/spaces/' + space.id + '/fs/read/' : '/api/fs/read/')
      ? boundedPreview(response)
      : response;
  };
  function writeJson(file: File, value: unknown) {
    const tmp = new File(file.uri + '.tmp');
    if (value === undefined) {
      if (file.exists) file.delete();
      if (tmp.exists) tmp.delete();
      return;
    }
    tmp.writeSync(JSON.stringify(value));
    tmp.moveSync(file, { overwrite: true });
  }
  function journalFile(sessionID: string) {
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(sessionID)) throw new Error('Invalid session');
    // No credentials, draft text or file contents are persisted here.
    const scope = workspace ? 'phone' : btoa(encodeURIComponent(baseUrl)).replaceAll('/', '_').replaceAll('+', '-');
    return new File(
      Paths.document,
      'contexts-' + scope + (space ? '-space-' + space.id : '') + '-' + sessionID + '.json'
    );
  }
  const api = createNativeHost(
    origin,
    request,
    workspace,
    workspace ? phoneSettings : undefined,
    {
      read(id) {
        const file = journalFile(id);
        if (!file.exists) return [];
        const value: unknown = JSON.parse(file.textSync());
        return value;
      },
      write(id, entries) {
        const file = journalFile(id);
        writeJson(file, entries.length ? entries : undefined);
      },
    },
    () => uuid.v4(),
    space,
    workspace ? 'phone' : baseUrl
  );
  const failures = new Set<string>();
  const listeners = new Set<() => void>();
  function fileKey(key: string) {
    if (key === 'new:' + workspace) return 'blank';
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(key)) throw new Error('Invalid session');
    return 'session-' + key;
  }
  function load<T>(key: string, schema: { parse(value: unknown): T }) {
    try {
      const file = new File(Paths.document, 'phone-' + key + '.json');
      return file.exists ? schema.parse(JSON.parse(file.textSync())) : undefined;
    } catch {
      failures.add(key);
    }
  }
  function store(key: string, value?: unknown) {
    try {
      const file = new File(Paths.document, 'phone-' + key + '.json');
      writeJson(file, value);
      failures.delete(key);
    } catch {
      failures.add(key);
    }
    for (const notify of listeners) notify();
    return !failures.has(key);
  }
  const library = workspace ? load('library', phoneLibrary) : undefined;
  const favoriteModels = new Set<string>(library?.favoriteModels);
  const recentModels = new Map<string, number>(library?.recentModels);
  const pinnedSessions = new Set<string>(library?.pinnedSessions);
  const drafts = new Drafts(
    workspace
      ? {
          read: (key) => load(fileKey(key), savedDraft),
          write: (key, draft) => store(fileKey(key), draft),
        }
      : undefined
  );
  const runs = new Set<AbortController>();
  const defaults = new Map<string, Pick<HostSession, 'model' | 'agent'>>();
  return {
    api,
    runs,
    stopRuns() {
      for (const run of runs) run.abort();
      runs.clear();
    },
    settings: api.settings,
    workspace,
    space,
    address: relay ? baseUrl : origin,
    disconnect: relay?.disconnect,
    retry: relay?.retry,
    drafts,
    favoriteModels,
    recentModels,
    pinnedSessions,
    saveLibrary() {
      if (workspace)
        store('library', {
          favoriteModels: [...favoriteModels],
          recentModels: [...recentModels],
          pinnedSessions: [...pinnedSessions],
        });
    },
    storageFailed: () => failures.size > 0,
    subscribeStorage(notify: () => void) {
      listeners.add(notify);
      return () => {
        listeners.delete(notify);
      };
    },
    targets: new Map<string, string>(),
    guestTargets: new Map<string, string>(),
    positions: new Map<string, { offset: number; limit: number }>(),
    defaults,
    blank(directory: string): HostSession {
      return { id: '', directory, time: {}, ...defaults.get(directory) };
    },
  };
}
export type Connection = ReturnType<typeof instance> & {
  hasDrafts?: () => boolean;
  enterSpace?: (entry: NativeSpace) => Connection;
};

export async function promptForKey(path: string, submit: string, cancel: string) {
  const engine = requireOptionalNativeModule<{
    connectKey(path: string, submit: string, cancel: string): Promise<number>;
  }>('LingEngine');
  if (!engine) throw new Error('Native engine missing');
  return engine.connectKey(path, submit, cancel);
}

async function engineInfo() {
  const engine = requireOptionalNativeModule<{ start(): Promise<string> }>('LingEngine');
  if (!engine) throw new Error('Native engine missing');
  const info: unknown = JSON.parse(await engine.start());
  if (
    !info ||
    typeof info !== 'object' ||
    !('url' in info) ||
    typeof info.url !== 'string' ||
    !/^http:\/\/127\.0\.0\.1:\d+\/?$/.test(info.url) ||
    !('authorization' in info) ||
    typeof info.authorization !== 'string' ||
    !info.authorization.startsWith('Basic ') ||
    !('workspace' in info) ||
    typeof info.workspace !== 'string' ||
    !info.workspace.startsWith('/')
  )
    throw new Error('Engine unavailable');
  return {
    url: info.url,
    authorization: info.authorization,
    workspace: info.workspace,
    relay: 'relay' in info ? info.relay : undefined,
  };
}

export async function startPhone() {
  const info = await engineInfo();
  return connect(info.url, info.authorization, info.workspace);
}

async function controlChannel(signal?: AbortSignal | null) {
  const { relay } = await engineInfo();
  if (
    !relay ||
    typeof relay !== 'object' ||
    !('url' in relay) ||
    typeof relay.url !== 'string' ||
    !/^http:\/\/127\.0\.0\.1:\d+$/.test(relay.url) ||
    !('secret' in relay) ||
    typeof relay.secret !== 'string' ||
    signal?.aborted
  )
    throw new Error('Relay unavailable');
  return { url: relay.url, secret: relay.secret };
}

async function controlRequest(path: '/relay' | '/settings', payload: unknown, signal: AbortSignal) {
  const relay = await controlChannel(signal);
  const url = relay.url;
  const response = await nativeFetch(url + path, {
    method: 'POST',
    signal,
    credentials: 'omit',
    redirect: 'error',
    headers: { 'x-ling-relay': relay.secret, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (response.status === 409) throw Object.assign(new Error('Record changed'), { status: 409 });
  if (!response.ok) throw new Error('Relay unavailable');
  const data: unknown = await response.json();
  return { url, data };
}
const phoneSettings: PhoneSettings = async (operation, signal) =>
  (await controlRequest('/settings', operation, signal)).data;

async function openRelay(candidate: PairingEndpointCandidate, signal: AbortSignal): Promise<Relay> {
  const { url, data } = await controlRequest('/relay', candidate, signal);
  if (!data || typeof data !== 'object' || !('key' in data) || typeof data.key !== 'string' || !data.key)
    throw new Error('Invalid relay response');
  const key = data.key;
  return {
    url,
    key,
    async retry() {
      await nativeFetch(url + '/retry', {
        method: 'POST',
        credentials: 'omit',
        redirect: 'error',
        headers: { 'x-ling-relay': key },
      }).catch(() => undefined);
    },
    disconnect() {
      void nativeFetch(url + '/relay', {
        method: 'DELETE',
        credentials: 'omit',
        redirect: 'error',
        headers: { 'x-ling-relay': key },
      }).catch(() => undefined);
    },
  };
}

export function pairing(link: string) {
  const payload = parsePairingConnectionPayloadString(link);
  if (!payload || /[?&]computer=1(?:&|$)/.test(link.trim())) return;
  const targets = new Map<string, PairingEndpointCandidate>();
  if (!payload.headers) {
    for (const candidate of payload.candidates) {
      const address = candidate.type === 'relay' ? relayAddress(candidate) : directAddress(candidate.url);
      if (address) targets.set(address, candidate);
    }
  }
  return {
    label: payload.label,
    addresses: [...targets.keys()],
    async redeem(address: string, signal: AbortSignal) {
      const candidate = targets.get(address);
      if (!candidate || signal.aborted) throw new Error('Invalid address');
      const relay = candidate.type === 'relay' ? await openRelay(candidate, signal) : undefined;
      const url = relay?.url ?? address;
      const headers = new Headers({ Accept: 'application/json' });
      if (relay) headers.set('x-ling-relay', relay.key);
      try {
        const status = await nativeFetch(url + '/auth/session', {
          signal,
          redirect: 'error',
          credentials: 'omit',
          headers,
        });
        if (
          !acceptsMobilePairing(status.status, await status.json()) ||
          signal.aborted ||
          (payload.expiresAt && Date.parse(payload.expiresAt) <= Date.now())
        )
          throw new Error('Invalid pairing');
        headers.set('Content-Type', 'application/json');
        const response = await nativeFetch(url + '/api/client-auth/pairing/redeem', {
          signal,
          method: 'POST',
          redirect: 'error',
          credentials: 'omit',
          headers,
          body: JSON.stringify({
            pairingId: payload.pairingId,
            secret: payload.secret,
            clientKind: 'mobile',
            clientLabel: 'Ling Mobile',
            devicePlatform: Platform.OS,
          }),
        });
        const result = await readPairingResponse(response);
        if (result.kind !== 'success' || signal.aborted) throw new Error('Pairing failed');
        return connect(address, 'Bearer ' + result.token, undefined, relay);
      } catch (error) {
        relay?.disconnect();
        throw error;
      }
    },
  };
}
