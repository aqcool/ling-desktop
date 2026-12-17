// 使用临时 Pi 配置，走真实包管理器、Window Host 与扩展静态表，不读写开发者的安装清单。
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { cp, mkdtemp, mkdir, rm, writeFile, readFile, realpath, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { appSettingsPatchSchema, piSandboxSettingsSchema } from "@ling/shared";
import { builtinDesktopPlugins, validateExtensionManifest } from "@ling/shared/extension-host";
import { createPiPackagesService } from "../packages/services/src/pi-packages/piPackagesService.ts";
import { createWindowHostExtensions } from "../packages/services/src/extensions/windowHostExtensions.ts";

import { isBuiltinPluginEnabled } from "../packages/services/src/extensions/builtinPlugins.ts";
import { createBrowserControlMainBridge } from "../apps/desktop/src/host/browserControlMainBridge.ts";

import { createMcpSyncService } from "../packages/services/src/mcp-sync/mcpSyncService.ts";
const sandbox = { enabled: true, readOnly: true };
const unknownSettings = { ...sandbox, allowedDomains: ["api.example.org"] };
assert.deepEqual(piSandboxSettingsSchema.parse(unknownSettings), sandbox);
assert.equal(appSettingsPatchSchema.safeParse({ piSandbox: unknownSettings }).success, false);
assert.equal(appSettingsPatchSchema.safeParse({ piSandbox: sandbox }).success, true);

const secrets = new Map();
const credentials = {
  load: async (k) => secrets.get(k) ?? null,
  save: async (k, v) => secrets.set(k, v),
  delete: async (k) => secrets.delete(k),
};
const root = await mkdtemp(join(tmpdir(), "ling-desktop-extension-"));
const source = join(root, "example");
const agentDir = join(root, "agent");
process.env.PI_CODING_AGENT_DIR = agentDir;
const packages = createPiPackagesService({ agentDir });
const install = () => packages.installPackage({ source, scope: "user" });
let table;
let host;
function start() {
  host = createWindowHostExtensions({
    piPackages: packages,
    credentials,
    mcp: createMcpSyncService(),
    dataDir: join(root, "desktop"),
    postToMain() {},
  });
  host.service.onDynamicContributions()((message) => {
    if (message.kind === "static") table = message.table;
  });
  host.announceReady();
}
try {
  const fetchOriginal = globalThis.fetch;
  try {
    globalThis.fetch = async (url) => {
      const request = new URL(url);
      assert.equal(request.origin, "https://pi.dev");
      assert.deepEqual(Object.fromEntries(request.searchParams), {
        name: "a & b",
        type: "theme",
        sort: "recent",
        page: "2",
      });
      return new Response(`<span class="packages-count">51-51 / 51 (of 900)</span>
        <article data-package-card="true" data-package-name="@demo/night" data-package-types="skill theme">
          <p class="packages-desc">Dark &amp; light</p>
          <a href="https://github.com/example/issues?package-version=1.0.0">report</a>
        </article>`);
    };
    const catalog = await packages.searchGallery({
      query: "a & b",
      type: "theme",
      sort: "recent",
      page: 2,
    });
    assert.equal(catalog.total, 51);
    assert.equal(catalog.hasMore, false);
    assert.equal(catalog.packages[0].source, "npm:@demo/night");
    assert.equal(catalog.packages[0].description, "Dark & light");
    assert.equal(catalog.packages[0].version, "1.0.0");
    const objects = [
      ["z", "pi-extension", 50, "2025-03-01"],
      ["a", "extension", 5, "2025-04-01"],
      ["b", "skills", 100, "2025-01-01"],
      ["../unsafe", "extension", 150, "2025-07-01"],
    ].map(([name, keyword, monthly, date]) => ({
      package: { name, keywords: [keyword], date },
      downloads: { monthly },
    }));
    globalThis.fetch = async (url) => {
      const request = new URL(url);
      if (request.hostname === "pi.dev") return new Response("", { status: 403 });
      assert.equal(request.searchParams.get("text"), "keywords:pi-package extension");
      return Response.json({ objects });
    };
    for (const [sort, expected] of [
      ["downloads", "za"],
      ["recent", "az"],
      ["name", "az"],
    ]) {
      const result = await packages.searchGallery({ type: "extension", sort });
      assert.equal(result.source, "npm");
      assert.equal(result.packages.map((p) => p.name).join(""), expected);
    }
    await assert.rejects(packages.searchGallery({ page: 2 }));
  } finally {
    globalThis.fetch = fetchOriginal;
  }
  await mkdir(agentDir);
  await cp(new URL("../examples/pi-desktop", import.meta.url), source, { recursive: true });
  const firstInstall = await install();
  assert.equal(firstInstall.success, true);
  assert.equal(firstInstall.installedSource, firstInstall.packages[0].source);
  const installed = { source: firstInstall.installedSource, scope: "user" };
  await writeFile(join(source, "README.md"), "Clock");
  await writeFile(join(source, "README.zh-CN.md"), "时钟");
  assert.equal((await packages.readReadme(installed, "zh-CN")).markdown, "时钟");
  assert.equal((await packages.readReadme(installed, "en")).markdown, "Clock");
  await rm(join(source, "README.zh-CN.md"));
  await symlink(join(agentDir, "settings.json"), join(source, "README.zh-CN.md"));
  assert.equal((await packages.readReadme(installed, "zh-CN")).markdown, "Clock");
  await rm(join(source, "README.zh-CN.md"));
  assert.equal(await packages.readReadme({ source, scope: "project" }, "en"), null);
  await writeFile(join(root, "README.md"), "Outside package");
  assert.equal(await packages.readReadme({ source: root, scope: "user" }, "en"), null);
  const originalFetch = globalThis.fetch;
  try {
    const requests = [];
    globalThis.fetch = async (url) => {
      requests.push(url);
      return requests.length === 1 ? new Response(null, { status: 404 }) : new Response("Guide");
    };
    const gallery = { name: "@example/clock", version: "1.0.2" };
    const baseUrl = "https://cdn.jsdelivr.net/npm/@example/clock@1.0.2/";
    assert.equal(await packages.readReadme({ ...gallery, version: "latest" }, "en"), null);
    assert.deepEqual(await packages.readReadme(gallery, "zh-CN"), { markdown: "Guide", baseUrl });
    assert.deepEqual(requests, [baseUrl + "README.zh-CN.md", baseUrl + "README.md"]);
    globalThis.fetch = async () => new Response(new Uint8Array(1024 * 1024 + 1));
    assert.equal(await packages.readReadme(gallery, "en"), null);
    globalThis.fetch = async () => {
      throw new Error("offline");
    };
    assert.equal(await packages.readReadme(gallery, "en"), null);
  } finally {
    globalThis.fetch = originalFetch;
  }
  const settingsFile = join(agentDir, "settings.json");
  const original = JSON.parse(await readFile(settingsFile, "utf8"));
  const filtered = { source: firstInstall.installedSource, extensions: ["pi.js"], skills: [] };
  await writeFile(settingsFile, JSON.stringify({ ...original, packages: [filtered] }));
  const toggle = (enabled) =>
    packages.setPackageEnabled({ source: filtered.source, scope: "user", enabled });
  await toggle(false);
  await toggle(false);
  assert.deepEqual(JSON.parse(await readFile(settingsFile, "utf8")).packages, [
    { source: filtered.source, autoload: false },
  ]);
  await toggle(true);
  assert.deepEqual(JSON.parse(await readFile(settingsFile, "utf8")).packages, [filtered]);
  await writeFile(settingsFile, JSON.stringify(original));
  start();
  await host.service.reload();
  assert.equal(table.plugins.length, 0);
  const builtin = (id) => table.builtinPlugins.find((item) => item.pluginId === id);
  const browser = "builtin-browser-control";
  const expectedBuiltins = [
    "builtin-pi-permissions",
    "builtin-pi-sandbox",
    browser,
    "builtin-web-search",
  ];
  assert.deepEqual(
    table.builtinPlugins.map((p) => p.pluginId),
    expectedBuiltins,
  );
  for (const plugin of builtinDesktopPlugins) {
    assert.equal(validateExtensionManifest(plugin.extension).status, "ok");
    assert.equal(validateExtensionManifest(plugin.extension, "1.9.0").status, "incompatible");
    const current = builtin(plugin.pluginId);
    assert.equal(current.enabled, true);
    await assert.rejects(
      host.service.setDesktopPackageEnabled({
        ...current,
        fingerprint: "0".repeat(64),
        enabled: false,
      }),
    );
  }
  await assert.rejects(
    host.service.setDesktopPackageEnabled({
      ...builtin(browser),
      pluginId: "builtin-unknown",
      enabled: false,
    }),
  );
  const searchId = "builtin-web-search";
  await host.service.setDesktopPackageEnabled({ ...builtin(searchId), enabled: false });
  assert.equal(builtin(searchId).enabled, false);
  await host.service.setDesktopPackageEnabled({ ...builtin(browser), enabled: false });
  assert.equal(builtin(browser).enabled, false);
  const enabled = (id) => isBuiltinPluginEnabled(join(root, "desktop"), id);
  for (const permissionId of ["builtin-pi-permissions", "builtin-pi-sandbox"]) {
    assert.equal(builtin(permissionId).enabled, true);
    await host.service.setDesktopPackageEnabled({ ...builtin(permissionId), enabled: false });
    assert.equal(await enabled(permissionId), false);
    const marker = join(root, "desktop", "disabled", permissionId);
    await writeFile(marker, "");
    assert.equal(await enabled(permissionId), true);
    await host.service.setDesktopPackageEnabled({ ...builtin(permissionId), enabled: true });
    assert.equal(await enabled(permissionId), true);
  }
  const forwarded = [];
  const bridge = createBrowserControlMainBridge({
    enabled: () => enabled(browser),
    getBackendIdentity: () => ({ id: "probe", generation: 1 }),
    postToMain({ requestId, command }) {
      forwarded.push(command.method);
      void bridge.handleResult({ requestId, result: { ok: true, elapsedMs: 0 } });
    },
  });
  assert.deepEqual(await bridge.list(), []);
  const scope = { sessionId: "probe", controlScopeId: "probe" };
  assert.equal((await bridge.execute({ ...scope, command: { method: "openScope" } })).ok, false);
  assert.equal((await bridge.execute({ ...scope, command: { method: "closeSession" } })).ok, true);
  assert.deepEqual(forwarded, ["closeSession"]);

  const [pkg] = table.desktopPackages;
  assert.equal(pkg.enabled, false);
  assert.equal(table.desktopPackages.length, 1);
  // 旧进程授权不可自动提升。只有仍匹配登记摘要的旧包装命令可以被撤回。
  const sha = (value) => createHash("sha256").update(value).digest("hex");
  const oldFingerprint = "0".repeat(64);
  await mkdir(join(root, "desktop", "enabled"), { recursive: true });
  await writeFile(join(root, "desktop", "enabled", pkg.pluginId), oldFingerprint);
  const legacy = { command: "/usr/bin/env", args: ["-i", "node", "pi-sandbox.cjs", "--mcp"] };
  const receipt = {
    pluginId: pkg.pluginId,
    fingerprint: oldFingerprint,
    digest: sha(JSON.stringify(legacy)),
  };
  await writeFile(
    join(root, "desktop", "managed-mcp.json"),
    JSON.stringify([
      ["legacy", receipt],
      ["edited", receipt],
    ]),
  );
  const mcpPath = join(agentDir, "mcp.json");
  const servers = async () => JSON.parse(await readFile(mcpPath, "utf8")).mcpServers;
  await writeFile(mcpPath, JSON.stringify({ mcpServers: { legacy, edited: { command: "user" } } }));
  await host.service.reload();
  assert.equal(table.desktopPackages[0].problem, "changed");
  assert.equal(table.plugins.length, 0);
  assert.deepEqual(await servers(), { edited: { command: "user" } });
  await assert.rejects(
    host.service.setDesktopPackageEnabled({
      pluginId: pkg.pluginId,
      fingerprint: oldFingerprint,
      enabled: true,
    }),
  );
  const setEnabled = (enabled) =>
    host.service.setDesktopPackageEnabled({
      pluginId: pkg.pluginId,
      fingerprint: pkg.fingerprint,
      enabled,
    });
  await setEnabled(true);
  assert.deepEqual(table.plugins[0].slotItems.map((i) => i.slot).sort(), [
    "nav.primary",
    "settings.page",
  ]);
  host.dispose();
  start();
  await host.service.reload();
  assert.equal(builtin(browser).enabled, false);
  assert.equal(builtin(searchId).enabled, false);
  await host.service.setDesktopPackageEnabled({ ...builtin(searchId), enabled: true });
  assert.equal(builtin(searchId).enabled, true);
  await host.service.setDesktopPackageEnabled({ ...builtin(browser), enabled: true });
  assert.equal(builtin(browser).enabled, true);
  assert.equal((await bridge.list()).length, 1);
  assert.equal(table.plugins.length, 1);
  await setEnabled(false);
  assert.equal(table.plugins.length, 0);
  assert.equal((await packages.listInstalled()).packages[0].enabled, false);
  assert.equal(table.desktopPackages[0].approved, true);
  await setEnabled(true);
  assert.equal((await packages.listInstalled()).packages[0].enabled, true);
  const removed = new Promise((resolve) => {
    const sub = host.service.onDynamicContributions()((msg) => {
      if (msg.kind === "static" && msg.table.desktopPackages?.length === 0) {
        sub.dispose();
        resolve();
      }
    });
  });
  assert.equal((await packages.removePackage({ source, scope: "user" })).success, true);
  await removed;
  assert.equal(table.plugins.length, 0);
  assert.equal((await install()).success, true);
  await host.service.reload();
  assert.equal(table.desktopPackages[0].enabled, false);
  await setEnabled(true);
  assert.equal((await packages.removePackage({ source: pkg.source, scope: "user" })).success, true);
  await host.service.reload();
  assert.equal(table.desktopPackages.length, 0);
  assert.equal((await install()).success, true);
  await host.service.reload();
  assert.equal(table.desktopPackages[0].enabled, false);
  await setEnabled(true);
  const manifestPath = join(source, "package.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  manifest.version = "2.0.0";
  await writeFile(manifestPath, JSON.stringify(manifest));
  assert.equal((await packages.updatePackage({ source })).success, true);
  await host.service.reload();
  assert.equal(table.plugins.length, 0);
  await assert.rejects(setEnabled(true));
  const desktop = manifest.ling.desktop;
  desktop.extension.engines.ling = "^1.9.0";
  await writeFile(manifestPath, JSON.stringify(manifest));
  await host.service.reload();
  assert.equal(table.desktopPackages[0].problem, "incompatible");
  assert.equal(table.plugins.length, 0);
  desktop.extension.engines.ling = "^2.0.0";
  delete desktop.extension.contributes.views[1].scope;
  await writeFile(manifestPath, JSON.stringify(manifest));
  await host.service.reload();
  const choice = table.desktopPackages[0];
  await host.service.setDesktopPackageEnabled({
    pluginId: choice.pluginId,
    fingerprint: choice.fingerprint,
    enabled: true,
  });
  assert.deepEqual(
    table.plugins[0].slotItems.map((item) => item.slot),
    ["nav.primary"],
  );
  desktop.isolation = "shared";
  await writeFile(manifestPath, JSON.stringify(manifest));
  await host.service.reload();
  assert.equal(table.desktopPackages[0].problem, "invalid");
  delete desktop.isolation;
  desktop.extension.main = "../outside.mjs";
  await writeFile(manifestPath, JSON.stringify(manifest));
  await host.service.reload();
  assert.equal(table.desktopPackages[0].problem, "invalid");
  assert.equal(table.plugins.length, 0);
  manifest.ling = {
    requires: { commands: ["ling-unavailable-binary"] },
    mcpServers: { ops: { command: "node", args: ["server.mjs"] } },
    settings: [
      { key: "token", label: "Token", type: "secret" },
      { key: "count", label: "Count", type: "number", min: 1, max: 10 },
    ],
  };
  const republish = async () => {
    await writeFile(manifestPath, JSON.stringify(manifest));
    await host.service.refreshDesktopPackages();
    return table.desktopPackages[0];
  };
  for (const [field, value] of Object.entries({
    isolation: "process",
    allowedDomains: ["api.example.org"],
    webSearchSettings: true,
  })) {
    manifest.ling[field] = value;
    assert.equal((await republish()).problem, "invalid");
    delete manifest.ling[field];
  }
  const blocked = await republish();
  const ref = ({ pluginId, fingerprint }) => ({ pluginId, fingerprint });
  await assert.rejects(host.service.setDesktopPackageEnabled({ ...ref(blocked), enabled: true }));
  manifest.ling.requires.commands = ["node"];
  const valid = await republish();
  const key = ref(valid);
  assert.equal(valid.dependencies[0].ok, true);
  const initial = await host.service.getPackageSettings(key);
  await assert.rejects(
    host.service.savePackageSettings({ ...key, revision: initial.revision, values: { count: 12 } }),
  );
  const saved = await host.service.savePackageSettings({
    ...key,
    revision: initial.revision,
    values: { count: 3, token: "test-value" },
  });
  assert.equal(saved.values.count, 3);
  assert.deepEqual(saved.secrets, ["token"]);
  assert.ok(!JSON.stringify(saved).includes("test-value"));
  await assert.rejects(
    host.service.savePackageSettings({ ...key, revision: initial.revision, values: { count: 1 } }),
  );
  await writeFile(mcpPath, JSON.stringify({ mcpServers: { ops: { command: "user" } } }));
  await host.service.setDesktopPackageEnabled({ ...key, enabled: true });
  assert.equal((await servers()).ops.command, "user");
  assert.equal(table.desktopPackages[0].servers[0].conflict, true);
  assert.equal(table.desktopPackages[0].servers[0].registered, false);
  await assert.rejects(host.service.clearPackageData(key.pluginId));
  await assert.rejects(host.service.clearPackageData("../example"));
  await writeFile(
    join(source, "server.mjs"),
    `
  import {createInterface} from "node:readline";
  for await(const line of createInterface({input:process.stdin})){
    const {id,method,params}=JSON.parse(line);
    if(id===undefined)continue;
    const result=method==="initialize"?{
      protocolVersion:params.protocolVersion,capabilities:{tools:{}},serverInfo:{name:"fixture",version:"1.0.0"}
    }:{tools:[{name:"hello",description:"fixture",inputSchema:{type:"object",properties:{}}}]};
    process.stdout.write(JSON.stringify({jsonrpc:"2.0",id,result})+"\\n");
  }`,
  );
  await host.service.setDesktopPackageEnabled({ ...key, enabled: false });
  await writeFile(mcpPath, JSON.stringify({ mcpServers: { personal: { command: "user" } } }));
  await host.service.setDesktopPackageEnabled({ ...key, enabled: true });
  assert.deepEqual((await servers()).ops, {
    command: "node",
    args: ["server.mjs"],
    cwd: await realpath(source),
  });
  assert.equal(table.desktopPackages[0].servers[0].registered, true);
  assert.deepEqual(
    await createMcpSyncService().testPiMcp({ scope: "user" }, "ops", (await servers()).ops),
    [{ name: "hello", description: "fixture" }],
  );
  await writeFile(mcpPath, JSON.stringify({ mcpServers: { personal: { command: "user" } } }));
  await host.service.refreshDesktopPackages();
  assert.equal((await servers()).ops, undefined);
  await host.service.setDesktopPackageEnabled({ ...key, enabled: false });
  await host.service.setDesktopPackageEnabled({ ...key, enabled: true });
  assert.equal((await servers()).ops.command, "node");
  // 更新后旧入口、托管配置及重试凭证都要失效，个人服务保持原样。
  manifest.version = "2.0.1";
  const upgrade = await republish();
  assert.equal(upgrade.problem, "changed");
  assert.equal(upgrade.enabled, false);
  await assert.rejects(host.service.setDesktopPackageEnabled({ ...key, enabled: true }));
  await assert.rejects(host.service.retryDesktopPackage(key));
  assert.deepEqual(await servers(), { personal: { command: "user" } });
  const updated = ref(upgrade);
  await host.service.setDesktopPackageEnabled({ ...updated, enabled: true });
  assert.equal((await servers()).ops.command, "node");
  await host.service.setDesktopPackageEnabled({ ...updated, enabled: false });
  assert.deepEqual(await servers(), { personal: { command: "user" } });
  await host.service.setDesktopPackageEnabled({ ...updated, enabled: true });
  assert.deepEqual((await servers()).ops, {
    command: "node",
    args: ["server.mjs"],
    cwd: await realpath(source),
  });
  await writeFile(mcpPath, JSON.stringify({ mcpServers: { ops: { command: "edited" } } }));
  await host.service.setDesktopPackageEnabled({ ...updated, enabled: false });
  assert.equal((await servers()).ops.command, "edited");
  await host.service.setDesktopPackageEnabled({ ...updated, enabled: true });
  assert.equal((await servers()).ops.command, "edited");
  manifest.ling.settings[0].type = "text";
  const changed = await republish();
  await assert.rejects(host.service.getPackageSettings(updated));
  assert.equal((await host.service.getPackageSettings(ref(changed))).values.token, undefined);
  assert.equal(changed.enabled, false);
  delete manifest.ling;
  await writeFile(manifestPath, JSON.stringify(manifest));
  await host.service.reload();
  assert.equal(table.desktopPackages.length, 0);
  assert.equal((await packages.removePackage({ source, scope: "user" })).success, true);
  await host.service.reload();
  assert.equal(table.plugins.length, 0);
  assert.equal(secrets.size, 1);
  await host.service.clearPackageData(key.pluginId);
  assert.equal(secrets.size, 0);
  assert.equal(JSON.parse(await readFile(manifestPath, "utf8")).version, manifest.version);
} finally {
  host?.dispose();
  await rm(root, { recursive: true, force: true });
}
