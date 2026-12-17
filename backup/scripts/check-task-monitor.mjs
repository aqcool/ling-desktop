// 用真实扩展进程注册表验证任务的注册、作用域、命令路由和撤回。
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { selectSlotEntries } from "../packages/ui/src/extension-slots/domain/slotSelectors.ts";
import { ExtensionRegistry } from "../apps/desktop/src/extension-host/registry.ts";
import {
  resolvePluginManifest,
  extensionDeclarationsSchema,
  slotItemPatchSchema,
  contributionSnapshotSchema,
  commandInvocationSchema,
  taskMonitorScopeKey,
} from "../packages/shared/src/extension-host/index.ts";

const root = new URL("./test/fixtures/pi-monitor/", import.meta.url);
const pkg = JSON.parse(await readFile(new URL("package.json", root), "utf8"));
const { entry, declaration } = resolvePluginManifest(
  {
    pluginId: "probe",
    name: pkg.name,
    dataPath: fileURLToPath(root),
    rootPath: fileURLToPath(root),
  },
  { status: "ok", manifest: pkg.ling.desktop },
);
assert.equal(entry.slotItems[0]?.slot, "task.monitor");
const sessionId = "ses_monitor_probe";
const workspace = { workspacePath: "/probe", workspaceIdentity: "workspace-a" };
const scope = { kind: "session", workspace, sessionId };
const key = taskMonitorScopeKey(workspace, sessionId);
let report;
const registry = new ExtensionRegistry(
  7,
  {
    subscribe(_pluginId, capability, _input, listener) {
      assert.equal(capability, "workbench.onDidChange");
      report = () =>
        listener({ sessions: [{ sessionId, workspace, isDraft: false, focused: true }] });
      report();
      return { dispose() {} };
    },
  },
  { async closePlugin() {} },
  assert.fail,
);
const active = new Promise((resolve, reject) => {
  registry.onMessage((msg) => {
    if (msg.kind !== "snapshot") return;
    const state = msg.extensions[0];
    if (state?.state === "active") resolve();
    if (state?.state === "failed") reject(new Error(state.reason));
  });
});
await registry.setDeclarations(extensionDeclarationsSchema.parse({ plugins: [declaration] }));
await active;
const values = () => contributionSnapshotSchema.parse(registry.snapshot()).values["probe/jobs"];
const [job] = values()[key].tasks;
assert.equal(job.progress, 35);
const current = (target = scope, gen = 7) =>
  selectSlotEntries(
    {
      snapshot: registry.snapshot(),
      table: { plugins: [entry] },
      status: { state: "running", gen },
    },
    "task.monitor",
    target,
  ).flatMap((item) => item.value.tasks ?? []);
assert.deepEqual(current(), [job]);
assert.deepEqual(current({ ...scope, sessionId: "other" }), []);
assert.deepEqual(
  current({ ...scope, workspace: { ...workspace, workspaceIdentity: "workspace-b" } }),
  [],
);
assert.deepEqual(current(scope, 8), []);
assert.equal(values()[taskMonitorScopeKey(workspace, "other")], undefined);
assert.equal(
  values()[taskMonitorScopeKey({ ...workspace, workspaceIdentity: "workspace-b" }, sessionId)],
  undefined,
);
for (const tasks of [[job, job], [{ ...job, progress: 101 }], [{ ...job, action: "retry" }]]) {
  assert.equal(slotItemPatchSchema.safeParse({ tasks }).success, false);
}
const control = (action, gen = 7, target = scope) =>
  registry.executeCommand(
    commandInvocationSchema.parse({
      commandId: "probe/control",
      scope: target,
      monitorAction: { gen, taskId: job.id, action },
    }),
  );
await assert.rejects(control("cancel", 6), { code: "conflict" });
await assert.rejects(control("cancel", 7, { ...scope, sessionId: "other" }), { code: "conflict" });
await control("cancel");
assert.equal(values()[key].tasks[0].status, "cancelled");
await assert.rejects(control("cancel"), { code: "conflict" });
await control("retry");
assert.equal(values(), undefined);
report();
assert.deepEqual(current(), [job]);
await registry.setDeclarations({ plugins: [] });
assert.equal(values(), undefined);
assert.deepEqual(current(), []);
assert.deepEqual(registry.snapshot().extensions, []);
