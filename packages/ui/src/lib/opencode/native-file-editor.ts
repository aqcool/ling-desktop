import { GUEST_FILE_EDITOR_CONTENT_MAX, type FileEditorContentKind } from '@ling/sdk';
import { z } from 'zod';
import { directoryHeaders } from './directory-headers';
import { looksLikeBinaryText } from '../toolHelpers';
import {
  prepareFileEditorContent,
  serializeEditorContent,
  type FileLineEnding,
} from '../../components/views/fileEditorContent';

export type NativeEditorFile = (
  | { kind: 'text'; content: string; lineEnding: FileLineEnding; encoding: 'utf-8' | 'windows-1252' }
  | { kind: 'binary'; bytes: Uint8Array<ArrayBuffer> }
) & { version: string };

type Target = {
  baseUrl: string;
  directory: string;
  path: string;
  phone: boolean;
  transport: typeof globalThis.fetch;
  signal: AbortSignal;
};

const max = GUEST_FILE_EDITOR_CONTENT_MAX;

export class FileEditorConflict extends Error {
  constructor() {
    super('File changed');
    this.name = 'FileEditorConflict';
  }
}

async function boundedBytes(response: Response, limit: number) {
  if (!response.ok) throw new Error('File unavailable');
  if (!response.body && response.headers.get('content-length') === '0') return new Uint8Array(0);
  if (!response.body || Number(response.headers.get('content-length')) > limit) {
    await response.body?.cancel();
    throw new Error('File too large');
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) throw new Error('File too large');
      chunks.push(value);
    }
  } finally {
    await reader.cancel();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes;
}

const readRoute = ({ baseUrl, directory, path, phone }: Target, kind: FileEditorContentKind) => {
  const url = new URL(phone ? '/api/_ling/file-editor' : '/api/fs/editor', baseUrl);
  url.searchParams.set('path', phone ? path : directory.replaceAll('\\', '/').replace(/\/$/, '') + '/' + path);
  url.searchParams.set('kind', kind);
  return url;
};

const versionSchema = z.string().regex(/^"[a-f0-9]{64}"$/);

export async function readNativeEditorFile(target: Target, kind: FileEditorContentKind): Promise<NativeEditorFile> {
  const response = await target.transport(readRoute(target, kind), {
    headers: directoryHeaders(target.directory),
    cache: 'no-store',
    signal: target.signal,
  });
  const bytes = await boundedBytes(response, kind === 'text' ? 3 * max : max);
  const version = versionSchema.parse(response.headers.get('etag'));
  if (kind === 'binary') return { kind, bytes, version };
  const encoding = z.enum(['utf-8', 'windows-1252']).parse(response.headers.get('x-file-encoding'));
  const content = new TextDecoder().decode(bytes);
  if (content.length > max || looksLikeBinaryText(content)) throw new Error('Unsupported text');
  return { kind, content, lineEnding: prepareFileEditorContent(content).lineEnding, encoding, version };
}

export async function writeNativeEditorFile(
  target: Target,
  original: NativeEditorFile,
  snapshot: { content: string } | { bytes: Uint8Array<ArrayBuffer> }
): Promise<NativeEditorFile> {
  let next: NativeEditorFile;
  if (original.kind === 'text' && 'content' in snapshot && snapshot.content.length <= max)
    next = { ...original, content: serializeEditorContent(snapshot.content, original.lineEnding) };
  else if (original.kind === 'binary' && 'bytes' in snapshot && snapshot.bytes.length <= max)
    next = { ...original, bytes: snapshot.bytes };
  else throw new Error('Invalid snapshot');

  const version = versionSchema.parse(original.version);
  const body = next.kind === 'text' ? new TextEncoder().encode(next.content) : next.bytes;
  const response = await target.transport(readRoute(target, original.kind), {
    method: 'POST',
    headers: { ...directoryHeaders(target.directory), 'Content-Type': 'application/octet-stream', 'If-Match': version },
    signal: target.signal,
    body,
  });
  if (response.status === 409) throw new FileEditorConflict();
  if (!response.ok) throw new Error('File save failed');
  const result = z.object({ version: versionSchema }).parse(await response.json());
  return { ...next, version: result.version };
}
