import { GUEST_SERVICE_BYTES_MAX, type GuestServiceRequest } from '@ling/sdk';
import {
  decodeServiceTransfer,
  encodeServiceTransfer,
  serviceTransferRequestHeadSchema,
  serviceTransferResponseHeadSchema,
} from '@ling/sdk/schemas';

// Expo DOM serializes props and callbacks as JSON. Keep binary values out of that envelope.
export function bridgeBytes(bytes: Uint8Array) {
  if (bytes.byteLength > GUEST_SERVICE_BYTES_MAX) throw new Error('File too large');
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}

export function serviceBytes(encoded: string) {
  if (typeof encoded !== 'string' || encoded.length > 4 * Math.ceil(GUEST_SERVICE_BYTES_MAX / 3))
    throw new Error('File too large');
  const binary = atob(encoded);
  if (binary.length > GUEST_SERVICE_BYTES_MAX) throw new Error('File too large');
  return Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
}

export function serviceBody({ bytes, ...request }: GuestServiceRequest) {
  const head = serviceTransferRequestHeadSchema.parse({ ...request, bytes: bytes ? true : undefined });
  if (bytes && bytes.byteLength > GUEST_SERVICE_BYTES_MAX) throw new Error('File too large');
  const parts = encodeServiceTransfer(head, bytes);
  const frame = new Uint8Array(parts.reduce((size, p) => size + p.length, 0));
  let start = 0;
  for (const part of parts) {
    frame.set(part, start);
    start += part.byteLength;
  }
  return frame.buffer;
}

export function serviceReply(input: ArrayBuffer, binary: boolean) {
  const frame = decodeServiceTransfer(new Uint8Array(input));
  if (!frame || frame.bytes.byteLength > GUEST_SERVICE_BYTES_MAX) throw new Error('Invalid reply');
  const { status } = serviceTransferResponseHeadSchema.parse(frame.head);
  return binary
    ? { status, base64: bridgeBytes(frame.bytes) }
    : { status, body: new TextDecoder().decode(frame.bytes) };
}
