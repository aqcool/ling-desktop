// 临时用户目录验证 Pi 配置与设置入口，开发服务器需已启动。
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { _electron } from "playwright-core";
import executablePath from "electron";
const home = await mkdtemp(join(tmpdir(), "ling-pi-mcp-"));
const agent = join(home, "agent");
const file = join(agent, "mcp.json");
const config = async () => JSON.parse(await readFile(file, "utf8"));
let app;
try {
  await mkdir(agent);
  const skill = join(agent, "skills", "pi-probe");
  await mkdir(skill, { recursive: true });
  await writeFile(
    join(skill, "SKILL.md"),
    "---\nname: pi-probe\ndescription: Example probe\n---\nRead docs.",
  );
  const external = join(home, "external", "pi-external");
  const linked = join(home, "pi-linked");
  for (const dir of [external, linked]) {
    await mkdir(dir, { recursive: true });
    await writeFile(
      join(dir, "SKILL.md"),
      "---\nname: " + basename(dir) + "\ndescription: External skill\n---\nRead docs.",
    );
  }
  await symlink(linked, join(agent, "skills", "pi-linked"), "dir");
  const settingsPath = join(agent, "settings.json");
  await writeFile(
    settingsPath,
    JSON.stringify({
      defaultThinkingLevel: "medium",
      skills: [external],
      packages: [resolve(import.meta.dirname, "../../../scripts/test/fixtures/pi-monitor")],
    }),
  );
  await mkdir(join(agent, "agents"));
  await writeFile(
    join(agent, "agents", "pi-scout.md"),
    "---\nname: pi-scout\ndescription: Inspect files\ntools: read, grep\n---\nInspect only.",
  );
  const legacy = join(home, ".ling", "cli", "config.json");
  await mkdir(join(home, ".ling", "cli"), { recursive: true });
  const original = JSON.stringify({ mcp: { servers: { legacy: { command: "legacy" } } } });
  await writeFile(legacy, original);
  const fixture = join(import.meta.dirname, "../../../scripts/test/fixtures/pi-mcp-stdio.cjs");
  await writeFile(file, JSON.stringify({ autoEnableCodemode: false, mcpServers: {} }));
  app = await _electron.launch({
    cwd: resolve(import.meta.dirname, ".."),
    executablePath,
    args: ["."],
    env: {
      ...process.env,
      HOME: home,
      USERPROFILE: home,
      PI_CODING_AGENT_DIR: agent,
      LING_DATA_BASE_DIR: home,
      LING_DESKTOP_HOME_DIR: home,
      LING_DESKTOP_USE_ELECTRON_DEFAULT_USER_DATA: "0",
      LING_DESKTOP_USER_DATA_DIR: join(home, "user"),
      LING_DESKTOP_SESSION_DATA_DIR: join(home, "session"),
      LING_DISABLE_FIXED_REMOTE_DEBUGGING_PORT: "1",
      ELECTRON_RENDERER_URL: "http://localhost:5174",
    },
  });
  const page = await app.firstWindow();
  page.setDefaultTimeout(12000);
  await page.getByTestId("plugin-store-sidebar-open").waitFor();
  const editor = page.locator("[contenteditable=true]:visible").first();
  await page.locator("[data-composer-action-menu] button:visible").first().click();
  await page.getByTestId("add-skills").click();
  await page.getByText("pi-probe", { exact: true }).first().click();
  await editor.locator('[data-mention-category="skills"]').waitFor();
  await editor.press(process.platform === "darwin" ? "Meta+a" : "Control+a");
  await editor.press("Backspace");
  for (const prefix of ["$", "/"]) {
    await editor.click();
    await page.keyboard.insertText(prefix + "pi-probe");
    await page
      .getByText(/Example probe/)
      .first()
      .click();
    const mention = editor.locator('[data-mention-category="skills"]');
    await mention.waitFor();
    assert.match(await mention.innerText(), /pi-probe/);
    await editor.press(process.platform === "darwin" ? "Meta+a" : "Control+a");
    await editor.press("Backspace");
    await mention.waitFor({ state: "detached" });
  }
  await page.getByTestId("plugin-store-sidebar-open").click();
  await page.getByTestId("pi-store-installed").click();
  await page.getByTestId("plugin-authorize").click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /启用|Enable/ })
    .last()
    .click();
  await page.getByTestId("plugin-authorize").waitFor({ state: "detached" });
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page.locator('[data-desktop-package][aria-checked="true"]').waitFor();
  await page.getByTestId("task-new-button").click();
  await editor.waitFor();
  // 用隔离窗口里的临时会话验证入口，不依赖真实模型账号。取 Vite 已加载的模块，避免创建另一份 store。
  await page.evaluate(async () => {
    const url = performance
      .getEntriesByType("resource")
      .find((entry) => new URL(entry.name).pathname.endsWith("/store/lingSessionStore.ts"))?.name;
    if (!url) throw new Error("Missing desktop session store");
    const store = (await import(url)).useLingSessionStore.getState();
    // 新建任务会新建草稿工作区，首个工作区仍是启动时的默认页。
    const workspace = Object.keys(store.workspaces).find((path) =>
      /[\\/]draft-[^\\/]+$/.test(path),
    );
    if (!workspace) throw new Error("Missing isolated workspace");
    store.setActiveTaskId(workspace, "ses_monitor_probe");
  });
  const monitor = page.getByTestId("pi-task-monitor");
  const panel = page.getByTestId("task-monitor-panel");
  const sidePane = page.getByTestId("side-pane-toggle");
  const sideLabel = await sidePane.getAttribute("aria-label");
  await monitor.click();
  await panel.waitFor();
  assert.equal(await monitor.getAttribute("aria-expanded"), "true");
  assert.equal(await panel.evaluate((el) => el.tagName), "ASIDE");
  await panel.getByText(/环境信息|Environment/).click();
  await panel
    .getByText(/来源|Sources/)
    .first()
    .waitFor();
  assert.equal(await monitor.getAttribute("aria-expanded"), "true");
  // 该临时 ID 在后台不存在，不能把订阅失败误报为无任务。
  await panel.getByRole("alert").waitFor();
  const job = panel.locator('[data-monitor-kind="plugin"]');
  await job.locator("summary").getByText("Build probe", { exact: true }).click();
  assert.match(await job.innerText(), /35%/);
  await job.getByRole("button", { name: /取消|Cancel/ }).click();
  await panel.getByText(/最近结束|Recently finished/i).click();
  await job.locator("summary").click();
  await job.getByRole("button", { name: /重试|Retry/ }).click();
  await job.waitFor({ state: "detached" });

  assert.equal(await sidePane.getAttribute("aria-label"), sideLabel);
  assert.equal(
    await page.getByText(/当前会话还没有子任务|No subtasks in this session yet/).count(),
    0,
  );
  await panel.press("Escape");
  await panel.waitFor({ state: "detached" });
  await monitor.click();
  await panel.waitFor();
  await monitor.click();
  await panel.waitFor({ state: "detached" });
  assert.equal(await monitor.getAttribute("aria-expanded"), "false");
  await page.keyboard.press(process.platform === "darwin" ? "Meta+," : "Control+,");
  const section = (id) => page.locator('[data-settings-section-nav="' + id + '"]');
  await section("skill").click();
  const skillRow = page.locator('[data-pi-skill="pi-probe"]');
  for (const enabled of [false, true]) {
    await skillRow.getByRole("switch").click();
    await skillRow.locator("[role=switch][aria-checked=" + enabled + "]:enabled").waitFor();
    const saved = JSON.parse(await readFile(settingsPath, "utf8"));
    assert.equal(saved.defaultThinkingLevel, "medium");
    assert.equal(
      saved.skills.some((rule) => rule.startsWith("-") && rule.endsWith("pi-probe/SKILL.md")),
      !enabled,
    );
  }
  const deleteButton = { name: /^(删除|Delete)$/ };
  const protectedRow = page.locator('[data-pi-skill="pi-external"]');
  await protectedRow.waitFor();
  assert.equal(await protectedRow.getByRole("button", deleteButton).count(), 0);
  for (const name of ["pi-linked", "pi-probe"]) {
    const row = page.locator('[data-pi-skill="' + name + '"]');
    await row.getByRole("button", deleteButton).click();
    await page.getByRole("button", deleteButton).last().click();
    await row.waitFor({ state: "detached" });
    await assert.rejects(readFile(join(agent, "skills", name, "SKILL.md")), { code: "ENOENT" });
  }
  assert.match(await readFile(join(linked, "SKILL.md"), "utf8"), /pi-linked/);
  await section("agentBehavior").click();
  await page.getByTestId("settings-total-tokens-reminder-switch").waitFor();
  assert.equal(await page.getByTestId("settings-agent-always-background-switch").count(), 0);
  for (const id of ["memory", "subagents"]) {
    await section(id).click();
    assert.equal(await section(id).count(), 1);
    assert.equal(
      await section(id).evaluate((e) => e.closest("[role=group]").getAttribute("aria-labelledby")),
      "settings-sidebar-group-extensions",
    );
  }
  await section("memory").click();
  const memorySwitch = page.getByTestId("settings-memory-switch");
  await memorySwitch.click();
  const input = page.getByTestId("pi-memory-text");
  await input.fill("Prefer concise answers");
  await page.getByTestId("pi-memory-add").click();
  await page.getByText("Prefer concise answers", { exact: true }).waitFor();
  await section("subagents").click();
  await section("memory").click();
  await page.getByText("Prefer concise answers", { exact: true }).waitFor();
  await page.getByTestId("pi-memory-delete").click();
  await page.getByTestId("pi-memory-confirm").click();
  await page.getByText("Prefer concise answers", { exact: true }).waitFor({ state: "detached" });
  await memorySwitch.click();
  await section("subagents").click();
  const scout = page.locator('[data-testid*="subagent-row"][data-testid*="pi-scout"]');
  await scout.waitFor();
  await scout.getByRole("switch").click();
  await scout.locator("[role=switch][aria-checked=false]:enabled").waitFor();
  assert.equal(
    JSON.parse(await readFile(join(agent, "desktop-agents.json"), "utf8")).disabledAgentIds.length,
    1,
  );
  await section("commands").click();
  const add = () =>
    page
      .getByRole("button", { name: /新建|添加|New|Add|Create/i })
      .first()
      .click();
  await add();
  await page.locator("form input[type=text]").first().fill("review");
  await page.locator("form textarea").last().fill("review $1");
  await page.locator("form button[type=submit]").click();
  await page.getByText("/review", { exact: true }).first().waitFor();
  const template = join(agent, "prompts", "review.md");
  assert.match(await readFile(template, "utf8"), /review \$1/);
  const commandRow = page
    .locator('[role="button"]')
    .filter({ has: page.getByText("/review", { exact: true }) })
    .last();
  await commandRow.getByRole("switch").click();
  await commandRow.locator("[role=switch][aria-checked=false]:enabled").waitFor();
  await commandRow.getByText("/review").click();
  await page.locator("form textarea").last().fill("updated $ARGUMENTS");
  await page.locator("form button[type=submit]").click();
  await commandRow.waitFor();
  assert.match(await readFile(template + ".disabled", "utf8"), /updated \$ARGUMENTS/);
  await commandRow.getByRole("switch").click();
  await commandRow.locator("[role=switch][aria-checked=true]:enabled").waitFor();
  assert.match(await readFile(template, "utf8"), /updated \$ARGUMENTS/);
  const remove = async () => {
    await page
      .getByRole("button", { name: /^(删除|Delete)$/ })
      .first()
      .click();
    await page
      .getByRole("button", { name: /^(删除|Delete)$/ })
      .last()
      .click();
  };
  await commandRow.getByText("/review").click();
  await remove();
  await page.locator("form textarea").waitFor({ state: "detached" });
  await assert.rejects(readFile(template), { code: "ENOENT" });
  await section("hooks").click();
  await add();
  await page.locator("#command").fill("echo probe");
  await page.getByRole("button", { name: /^(保存|Save)$/ }).click();
  await page.getByText("echo probe", { exact: true }).first().waitFor();
  const hooks = async () =>
    JSON.parse(await readFile(join(agent, "desktop-hooks.json"), "utf8")).hooks;
  assert.equal((await hooks())[0].event, "tool_call");
  await page.getByTestId("hooks-settings-section").getByRole("switch").click();
  await page
    .locator('[data-testid="hooks-settings-section"] [role=switch][aria-checked=false]')
    .waitFor();
  await section("commands").click();
  assert.equal((await hooks())[0].enabled, false);
  await section("hooks").click();
  await page.getByText("echo probe", { exact: true }).click();
  await page.locator("#command").fill("echo edited");
  await page.getByRole("button", { name: /^(保存|Save)$/ }).click();
  await page.getByText("echo edited", { exact: true }).click();
  assert.equal((await hooks())[0].enabled, false);
  await remove();
  await page.locator("#command").waitFor({ state: "detached" });
  assert.deepEqual(await hooks(), []);
  await writeFile(join(agent, "desktop-hooks.json"), "{bad");
  await section("commands").click();
  await section("hooks").click();
  await page.getByTestId("hooks-settings-section").locator(".text-destructive").first().waitFor();
  assert.equal(await readFile(join(agent, "desktop-hooks.json"), "utf8"), "{bad");
  await section("mcp").click();
  const control = (id) => page.getByTestId("pi-mcp-" + id);
  await control("add").click();
  await control("name").fill("probe");
  await control("command").fill(process.execPath);
  await control("args").fill(JSON.stringify([fixture]));
  await control("save").click();
  await control("edit-probe").waitFor();
  assert.equal((await config()).mcpServers.probe.command, process.execPath);
  assert.equal(await control("edit-legacy").count(), 0);
  await control("test-probe").click();
  await control("notice")
    .filter({ hasText: /probe.*1/ })
    .waitFor();
  await section("memory").click();
  await section("mcp").click();
  await control("edit-probe").click();
  await control("command").fill("example");
  await control("save").click();
  await control("toggle-probe").click();
  await page.locator('[data-testid="pi-mcp-toggle-probe"][aria-checked="false"]').waitFor();
  assert.equal((await config()).mcpServers.probe.enabled, false);
  assert.equal((await config()).mcpServers.probe.command, "example");
  await control("delete-probe").click();
  await control("confirm-delete").click();
  await control("edit-probe").waitFor({ state: "detached" });
  assert.deepEqual(await config(), { autoEnableCodemode: false, mcpServers: {} });
  assert.equal(await readFile(legacy, "utf8"), original);
  await control("add").click();
  await control("name").fill("http-probe");
  await control("transport").selectOption("http");
  await control("url").fill("https://example.invalid/mcp");
  await control("save").click();
  await control("edit-http-probe").waitFor();
  assert.equal((await config()).mcpServers["http-probe"].url, "https://example.invalid/mcp");
  await writeFile(file, "{bad");
  await control("toggle-http-probe").click();
  await control("error").waitFor();
  assert.equal(await readFile(file, "utf8"), "{bad");
} finally {
  await app?.close();
  await rm(home, { recursive: true, force: true });
}
