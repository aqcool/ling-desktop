import type { FileEditorChange, FileEditorDocument, FileEditorSnapshot } from '@ling/sdk';
import { bridgeBytes, serviceBytes } from '../../../ui/src/lib/opencode/guest-transfer';

type BinaryDocument = Extract<FileEditorDocument, { encoding: 'binary' }>;
export type EditorFrameDocument =
  | Exclude<FileEditorDocument, BinaryDocument>
  | (Omit<BinaryDocument, 'bytes'> & { base64: string });
export type EditorFrameSnapshot = { version: string } & ({ content: string } | { base64: string });
export type EditorFrameInput = { document: EditorFrameDocument; saveRequest?: string };
export type EditorFrameEvent =
  | { type: 'ready' | 'save' | 'unsupported' | 'disconnected' }
  | { type: 'change'; change: FileEditorChange }
  | { type: 'snapshot'; requestId: string; snapshot: EditorFrameSnapshot }
  | { type: 'snapshot-error'; requestId: string };

export function decodeEditorDocument(document: EditorFrameDocument): FileEditorDocument {
  if (document.encoding === 'text') return document;
  const { base64, ...rest } = document;
  return { ...rest, bytes: serviceBytes(base64) };
}

export function encodeEditorSnapshot(snapshot: FileEditorSnapshot): EditorFrameSnapshot {
  return 'bytes' in snapshot ? { version: snapshot.version, base64: bridgeBytes(snapshot.bytes) } : snapshot;
}

export function decodeEditorSnapshot(snapshot: EditorFrameSnapshot): FileEditorSnapshot {
  return 'base64' in snapshot ? { version: snapshot.version, bytes: serviceBytes(snapshot.base64) } : snapshot;
}
