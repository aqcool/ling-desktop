import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { once } from 'node:events';
import { expect, test, vi } from 'vitest';
import { registerFileEditorRoutes } from './file-editor-routes.js';

test('conditional editor saves keep the original after a conflict or failed publication', async () => {
  const root = await fs.mkdtemp(path.join(tmpdir(), 'ling-editor-'));
  const file = path.join(root, 'drawing.bin');
  const bytes = Buffer.from([0, 1, 255]);
  const app = express();
  registerFileEditorRoutes(app, '/editor', async (_req, requested) => ({ root, target: path.join(root, requested) }));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port + '/editor?kind=binary&path=drawing.bin';
  try {
    await fs.writeFile(file, bytes);
    const read = await fetch(url);
    expect(read.ok).toBe(true);
    expect(Buffer.from(await read.arrayBuffer())).toEqual(bytes);
    const version = read.headers.get('etag');
    const save = (body) =>
      fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream', 'If-Match': version },
        body,
      });

    const changed = Buffer.from([8, 9, 10]);
    await fs.writeFile(file, changed);
    const conflict = await save(Buffer.from([5]));
    expect(conflict.status).toBe(409);
    expect(await fs.readFile(file)).toEqual(changed);

    await fs.writeFile(file, bytes);
    const rename = vi.spyOn(fs, 'rename').mockRejectedValueOnce(new Error('Disk write failed'));
    try {
      expect((await save(Buffer.from([7, 8]))).status).toBe(422);
      expect(await fs.readFile(file)).toEqual(bytes);
      expect(await fs.readdir(root)).toEqual(['drawing.bin']);
    } finally {
      rename.mockRestore();
    }
    const empty = await save(Buffer.alloc(0));
    expect(empty.ok).toBe(true);
    expect(await fs.readFile(file)).toEqual(Buffer.alloc(0));
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(root, { recursive: true, force: true });
  }
});
