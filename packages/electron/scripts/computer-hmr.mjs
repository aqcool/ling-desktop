// In HMR the API is restarted independently of Electron. Use the same private
// request protocol as the packaged service, without adding a web route.
import net from 'node:net';
import { attachLineReader, createRequester, serveRequest } from '../server-service/protocol.mjs';

const endpoint = (id) => process.platform === 'win32' ? '\\\\.\\pipe\\ling-' + id : '/tmp/ling-' + id + '.sock';

export function listenForDevServer(id, key, request) {
  const server = net.createServer((socket) => {
    socket.on('error', () => socket.destroy());
    attachLineReader(socket, (message) => {
      if (message.params?.key !== key || message.method !== 'computer') return socket.destroy();
      void serveRequest(socket, message, { computer: request });
    }, () => socket.destroy());
  });
  server.listen(endpoint(id));
  return server;
}

export function devComputer(id, key) {
  return async (request) => {
    const socket = net.connect(endpoint(id));
    const client = createRequester(socket);
    socket.on('error', (error) => client.failAll(error));
    socket.on('close', () => client.failAll(new Error('Desktop disconnected')));
    attachLineReader(socket, client.settle, () => socket.destroy());
    try {
      return await client.request('computer', { ...request, key }, { timeoutMs: 180_000 });
    } finally {
      socket.destroy();
    }
  };
}
