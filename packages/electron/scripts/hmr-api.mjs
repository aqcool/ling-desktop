import { devComputer } from './computer-hmr.mjs';
const { LING_HMR_COMPUTER_ID: id, LING_HMR_COMPUTER_KEY: key, LING_HMR_DESKTOP_CLIENT_TOKEN: desktopClientToken } = process.env;
delete process.env.LING_HMR_COMPUTER_KEY;
delete process.env.LING_HMR_DESKTOP_CLIENT_TOKEN;
const { startWebUiServer } = await import('../../web/server/index.js');
await startWebUiServer({ port: Number(process.env.LING_PORT), desktopClientToken, desktopComputer: devComputer(id, key) });
