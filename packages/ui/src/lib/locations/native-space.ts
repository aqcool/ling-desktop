import { routesToUpstream } from './location';

export type NativeSpace = { id: string; name: string; directory: string };

export function requireSpaceDirectory(id: string, directory: string) {
  if (
    !/^[a-f0-9]{12}$/.test(id) ||
    !routesToUpstream(directory, `space:${id}`) ||
    /[%\\]/.test(directory) || Array.from(directory).some((char) => char < ' ') ||
    directory.split('/').some((part) => part === '.' || part === '..')
  )
    throw new Error('Invalid space directory');
}

// Prefix even global SDK calls. A stopped space must never fall through to the computer.
export function spaceTransport(space: NativeSpace, send: typeof globalThis.fetch): typeof globalThis.fetch {
  requireSpaceDirectory(space.id, space.directory);
  return async (input, init) => {
    if (typeof input !== 'string' && 'url' in input) throw new Error('Unsupported request');
    const target = new URL(typeof input === 'string' ? input : input.href);
    if (!target.pathname.startsWith('/api/')) throw new Error('Invalid space request');
    for (const key of ['directory', 'location[directory]'])
      for (const value of target.searchParams.getAll(key)) requireSpaceDirectory(space.id, value);
    const headers = new Headers(init?.headers);
    const existing = headers.get('x-opencode-directory');
    const directory = existing === null ? space.directory : decodeURIComponent(existing);
    requireSpaceDirectory(space.id, directory);
    headers.set('x-opencode-directory', encodeURIComponent(directory));
    headers.set('x-opencode-directory-encoding', 'uri');
    target.pathname = '/api/spaces/' + space.id + target.pathname.slice(4);
    return send(target, { ...init, headers });
  };
}
