import { expect, test } from 'bun:test';
import { decodeServiceTransfer } from '@ling/sdk/schemas';
import { bridgeBytes, serviceBody, serviceBytes, serviceReply } from './guest-transfer';

test('guest binary data survives JSON and uses the SDK octet-stream frame', () => {
  const bytes = new Uint8Array([0, 255, 128, 0]);
  const frame = serviceBody({ method: 'POST', path: '/files', bytes: serviceBytes(bridgeBytes(bytes)) });
  const parsed = decodeServiceTransfer(new Uint8Array(frame));
  expect(parsed?.head).toEqual({ method: 'POST', path: '/files', bytes: true });
  expect(parsed?.bytes).toEqual(bytes);
  expect(() => serviceBody({ method: 'GET', path: '/files', bytes })).toThrow();
  expect(() => serviceReply(frame, true)).toThrow();
});
