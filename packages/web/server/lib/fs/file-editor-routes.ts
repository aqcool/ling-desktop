import fs from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { createKeyedSerializer } from './text-write.js';
import { detectTextEncoding, decodeText, encodeText } from './text-encoding.js';
import type { Application, Request } from '../shared/http-contracts.js';

// Same byte limit as the SDK's binary file editor contract. Text may expand to UTF-8 on the wire.
const maxFileBytes = 20_000_000;
const tag = (bytes: Uint8Array) => '"' + createHash('sha256').update(bytes).digest('hex') + '"';
type ResolveTarget = (req: Request, requested: string) => Promise<{ root: string; target: string }>;

async function contained(root: string, target: string) {
  const [directory, file] = await Promise.all([fs.realpath(root), fs.realpath(target)]);
  const relative = path.relative(directory, file);
  if (!relative || relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative))
    throw new Error('Invalid file');
  return file;
}

async function snapshot(target: string) {
  const handle = await fs.open(target, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > maxFileBytes) throw new Error('Invalid file');
    const bytes = Buffer.alloc(stat.size + 1);
    let size = 0;
    while (size < bytes.length) {
      const { bytesRead } = await handle.read(bytes, size, bytes.length - size, size);
      if (!bytesRead) break;
      size += bytesRead;
    }
    const after = await handle.stat();
    if (size !== stat.size || after.size !== stat.size || after.mtimeMs !== stat.mtimeMs)
      throw new Error('File changed');
    return { bytes: bytes.subarray(0, size), stat };
  } finally {
    await handle.close();
  }
}

async function requestBytes(req: Request, max: number) {
  if (!String(req.headers['content-type'] || '').startsWith('application/octet-stream'))
    throw new Error('Invalid content type');
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of req) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    length += bytes.length;
    if (length > max) throw new Error('File too large');
    chunks.push(bytes);
  }
  return Buffer.concat(chunks, length);
}

export function registerFileEditorRoutes(app: Application, route: string, resolveTarget: ResolveTarget) {
  const serialize = createKeyedSerializer();
  async function locate(req: Request) {
    if (
      typeof req.query.path !== 'string' ||
      !req.query.path ||
      (req.query.kind !== 'text' && req.query.kind !== 'binary')
    )
      throw new Error('Invalid file');
    const { root, target } = await resolveTarget(req, req.query.path);
    return contained(root, target);
  }

  app.get(route, async (req, res) => {
    try {
      const target = await locate(req);
      const result = await serialize(target, async () => {
        if ((await locate(req)) !== target) throw new Error('File changed');
        const { bytes } = await snapshot(target);
        const encoding = req.query.kind === 'text' ? detectTextEncoding(bytes) : undefined;
        if (encoding === 'unknown') throw new Error('Unsupported text');
        return {
          bytes: encoding ? Buffer.from(decodeText(bytes, encoding), 'utf8') : bytes,
          version: tag(bytes),
          encoding,
        };
      });
      res.set('ETag', result.version);
      if (result.encoding) res.set('X-File-Encoding', result.encoding);
      res
        .set('Cache-Control', 'no-store')
        .set('X-Content-Type-Options', 'nosniff')
        .type('application/octet-stream')
        .send(result.bytes);
    } catch {
      res.sendStatus(404);
    }
  });

  app.post(route, async (req, res) => {
    const expected = req.get('If-Match');
    if (typeof expected !== 'string' || !/^"[a-f0-9]{64}"$/.test(expected)) return res.sendStatus(400);
    try {
      const target = await locate(req);
      const text = req.query.kind === 'text';
      const body = await requestBytes(req, text ? maxFileBytes * 3 : maxFileBytes);
      const version = await serialize(target, async () => {
        if ((await locate(req)) !== target) return null;
        const existing = await snapshot(target);
        if (tag(existing.bytes) !== expected) return null;
        let next = body;
        if (text) {
          const encoding = detectTextEncoding(existing.bytes);
          if (encoding === 'unknown') throw new Error('Unsupported text');
          let content = body.toString('utf8');
          if (decodeText(existing.bytes, encoding).startsWith('\uFEFF') && !content.startsWith('\uFEFF'))
            content = '\uFEFF' + content;
          next = encodeText(content, encoding);
        }
        if (next.length > maxFileBytes) throw new Error('File too large');
        if (next.equals(existing.bytes)) return expected;

        const tmp = path.join(path.dirname(target), '.ling-editor-' + randomUUID());
        let created = false;
        try {
          const handle = await fs.open(tmp, 'wx', existing.stat.mode & 0o777);
          created = true;
          try {
            await handle.writeFile(next);
            await handle.chmod(existing.stat.mode & 0o777);
            await handle.sync();
          } finally {
            await handle.close();
          }
          if ((await locate(req)) !== target) return null;
          const current = await snapshot(target);
          if (
            tag(current.bytes) !== expected ||
            current.stat.ino !== existing.stat.ino ||
            current.stat.dev !== existing.stat.dev
          )
            return null;
          await fs.rename(tmp, target);
          created = false;
          return tag(next);
        } finally {
          if (created) await fs.unlink(tmp).catch(() => {});
        }
      });
      if (!version) return res.sendStatus(409);
      res.json({ version });
    } catch {
      res.sendStatus(422);
    }
  });
}
