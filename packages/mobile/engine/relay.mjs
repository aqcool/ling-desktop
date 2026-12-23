import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { pipeline } from 'node:stream/promises';

// Hermes uses the same fetch transport for direct and tunneled requests. Only Node owns the tunnel.
export async function startRelayBridge(open, serveSessionRequest = undefined) {
  const secret = randomUUID();
  let active;
  function close() {
    if (!active) return;
    clearTimeout(active.timer);
    active.client?.close();
    active = undefined;
  }
  const server = createServer(async (req, res) => {
    const control = new AbortController();
    res.once('close', () => control.abort());
    res.setHeader('Cache-Control', 'no-store');
    const key = req.headers['x-ling-relay'];
    try {
      if (key === secret && serveSessionRequest && req.url.startsWith('/api/')) {
        return await serveSessionRequest(req, res);
      }
      if (req.method === 'POST' && (req.url === '/relay' || req.url === '/settings') && key === secret) {
        let body = '';
        for await (const part of req.setEncoding('utf8')) {
          body += part;
          if (body.length > (req.url === '/settings' ? 512 * 1024 : 16384)) return res.writeHead(413).end();
        }
        if (req.url === '/settings') {
          const { phoneSettings } = await import('./settings.mjs');
          const result = await phoneSettings(JSON.parse(body));
          return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(result ?? {}));
        }
        const create = await open(JSON.parse(body));
        if (res.destroyed) return;
        close();
        // Rotate the capability so stale requests can never reach a different computer.
        active = { create, requests: 0, key: randomUUID(), timer: setTimeout(close, 45000) };
        return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ key: active.key }));
      }
      if (!active || key !== active.key) return res.writeHead(403).end();
      if (req.method === 'DELETE' && req.url === '/relay') {
        close();
        return res.writeHead(204).end();
      }
      if (req.method === 'POST' && req.url === '/retry') {
        active.client?.retry();
        return res.writeHead(204).end();
      }
      const target = new URL(req.url, 'http://127.0.0.1');
      if (
        target.origin !== 'http://127.0.0.1' ||
        (target.pathname !== '/auth/session' && !target.pathname.startsWith('/api/'))
      )
        return res.writeHead(403).end();
      const headers = {};
      for (const name of ['authorization', 'accept', 'content-type', 'x-opencode-directory', 'last-event-id']) {
        if (req.headers[name]) headers[name] = req.headers[name];
      }
      if (target.pathname === '/api/fs/editor' && req.headers['if-match']) headers['if-match'] = req.headers['if-match'];
      const route = active;
      route.client ??= route.create();
      if (headers.authorization) {
        clearTimeout(route.timer);
        route.requests++;
        res.once('close', () => {
          if (--route.requests || active !== route) return;
          // Release the relay slot while the app is idle. A later request can reopen it.
          route.timer = setTimeout(() => {
            route.client?.close();
            route.client = undefined;
          }, 60_000);
        });
      }
      const response = await route.client.fetch(target, {
        method: req.method,
        headers,
        signal: control.signal,
        body: req.headers['content-length'] || req.headers['transfer-encoding'] ? req : null,
      });
      if (response.status >= 300 && response.status < 400) {
        await response.body?.cancel();
        return res.writeHead(502).end();
      }
      const type = response.headers.get('content-type');
      if (type) res.setHeader('Content-Type', type);
      if (target.pathname === '/api/fs/editor') {
        for (const name of ['etag', 'x-file-encoding']) {
          const value = response.headers.get(name);
          if (value) res.setHeader(name, value);
        }
      }
      res.writeHead(response.status);
      res.flushHeaders();
      if (response.body) await pipeline(response.body, res);
      else res.end();
    } catch (error) {
      if (res.headersSent) res.destroy();
      else if (req.url === '/settings' && error?.status === 409) res.writeHead(409).end();
      else res.writeHead(502).end();
    }
  });
  server.on('close', close);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { url: 'http://127.0.0.1:' + server.address().port, secret, stop: () => server.close() };
}
