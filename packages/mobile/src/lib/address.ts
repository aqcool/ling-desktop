// Pairing credentials must never travel in a URL or over cleartext LAN.
export function directAddress(raw: string) {
  try {
    const url = new URL(raw);
    if (url.username || url.password || url.search || url.hash || url.pathname !== '/') return;
    if (url.protocol === 'https:' || (url.protocol === 'http:' && url.hostname === '127.0.0.1')) return url.origin;
  } catch {
    return;
  }
}

// The server labels all HTTPS candidates "tunnel". Only /auth/session knows the active scope.
export function acceptsMobilePairing(status: number, body: unknown) {
  if (!body || typeof body !== 'object' || !('authenticated' in body)) return false;
  if ('tunnelLocked' in body || ('scope' in body && body.scope !== 'client')) return false;
  return (
    (status === 200 && body.authenticated === true) ||
    (status === 401 && body.authenticated === false && 'locked' in body && body.locked === true)
  );
}

export function relayAddress(candidate: { relayUrl: string; serverId: string; grant?: string }) {
  if (candidate.grant || !/^[A-Za-z0-9_-]{43}$/.test(candidate.serverId)) return;
  try {
    const url = new URL(candidate.relayUrl);
    if (url.protocol !== 'wss:' || url.username || url.password || url.search || url.hash) return;
    return url.origin + ' · ' + candidate.serverId.slice(0, 10);
  } catch {
    return;
  }
}
