import { createInterface } from 'node:readline';
import { ActionEffect, CuaDriver } from '@trycua/cua-driver';

const driver = CuaDriver.create({ embedded: true });
const input = createInterface({ input: process.stdin });
input.on('close', () => process.exit(0));
const requests = new Map();
input.on('line', async (line) => {
  const { id, name, args } = JSON.parse(line);
  if (name === 'cancel') return requests.get(id)?.abort();
  const controller = new AbortController();
  requests.set(id, controller);
  try {
    const result = await driver.callTool(name, JSON.stringify(args), { signal: controller.signal });
    const { text, errorCode, isError, images, structuredJson, degraded } = result;
    const data = structuredJson && ['check_permissions', 'list_windows', 'list_apps'].includes(name)
      ? JSON.parse(structuredJson) : undefined;
    const effect = result.action && ActionEffect[result.action.effect];
    process.stdout.write(JSON.stringify({ id, text, data, errorCode, isError, degraded, effect, image: images[0] }) + '\n');
  } catch {
    process.stdout.write(JSON.stringify({ id, isError: true, errorCode: 'driver_failed' }) + '\n');
  } finally {
    requests.delete(id);
  }
});
