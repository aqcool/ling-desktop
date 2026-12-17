// 与 pnpm dev:desktop 共用本机 Vite，测试只操作临时 Electron profile 和 Pi 用户目录。
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { DatabaseSync } from "node:sqlite";
import { createServer } from "node:http";
import { once } from "node:events";
import assert from "node:assert/strict";
import { writeFile, readFile, readdir, mkdir, mkdtemp, rm } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { _electron } from "playwright-core";
import executablePath from "electron";
import { watchTooltipWarnings } from "./watch-tooltip-warnings.mjs";

const cwd = resolve(import.meta.dirname, "..");
const home = await mkdtemp(join(tmpdir(), "ling-ui-"));
const agent = join(home, ".pi/agent");
let authorized = false;
const retryProbe = process.argv.includes("--retry");
const gitProbe = process.argv.includes("--monitor-git");
// 让本地模型逐步写入，直到监控栏显示最新 Git 数据才允许继续本轮。
const writes = ["one\ntwo\n", "one\ntwo\nthree\n"];
const steps = gitProbe ? [...writes, null].map(() => Promise.withResolvers()) : [];
let attempts = 0;
const server = createServer(async (req, res) => {
  authorized = req.headers.authorization === "Bearer fixture-only";
  req.resume();
  const index = attempts++;
  if (retryProbe && index === 0) return req.socket.destroy();
  if (steps[index]) await steps[index].promise;
  const content = gitProbe && writes[index];
  const call = {
    index: 0,
    id: "write_" + index,
    type: "function",
    function: { name: "write", arguments: JSON.stringify({ path: "probe.txt", content }) },
  };
  res.writeHead(200, { "Content-Type": "text/event-stream" });
  for (const choice of [
    {
      delta: {
        role: "assistant",
        ...(content ? { tool_calls: [call] } : { content: "draft-index-ok" }),
      },
      finish_reason: null,
    },
    { delta: {}, finish_reason: content ? "tool_calls" : "stop" },
  ]) {
    const chunk = {
      id: "fixture",
      object: "chat.completion.chunk",
      created: 1,
      model: "deepseek-flash",
      choices: [{ index: 0, ...choice }],
    };
    res.write(`data: ${JSON.stringify(chunk)}\n\n`);
  }
  res.end("data: [DONE]\n\n");
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
let app;
try {
  await mkdir(agent, { recursive: true });
  if (retryProbe)
    await writeFile(
      join(agent, "settings.json"),
      JSON.stringify({
        retry: { maxRetries: 1, baseDelayMs: 3000, provider: { maxRetries: 0 } },
      }),
    );
  const base = join(home, ".ling/v2");
  await mkdir(base, { recursive: true });
  if (process.argv.includes("--pi-only")) {
    await writeFile(
      join(agent, "models.json"),
      JSON.stringify({
        providers: { deepseek: { baseUrl: `http://127.0.0.1:${server.address().port}/v1` } },
      }),
    );
    await writeFile(
      join(agent, "auth.json"),
      JSON.stringify({ deepseek: { type: "api_key", key: "fixture-only" } }),
    );
  } else
    await writeFile(
      join(base, "provider_config.json"),
      JSON.stringify({
        schemaVersion: 1,
        config: {
          providerOrder: ["deepseek"],
          providerConfigRules: {
            providerRules: [
              {
                providerId: "deepseek",
                templateId: "deepseek",
                providerName: "DeepSeek",
                config: {
                  group: "standard-personal",
                  api: {
                    type: "openai-chat-completions",
                    baseUrl: `http://127.0.0.1:${server.address().port}/v1`,
                  },
                  access: { type: "api-key", apiKey: "fixture-only" },
                  personalModelIds: [],
                  modelOrder: ["deepseek-flash"],
                },
              },
            ],
          },
          modelConfigRules: { providerModelRules: [], manualProviderModelRules: [] },
        },
      }),
    );
  const remoteDocker = process.argv.includes("--remote-docker");
  const dockerHost = remoteDocker
    ? (
        await promisify(execFile)("docker", [
          "context",
          "inspect",
          "--format",
          "{{.Endpoints.docker.Host}}",
        ])
      ).stdout.trim()
    : undefined;
  if (remoteDocker) assert.match(dockerHost, /^(unix|npipe):/, "使用本机 Docker 上下文");
  await mkdir(join(home, ".ssh"), { recursive: true });
  await writeFile(
    join(home, ".ssh/config"),
    "Host ling-ui-fixture\n  HostName dev.example.invalid\n  User fixture\n  Port 2222\n",
  );
  app = await _electron.launch({
    cwd,
    executablePath,
    args: ["."],
    env: {
      ...process.env,
      ...(dockerHost ? { DOCKER_HOST: dockerHost } : {}),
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
  const assertNoTooltipWarnings = watchTooltipWarnings(page);
  page.setDefaultTimeout(12000);
  const logs = join(base, "logs");
  const readLogs = async () => {
    const files = (await readdir(logs)).filter((name) => name.endsWith(".log"));
    return (await Promise.all(files.map((name) => readFile(join(logs, name), "utf8")))).join("\n");
  };
  async function waitForDraft(projectId) {
    for (let i = 0; i < 150; i++) {
      // 旧工作区也可能重复预热，只按总次数会把首条消息发到上一个项目。
      const ready = (await readLogs())
        .split("\n")
        .some(
          (line) =>
            line.includes("draft session 预热就绪") && (!projectId || line.includes(projectId)),
        );
      if (ready) return;
      await delay(100);
    }
    throw new Error("未收到预热成功事件");
  }
  await page.getByTestId("task-new-button").waitFor();
  await waitForDraft();
  const startup = await readLogs();
  assert.ok(!startup.includes("[desktop-context-prompt]"), "仍在读取提示词远程配置");
  assert.ok(startup.includes("--stdio"), "没有找到 Pi 启动参数");
  assert.equal(
    startup.includes("--surface"),
    process.env.LING_DESKTOP_CONTEXT_PROMPT_ENABLED?.trim() === "1",
    "桌面提示词应仅在本机显式开启时启用",
  );
  const host = page.getByTestId("ssh-host-input");
  await page.getByTestId("task-settings-button").click();
  await page.locator('[data-settings-section-nav="remoteDevices"]').click();
  const ssh = page.getByTestId("settings-add-ssh");
  await ssh.waitFor();
  assert.ok(
    (await ssh.boundingBox()).y <
      (await page.getByTestId("hide-project-device-names").boundingBox()).y,
  );
  await page.getByTestId("settings-add-docker").waitFor();
  assert.equal(
    await page.getByTestId("settings-add-wsl").count(),
    Number(process.platform === "win32"),
  );
  await ssh.click();
  await host.waitFor();
  assert.equal(await page.getByTestId("remote-kind-ssh").count(), 0);
  await host.fill("draft.example.invalid");
  const importConfig = page.getByTestId("remote-ssh-config-import");
  await importConfig.click();
  const search = page.getByTestId("ssh-config-search");
  await search.waitFor();
  await page.keyboard.press("Escape");
  await search.waitFor({ state: "hidden" });
  assert.equal(await host.inputValue(), "draft.example.invalid");
  await page.getByTestId("ssh-password-input").fill("fixture-only");
  await importConfig.click();
  await search.fill("ling-ui-fixture");
  await page.getByText("ling-ui-fixture", { exact: true }).waitFor();
  await search.press("Enter");
  await search.waitFor({ state: "hidden" });
  await page.waitForFunction(
    () => document.activeElement?.getAttribute("data-testid") === "ssh-password-input",
  );
  assert.equal(await host.inputValue(), "dev.example.invalid");
  assert.equal(await page.getByTestId("ssh-username-input").inputValue(), "fixture");
  assert.equal(await page.getByTestId("ssh-port-input").inputValue(), "2222");
  assert.equal(await page.getByTestId("ssh-password-input").inputValue(), "");
  await page.getByTestId("ssh-auth-method").click();
  await page.getByTestId("ssh-auth-private-key").click();
  await page.getByTestId("ssh-private-key-input").waitFor();
  await page.keyboard.press("Escape");
  await host.waitFor({ state: "hidden" });
  await page.getByTestId("settings-back-button").click();
  await page.getByTestId("virtual-project-add").click({ force: true });
  await page.getByTestId("virtual-project-device").click();
  for (const kind of ["ssh", "docker", ...(process.platform === "win32" ? ["wsl"] : [])]) {
    await page.getByTestId("project-add-" + kind).waitFor();
  }
  await page.getByTestId("project-add-ssh").click();
  await host.waitFor();
  assert.equal(await page.getByTestId("remote-kind-ssh").count(), 0);
  assert.equal(
    await page.locator('[data-settings-section-nav="remoteDevices"]:visible').count(),
    0,
  );
  await page.keyboard.press("Escape");
  await page.getByTestId("virtual-project-name").fill("draft-index-fixture");
  await page.getByTestId("virtual-project-save").click();
  await page.getByTestId("virtual-project-name").waitFor({ state: "hidden" });
  const db = new DatabaseSync(join(base, "tasks-index.sqlite"), { readOnly: true });
  try {
    const project = db
      .prepare("SELECT project_id FROM projects WHERE name=?")
      .get("draft-index-fixture");
    await waitForDraft(project.project_id);
    for (const table of ["tasks", "session_creation_commands"]) {
      assert.equal(db.prepare(`SELECT count(*) AS n FROM ${table}`).get().n, 0, table);
    }
    assert.doesNotMatch(await readLogs(), /读取 task index meta_json 非法/);
    const repo = join(home, ".ling", "workspace", project.project_id);
    if (gitProbe) {
      const git = (...args) => promisify(execFile)("git", args, { cwd: repo });
      await git("init", "-q");
      await writeFile(join(repo, "staged.txt"), "old\n");
      await git("add", "staged.txt");
      await rm(join(repo, "staged.txt"));
    }
    const editor = page.locator("[contenteditable=true]:visible").first();
    await editor.click();
    await page.keyboard.insertText("draft-index-probe");
    await editor.press("Enter");
    if (gitProbe) {
      const toggle = page.getByTestId("pi-task-monitor");
      const panel = page.getByTestId("task-monitor-panel");
      const stats = panel.getByRole("button").filter({ has: page.locator(".text-diff-added") });
      const check = async (added) => {
        await stats.getByText("+" + added, { exact: true }).waitFor();
        await stats.getByText("−1", { exact: true }).waitFor();
      };
      await toggle.click();
      await check(1);
      for (const [index, content] of writes.entries()) {
        steps[index].resolve();
        await check(index + 3);
        assert.equal(await readFile(join(repo, "probe.txt"), "utf8"), content);
      }
      await toggle.click();
      await panel.waitFor({ state: "hidden" });
      await rm(join(repo, "probe.txt"));
      await toggle.click();
      await check(1);
      await toggle.click();
      steps.at(-1).resolve();
    }
    if (retryProbe) {
      await page.getByTestId("pi-task-monitor").click();
      const panel = page.getByTestId("task-monitor-panel");
      await panel.locator('[data-orb-shape="breathing"]').waitFor();
      const label = await panel
        .locator('[data-monitor-kind="primary"] [role="status"]')
        .innerText();
      assert.match(label, /1\/1/);
      await page.locator("[data-ling-chat-loading-slot]").getByText(label).first().waitFor();
      await panel.locator('[data-orb-shape="complete"]').waitFor();
      await page.getByText(label).first().waitFor({ state: "hidden" });
      assert.equal(attempts, 2);
      await page.getByTestId("pi-task-monitor").click();
    }
    await page.getByText("draft-index-ok", { exact: true }).first().waitFor({ timeout: 15000 });
    assert.ok(authorized, "Pi 未使用隔离目录的凭据");
    assert.equal(
      JSON.parse(await readFile(join(agent, "models.json"), "utf8")).providers.deepseek.baseUrl,
      `http://127.0.0.1:${server.address().port}/v1`,
    );
    const rows = db
      .prepare("SELECT task_id, cli_created_at, project_id, provider FROM tasks")
      .all();
    assert.equal(rows.length, 1);
    assert.ok(rows[0].cli_created_at > 0);
    assert.equal(rows[0].project_id, project.project_id);
    assert.equal(rows[0].provider, "pi");
    const receipts = db.prepare("SELECT session_id FROM session_creation_commands").all();
    assert.deepEqual(
      receipts.map((r) => r.session_id),
      [rows[0].task_id],
    );
    await page.getByTestId("task-settings-button").click();
    await page.locator('[data-settings-section-nav="modelProvider"]').click();
    await page.getByTestId("model-provider-add-provider-button").waitFor();
    assert.equal(await page.getByTestId("model-provider-environment").count(), 0);
    await page.getByTestId("model-provider-add-provider-button").click();
    const method = (id) => page.getByTestId("model-provider-auth-" + id);
    const template = (id) => page.getByTestId("model-provider-template-item-" + id);
    const back = page.getByTestId("model-provider-template-back-button");
    const search = page.getByTestId("model-provider-template-picker").getByRole("searchbox");
    await method("radius").waitFor();
    assert.equal(await template("google").count(), 0);
    await method("api-key").focus();
    await page.keyboard.press("ArrowUp");
    assert.ok(await method("oauth").evaluate((el) => el === document.activeElement));
    await page.keyboard.press("Enter");
    await template("google-ai-ultra").waitFor();
    assert.equal(await template("google").count(), 0);
    assert.equal(await template("custom").count(), 0);
    const entries = page.locator('[data-testid^="model-provider-template-item-"]');
    assert.deepEqual(
      await entries.evaluateAll((rows) => rows.slice(0, 2).map((r) => r.dataset.testid)),
      ["model-provider-template-item-radius", "model-provider-template-item-openrouter"],
    );
    await search.fill("google-ai-ultra");
    assert.equal(await entries.count(), 1);
    await search.press("ArrowDown");
    assert.ok(await template("google-ai-ultra").evaluate((el) => el === document.activeElement));
    await page.keyboard.press("Escape");
    await method("radius").click();
    await page.getByTestId("pi-auth-radius").getByTestId("pi-login").waitFor();
    assert.equal(await page.getByTestId("model-provider-api-key-input").count(), 0);
    await page.getByTestId("model-provider-add-provider-button").click();
    await method("api-key").click();
    await template("google").waitFor();
    await template("typesafe").waitFor();
    await template("custom").waitFor();
    assert.equal(await template("openai-codex").count(), 0);
    assert.match(await template("deepseek").innerText(), /已配置|Configured/);
    await back.click();
    await method("api-key").click();
    assert.equal(await search.inputValue(), "");
    await search.fill("groq");
    await search.press("Enter");
    const key = page.getByTestId("model-provider-api-key-input").last();
    await key.fill("groq-fixture-only");
    await key.blur();
    await page.waitForFunction(
      () => !document.activeElement?.matches('[data-testid="model-provider-api-key-input"]'),
    );
    for (let i = 0; i < 100; i++) {
      const auth = JSON.parse(await readFile(join(agent, "auth.json"), "utf8"));
      if (auth.groq?.key === "groq-fixture-only") break;
      await delay(50);
    }
    assert.equal(
      JSON.parse(await readFile(join(agent, "auth.json"), "utf8")).groq?.key,
      "groq-fixture-only",
    );
    assert.ok(!(await readFile(join(agent, "models.json"), "utf8")).includes("groq-fixture-only"));
    assert.equal(
      JSON.parse(await readFile(join(agent, "models.json"), "utf8")).providers.groq,
      undefined,
    );
    const waitForMask = () =>
      page.waitForFunction(
        () =>
          Array.from(document.querySelectorAll('[data-testid="model-provider-api-key-input"]')).at(
            -1,
          )?.value === "••••••••",
        undefined,
        { timeout: 5000 },
      );
    await waitForMask();
    await key.focus();
    await key.press("End");
    await page.keyboard.insertText("groq-replaced-fixture");
    await key.blur();
    await waitForMask();
    assert.equal(
      JSON.parse(await readFile(join(agent, "auth.json"), "utf8")).groq?.key,
      "groq-replaced-fixture",
    );
    await page.getByTestId("model-provider-add-model-button").last().click();
    await page.locator("[data-model-advanced-trigger]").click();
    assert.equal(await page.locator("[data-model-reasoning-level-map-editor]").count(), 0);
    await page.keyboard.press("Escape");
    for (const id of ["openai-codex", "github-copilot"]) {
      await page.getByTestId("model-provider-add-provider-button").click();
      await method("oauth").click();
      await template(id).click();
      const box = page.getByTestId("pi-auth-" + id);
      await box.getByTestId("pi-login").click();
      await box
        .getByTestId(id === "openai-codex" ? "pi-select" : "pi-text")
        .waitFor({ timeout: 5000 });
      if (id === "openai-codex")
        assert.equal(await page.getByTestId("model-provider-api-key-input").count(), 0);
      await box.getByTestId("pi-cancel").click();
      await box.getByTestId("pi-login").waitFor();
      assert.equal(JSON.parse(await readFile(join(agent, "auth.json"), "utf8"))[id], undefined);
    }
    await page.getByTestId("model-provider-add-provider-button").click();
    await method("oauth").click();
    await template("anthropic").click();
    const account = page.getByTestId("pi-auth-anthropic");
    await account.getByTestId("pi-login").waitFor();
    assert.equal(await page.getByTestId("model-provider-api-key-input").count(), 0);
    await account.getByTestId("pi-login").click();
    await account.getByTestId("pi-select").getByRole("button").last().click();
    await account.getByTestId("pi-manual_code").waitFor();
    await account.getByTestId("pi-cancel").click();
    await account.getByTestId("pi-login").waitFor();
    const authPath = join(agent, "auth.json");
    const saved = JSON.parse(await readFile(authPath, "utf8"));
    await writeFile(
      authPath,
      JSON.stringify({
        ...saved,
        anthropic: {
          type: "oauth",
          access: "fixture-session",
          refresh: "fixture-rotation",
          expires: Date.now() + 3600000,
        },
      }),
    );
    await account.getByTestId("pi-logout").waitFor();
    assert.equal(await page.getByTestId("model-provider-api-key-input").count(), 0);
    await account.getByTestId("pi-logout").click();
    await account.getByTestId("pi-login").waitFor();
    await page.getByTestId("model-provider-add-provider-button").click();
    await method("api-key").click();
    await template("anthropic").click();
    await page.getByTestId("model-provider-api-key-input").waitFor();
    assert.equal(await account.count(), 0);
    const anthropicRow = page
      .locator('[data-testid^="model-provider-nav-item-"]')
      .filter({ hasText: "Anthropic" });
    assert.equal(await anthropicRow.count(), 1);
    await anthropicRow.click();
    await account.getByTestId("pi-login").waitFor();
    assert.deepEqual(JSON.parse(await readFile(authPath, "utf8")), saved);
    await key.fill("anthropic-fixture-key");
    await key.blur();
    await waitForMask();
    assert.ok(await account.getByTestId("pi-login").isDisabled());
    await key.fill("");
    await key.blur();
    await page.waitForFunction(() =>
      document.querySelector('[data-testid="pi-login"]')?.matches(":enabled"),
    );
    for (let i = 0; i < 100; i++) {
      if (!JSON.parse(await readFile(authPath, "utf8")).anthropic) break;
      await delay(50);
    }
    assert.deepEqual(JSON.parse(await readFile(authPath, "utf8")), saved);
    assert.doesNotMatch(await readLogs(), /fixture-session|fixture-rotation|anthropic-fixture-key/);
    if (remoteDocker) {
      const { checkRemotePi } = await import("./check-remote-pi.mjs");
      await checkRemotePi(page, authPath, waitForDraft);
    }
    assertNoTooltipWarnings();
  } finally {
    db.close();
  }
} finally {
  for (const step of steps) step.resolve();
  server.close();
  await app?.close();
  await rm(home, { recursive: true, force: true });
}
