import fs from 'node:fs';
import { startRelayBridge } from './relay.mjs';
import { relayAddress } from '../src/lib/address.ts';
import { version } from '../package.json';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { useHttp1ForFetch } from '../../web/opencode-server/http1-fetch.mjs';

const [home, channel, keyPath] = process.argv.slice(2);
const folder = path.join(home, 'workspace');
let pluginKey = null;
let relay;
function publish(value) {
  fs.writeFileSync(channel + '.tmp', JSON.stringify(value), { mode: 0o600 });
  fs.renameSync(channel + '.tmp', channel);
}

try {
  if (keyPath) {
    try {
      pluginKey = fs.readFileSync(keyPath);
    } catch {
      // Protected storage may be unavailable on a locked device.
    } finally {
      fs.rmSync(keyPath, { force: true });
    }
  }
  fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
  const workspace = fs.realpathSync(folder);
  const tmp = path.join(home, 'tmp');
  fs.mkdirSync(tmp, { recursive: true, mode: 0o700 });
  // Resolve paths before loading OpenCode. Its global directories are captured during import.
  Object.assign(process.env, {
    HOME: home,
    LING_DATA_DIR: path.join(home, 'config', 'ling'),
    LING_PLUGIN_SECRETS_DIR: path.join(home, 'config', 'ling'),
    TMPDIR: tmp,
    XDG_CONFIG_HOME: path.join(home, 'config'),
    XDG_CACHE_HOME: path.join(home, 'cache'),
    XDG_DATA_HOME: path.join(home, 'data'),
    XDG_STATE_HOME: path.join(home, 'state'),
    OPENCODE_DISABLE_FILEWATCHER: '1',
    OPENCODE_DISABLE_FFF: '1',
    OPENCODE_DISABLE_PROJECT_CONFIG: '1',
    OPENCODE_DISABLE_CLAUDE_CODE: '1',
    OPENCODE_DISABLE_AUTOUPDATE: '1',
    OPENCODE_CONFIG_CONTENT: JSON.stringify({
      permissions: [
        { action: '*', resource: '*', effect: 'ask' },
        ...['bash', 'shell', 'external_directory'].map((action) => ({ action, resource: '*', effect: 'deny' })),
      ],
    }),
    OPENCODE_PHOTON_WASM_PATH: fileURLToPath(new URL('./assets/photon_rs_bg.wasm', import.meta.url)),
  });
  await useHttp1ForFetch();
  const { run } = await import('../../web/opencode-server/server.mjs');
  relay = await startRelayBridge(
    async (input) => {
      const { normalizePairingCandidate } = await import('../../ui/src/lib/connectionPayload.ts');
      const candidate = normalizePairingCandidate(input);
      if (candidate?.type !== 'relay' || !relayAddress(candidate)) throw new Error('Invalid relay');
      const { createRelayTunnelClient } = await import('../../web/server/lib/relay/tunnel-client.ts');
      return () =>
        createRelayTunnelClient({
          ...candidate,
          appVersion: version,
          platform: process.platform === 'android' ? 'android' : 'ios',
        });
    },
    async (req, res) => {
      const { serveSessionRequest } = await import('./session-services.mjs');
      serveSessionRequest(req, res);
    }
  );
  const { startAgentTools } = await import('./agent-tools.mjs');
  const connectTools = await startAgentTools(home, workspace);
  const { preparePhoneOpenCodePlugins, connectPhoneOpenCodePlugins } = await import('./opencode-plugins.mjs');
  await preparePhoneOpenCodePlugins(process.env.LING_DATA_DIR, pluginKey);
  pluginKey?.fill(0);
  pluginKey = null;
  await run({
    mode: 'embedded',
    version: __OPENCODE_SERVER_VERSION__,
    cors: [],
    hostname: '127.0.0.1',
    port: 0,
    onListen(url, password) {
      const authorization = 'Basic ' + Buffer.from('opencode:' + password).toString('base64');
      connectPhoneOpenCodePlugins(url, authorization, workspace);
      connectTools(url, authorization);
      publish({ url, workspace, relay, authorization });
    },
  });
} catch {
  relay?.stop();
  console.error('Ling embedded engine startup failed.');
  publish({ failed: true });
} finally {
  pluginKey?.fill(0);
  if (keyPath) {
    try { fs.rmSync(keyPath, { force: true }); } catch {}
  }
}
