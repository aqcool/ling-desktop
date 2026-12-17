import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { promisify } from "node:util";

const run = promisify(execFile);
const docker = async (...args) => (await run("docker", args)).stdout.trim();

// 由 check-draft-index.mjs --pi-only --remote-docker 调用。
// 容器完全断网且不预置任何模型配置/凭据，远端 Pi 必须经本机客户端模型中继完成推理。
export async function checkRemotePi(page, authPath, waitForDraft) {
  const name = "ling-pi-" + randomUUID();
  const id = await docker(
    "run",
    "-d",
    "--pull=never",
    "--network",
    "none",
    "--name",
    name,
    "debian:bookworm-slim",
    "sleep",
    "600",
  );
  const shell = (command) => docker("exec", id, "sh", "-ec", command);
  const byId = (value) => page.getByTestId(value);
  const button = (text) => page.getByRole("button", { name: text });
  try {
    // 远端容器不写入任何 auth.json / models.json，也不启动容器内模型服务。
    await shell("mkdir -p /root/work");
    await byId("settings-back-button").click();
    // 已有任务的工作区不能随项目创建切换，先进入未提交草稿。
    await byId("task-new-button").click();
    await page.getByText("draft-index-ok", { exact: true }).first().waitFor({ state: "hidden" });
    await byId("virtual-project-add").click({ force: true });
    await byId("virtual-project-device").click();
    await byId("project-add-docker").click();
    await button(/^(手动输入容器|Enter a container manually)$/i).click();
    await byId("docker-container-input").fill(name);
    await button(/^(添加并连接|Add and connect)$/i).click();
    await button(/^(安装并继续|Install and continue)$/i).click();
    await byId("confirm-dialog-confirm").click({ timeout: 90000 });
    const directory = byId("virtual-project-directory-browser");
    await directory.getByText("work", { exact: true }).click();
    await page.waitForFunction(
      () =>
        document.querySelector('[data-testid="virtual-project-directory-browser"] input')?.value ===
        "/root/work",
    );
    await byId("directory-browser-confirm").click();
    await byId("virtual-project-name").fill(name);
    await byId("virtual-project-save").click();
    await byId("project-folder-trust-confirm").click();
    // 项目创建完成前旧编辑器仍可见，需等目标远端工作区的草稿预热就绪后再输入。
    await byId("virtual-project-save").waitFor({ state: "hidden" });
    await waitForDraft("/root/work");
    await byId("chat-model-select-trigger")
      .filter({ hasText: /DeepSeek/i })
      .waitFor();
    const editor = page.locator("[contenteditable=true]:visible").first();
    await editor.waitFor({ state: "visible", timeout: 30000 });
    await editor.click();
    await page.keyboard.insertText("remote-pi-check");
    await editor.getByText("remote-pi-check", { exact: true }).waitFor();
    await editor.press("Enter");
    // 响应必须来自本机模拟模型服务（通过客户端中继），且容器内始终没有凭据文件。
    await page.getByText("draft-index-ok", { exact: true }).first().waitFor({ timeout: 30000 });
    assert.equal(await shell("test ! -e /root/.pi/agent/auth.json && echo clean"), "clean");
    await byId("task-settings-button").click();
    await page.locator('[data-settings-section-nav="modelProvider"]').click();
    const local = page
      .locator('[data-testid^="model-provider-nav-item-"]')
      .filter({ hasText: "DeepSeek" });
    await local.click();
    assert.equal(await byId("model-provider-environment").count(), 0);
    await page
      .getByTitle(/^(测试模型|Test model)$/)
      .first()
      .click();
    await page.locator('[data-provider-detail-feedback-state="success"]').waitFor();
    const key = byId("model-provider-api-key-input").last();
    await key.fill("local-only-fixture");
    await key.blur();
    await page.waitForFunction(() =>
      document.querySelector('[data-testid="model-provider-api-key-input"]')?.value.startsWith("•"),
    );
    assert.equal(JSON.parse(await readFile(authPath, "utf8")).deepseek.key, "local-only-fixture");
    assert.equal(await shell("test ! -e /root/.pi/agent/auth.json && echo clean"), "clean");
    await docker("stop", "--time", "1", id);
    await local.click();
    assert.ok(await key.isEditable());
    await page.locator('[data-settings-section-nav="remoteDevices"]').click();
    await page.locator("[data-source-server-device-list]").waitFor();
    await byId("settings-new-connection").click();
    await byId("settings-add-ssh").click();
    await byId("ssh-host-input").waitFor();
    assert.equal(await byId("remote-kind-ssh").count(), 0);
    await page.keyboard.press("Escape");
    await page.locator("[data-source-server-device-list]").waitFor();
  } finally {
    await docker("rm", "-f", id);
  }
}
