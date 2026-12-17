// 在独立用户目录验证外观偏好与真实输入框的动效，不发送模型请求。
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { _electron } from "playwright-core";
import executablePath from "electron";

const home = await mkdtemp(join(tmpdir(), "ling-glow-"));
let app;
try {
  // 工作树能力由 Pi 握手提供。隔离模型只用于启动，不发送消息。
  const agent = join(home, "agent");
  await mkdir(agent);
  await writeFile(
    join(agent, "models.json"),
    JSON.stringify({
      providers: { deepseek: { baseUrl: "http://127.0.0.1:1/v1" } },
    }),
  );
  await writeFile(
    join(agent, "auth.json"),
    JSON.stringify({
      deepseek: { type: "api_key", key: "fixture-only" },
    }),
  );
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
  const composer = page
    .locator(".chat-composer-input-surface [data-ai-chat-composer]:visible")
    .first();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const openAppearance = async () => {
    await composer.waitFor();
    await page.keyboard.press(process.platform === "darwin" ? "Meta+," : "Control+,");
    await page.locator('[data-settings-section-nav="appearance"]').click();
  };
  const setGlow = async (enabled) => {
    await openAppearance();
    const toggle = page.getByTestId("composer-glow-switch");
    await toggle.waitFor();
    assert.equal(await toggle.getAttribute("aria-checked"), String(!enabled));
    await toggle.click();
    await page.getByTestId("settings-back-button").click();
    await composer.waitFor();
  };
  await composer.waitFor();
  const frame = await composer.evaluate((el) => {
    const outer = getComputedStyle(el.closest(".chat-composer-input-surface"), "::before");
    return {
      innerRadius: getComputedStyle(el).borderRadius,
      outerRadius: outer.borderRadius,
      inset: outer.inset,
      pointerEvents: outer.pointerEvents,
    };
  });
  assert.deepEqual(frame, {
    innerRadius: "20px",
    outerRadius: "25px",
    inset: "-5px",
    pointerEvents: "none",
  });
  const editor = composer.locator('[contenteditable="true"]').first();
  await editor.click();
  assert.ok(await editor.evaluate((el) => el === document.activeElement));
  const height = (await composer.boundingBox()).height;
  assert.ok(height >= 82 && height <= 86);
  await page.keyboard.insertText("one\ntwo\nthree");
  assert.ok((await composer.boundingBox()).height > height);
  await editor.fill("");
  const device = page.getByTestId("composer-device-trigger");
  const project = page.getByTestId("composer-workspace-trigger");
  const branch = page.getByTestId("composer-git-settings");
  assert.equal(await branch.count(), 0);
  await editor.fill("unsent draft");
  await device.click();
  await page.getByTestId("composer-remote-connection").click();
  const remoteKind = page.getByTestId("remote-kind-ssh");
  await remoteKind.waitFor();
  await page.keyboard.press("Escape");
  await remoteKind.waitFor({ state: "hidden" });
  assert.equal(await editor.innerText(), "unsent draft");
  await editor.fill("");
  await device.click();
  await page.getByRole("menuitemcheckbox", { checked: true }).click();
  await page.getByTestId("composer-project-menu").waitFor();
  await page.keyboard.press("Escape");
  await page.getByTestId("composer-project-menu").waitFor({ state: "hidden" });
  await project.click();
  await page.getByTestId("composer-create-project").click();
  const repo = join(home, "ling-desktop");
  await mkdir(repo);
  const git = (...args) => promisify(execFile)("git", args, { cwd: repo });
  await git("init", "-b", "master");
  await git(
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=test@example.invalid",
    "commit",
    "--allow-empty",
    "-m",
    "fixture",
  );
  await app.evaluate(({ dialog }, path) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [path] });
  }, repo);
  await page.getByTestId("virtual-project-browse").click();
  await page.getByTestId("virtual-project-root-row").waitFor();
  await page.getByTestId("virtual-project-name").fill("ling-desktop");
  await page.getByTestId("virtual-project-save").click();
  await page.getByTestId("project-folder-trust-confirm").click();
  await branch.getByText("master", { exact: true }).waitFor();
  assert.equal(await project.innerText(), "ling-desktop");
  const [d, p, b, input] = await Promise.all(
    [device, project, branch, composer].map((el) => el.boundingBox()),
  );
  assert.ok(d.x < p.x && p.x < b.x && d.y === p.y && p.y === b.y);
  assert.ok(input.y - d.y >= 28 && input.y - d.y <= 40);
  await branch.click();
  const menu = page.locator('[data-slot="popover-content"]').filter({ hasText: "ling-desktop" });
  await menu.locator('[data-branch-current="true"]').waitFor();
  assert.equal(await menu.getAttribute("data-side"), "top");
  assert.equal(await menu.getByRole("combobox").count(), 0);
  const worktree = page.getByTestId("composer-worktree-toggle");
  await worktree.click();
  const picker = page.locator("[data-worktree-branch-picker]");
  await picker.waitFor();
  assert.ok(await picker.evaluate((el) => el === document.activeElement));
  for (let i = 0; i < 6; i++) await git("branch", "fixture-" + i);
  await picker.click();
  await page.getByText("fixture-4", { exact: true }).click();
  await picker.filter({ hasText: "fixture-4" }).click();
  await worktree.click();
  await branch.getByText("master", { exact: true }).waitFor();
  assert.equal(await branch.getAttribute("aria-expanded"), "false");
  assert.equal((await git("branch", "--show-current")).stdout.trim(), "master");
  assert.equal((await git("worktree", "list")).stdout.trim().split("\n").length, 1);
  await branch.click();
  const searchBranch = menu.getByRole("combobox");
  await searchBranch.fill("fixture-3");
  await menu.getByText("fixture-3", { exact: true }).waitFor();
  assert.equal(await menu.locator("[data-slot=command-item]").count(), 1);
  await searchBranch.press("Enter");
  await branch.getByText("fixture-3", { exact: true }).waitFor();
  assert.equal((await git("branch", "--show-current")).stdout.trim(), "fixture-3");
  // 隔离目录无任务，输入框不创建绘制上下文。用外观页的同一组件检查运行态。
  assert.equal(await page.locator("form [data-composer-beam] canvas").count(), 0);
  await setGlow(false);
  await page.reload();
  await setGlow(true);
  await openAppearance();
  const beam = page.getByTestId("composer-beam-preview").locator("[data-composer-beam]");
  await beam.waitFor();
  await page.waitForFunction(
    () => document.querySelector("[data-composer-beam]")?.dataset.renderer,
  );
  assert.equal(await beam.evaluate((el) => getComputedStyle(el).pointerEvents), "none");
  const palette = page.getByTestId("composer-palette-neon");
  await palette.click();
  assert.equal(await beam.getAttribute("data-palette"), "neon");
  const speed = page.getByTestId("composer-speed");
  const thickness = page.getByTestId("composer-thickness");
  const sidebarSpeed = page.getByTestId("sidebar-speed");
  const sweep = page.locator("[data-task-effect-option=sweep] [data-task-effect]");
  assert.equal(await sweep.getAttribute("data-palette"), "neon");
  await page.getByTestId("sidebar-palette-aurora").click();
  assert.equal(await sweep.getAttribute("data-palette"), "aurora");
  assert.equal(await beam.getAttribute("data-palette"), "neon");
  await sidebarSpeed.press("End");
  assert.equal(
    await sweep
      .locator(".task-light")
      .first()
      .evaluate((el) => getComputedStyle(el).animationDuration),
    "1.4s",
  );
  await speed.press("End");
  await thickness.press("Home");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await beam.waitFor({ state: "hidden" });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await beam.waitFor();
  const orb = page.getByTestId("task-progress-orb-switch");
  assert.equal(await orb.getAttribute("aria-checked"), "true");
  await orb.click();
  assert.equal(await orb.getAttribute("aria-checked"), "false");
  const toggle = page.getByTestId("sidebar-task-effect-switch");
  const option = (style) => page.locator('[data-task-effect-option="' + style + '"]');
  const animation = (style) =>
    option(style)
      .locator("[data-task-effect] .task-light")
      .first()
      .evaluate((el) => getComputedStyle(el).animationName);
  assert.equal(await toggle.getAttribute("aria-checked"), "true");
  assert.equal(await option("sweep").getAttribute("aria-pressed"), "true");
  for (const style of ["sweep", "inner", "outer"]) {
    await option(style).click();
    assert.equal(await option(style).getAttribute("aria-pressed"), "true");
    assert.notEqual(await animation(style), "none");
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(await animation("outer"), "none");
  assert.equal(await option("outer").locator("[data-waiting]").count(), 1);
  await toggle.click();
  assert.equal(await page.getByTestId("composer-glow-switch").getAttribute("aria-checked"), "true");
  await page.getByTestId("settings-back-button").click();
  await page.reload();
  await openAppearance();
  assert.equal(await toggle.getAttribute("aria-checked"), "false");
  assert.equal(await palette.getAttribute("aria-pressed"), "true");
  assert.equal(await speed.inputValue(), "200");
  assert.equal(await thickness.inputValue(), "25");
  assert.equal(await orb.getAttribute("aria-checked"), "false");
  await orb.click();
  assert.equal(await orb.getAttribute("aria-checked"), "true");
  assert.equal(await option("outer").getAttribute("aria-pressed"), "true");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  assert.equal(await option("outer").locator("[data-task-effect]").count(), 0);
  await toggle.click();
  assert.notEqual(await animation("outer"), "none");
  assert.equal(await sidebarSpeed.inputValue(), "200");
  assert.equal(await sweep.getAttribute("data-palette"), "aurora");
} finally {
  await app?.close();
  await rm(home, { recursive: true, force: true });
}
