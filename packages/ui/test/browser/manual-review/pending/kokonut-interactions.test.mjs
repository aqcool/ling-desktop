// 注册表交互必须产生可观察的状态变化，不能按文件名或图标数量验收。
import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright-core";
import { build, preview } from "vite";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
const root = fileURLToPath(new URL("../../../../../../", import.meta.url));
const out = join(root, "apps/desktop/.e2e-artifacts/kokonut-interactions");
test("Kokonut desktop interactions", async () => {
  await mkdir(out, { recursive: true });
  await writeFile(
    join(out, "index.html"),
    '<!doctype html><meta name="viewport" content="width=device-width"><div id="root"></div><script type="module" src="/fixture.tsx"></script>',
  );
  await build({
    root: out,
    configFile: false,
    logLevel: "warn",
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        "@": join(root, "packages/ui/src"),
        "/fixture.tsx": join(import.meta.dirname, "kokonut-interactions.fixture.tsx"),
      },
    },
    build: { minify: false, chunkSizeWarningLimit: 10000 },
  });
  const server = await preview({
    root: out,
    configFile: false,
    preview: { host: "127.0.0.1", port: 0 },
  });
  const browser = await chromium.launch(
    process.env.CHROME_EXECUTABLE_PATH
      ? { executablePath: process.env.CHROME_EXECUTABLE_PATH }
      : { channel: "chrome" },
  );
  try {
    for (const width of [1100, 390]) {
      const page = await browser.newPage({
        viewport: { width, height: 870 },
        reducedMotion: width === 390 ? "reduce" : "no-preference",
      });
      page.setDefaultTimeout(4500);
      const errors = [];
      page.on("pageerror", (e) => {
        errors.push(e.message);
        process.stderr.write(e.stack + "\n");
      });
      await page.goto(server.resolvedUrls.local[0] + "?width=" + width);
      const section = (id) => page.locator('[data-case="' + id + '"]');
      const button = (id, name) => section(id).getByRole("button", { name });
      await section("paths").locator("canvas").waitFor();
      await button("upload", /retry|重试/i).click();
      await section("upload").getByText("retried").waitFor();
      await button("code", /chart|图表/i).click();
      await section("code").locator("[data-code-chart]").waitFor();
      await button("edit", /rewrite|改写/i).click();
      await button("edit", /accept|接受/i).click();
      await section("edit").getByText("Edited text", { exact: true }).waitFor();
      await button("approval", /allow|允许/i).focus();
      await page.keyboard.down("Space");
      await page.keyboard.up("Space");
      assert.equal(await section("approval").getByText("approved", { exact: true }).count(), 0);
      await page.keyboard.down("Space");
      await section("approval").getByText("approved", { exact: true }).waitFor();
      await page.keyboard.up("Space");
      await section("models").getByRole("button").click();
      const menu = page.getByTestId("composer-model-panel");
      assert.equal(await menu.getByRole("searchbox").count(), 0);
      await menu.getByRole("option", { name: "Pro" }).focus();
      await page.keyboard.press("ArrowDown");
      await section("models").getByText("chosen flash").waitFor();
      await page.keyboard.press("Escape");
      await menu.waitFor({ state: "hidden" });
      const grip = button("grid", /^Move First/);
      await grip.press("Space");
      await grip.press("ArrowRight");
      await grip.press("Space");
      assert.match(
        await section("grid").locator("button[aria-pressed]").first().getAttribute("aria-label"),
        /Second/,
      );
      const resize = section("grid").locator('[aria-label^="Resize First"]');
      const beforeSize = await resize.getAttribute("aria-label");
      await resize.press("ArrowRight");
      await page.waitForFunction(
        (s) =>
          document.querySelector('[aria-label^="Resize First"]')?.getAttribute("aria-label") !== s,
        beforeSize,
        { timeout: 2000 },
      );
      const timeline = section("lanes").getByRole("slider");
      await timeline.press("Home");
      assert.equal(await timeline.inputValue(), "0");
      await timeline.press("End");
      assert.equal(await timeline.inputValue(), "12");
      await button("lanes", "Replay run").click();
      await button("lanes", "Pause").click();
      await timeline.press("End");
      await section("metrics").locator("svg path").first().waitFor({ state: "attached" });
      await button("metrics", "3D").click();
      assert.equal(await button("metrics", "3D").getAttribute("aria-pressed"), "true");
      const chart = section("metrics").getByRole("slider");
      await chart.press("Home");
      await chart.press("Shift+ArrowRight");
      await page.locator("main").evaluate((el) => {
        for (let p = el.parentElement; p; p = p.parentElement) p.scrollTop = 0;
      });
      await section("paths").scrollIntoViewIfNeeded();
      await section("paths").locator("canvas").waitFor();
      await page.screenshot({ path: join(out, "top-" + width + ".png") });
      await section("menu").getByRole("button", { name: "Details" }).click();
      await page.getByText("Popover content").waitFor();
      if (width === 1100)
        await page.locator('[data-kokonut-morph][data-slot="popover-content"]').waitFor();
      await page.keyboard.press("Escape");

      await button("pages", /go to page 3/i).click();
      await section("pages").getByText("page 3", { exact: true }).waitFor();
      await button("memory", "Read memory").click();
      await section("memory").getByText("memory contents").waitFor();
      await button("suggest", "Write").focus();
      await page.keyboard.press("ArrowRight");
      await section("suggest").getByText("Review code").waitFor();
      await page.keyboard.press("Tab");
      await section("suggest").getByText("def").waitFor();
      await button("diff", "Accept").first().click();
      await button("diff", "Undo").click();
      await section("diff").getByText(/old/).waitFor();
      await section("tree").getByText("demo.txt", { exact: true }).first().click();
      await section("tree").getByText("selected demo.txt").waitFor();
      await button("checkpoint", "Restore").click();
      await section("checkpoint").locator('[data-state="restored"]').waitFor();
      await section("alert").locator('[data-step="passed"]').waitFor();
      await button("voice", /discard/i).click();
      await section("voice").getByText("discarded").waitFor();
      const steps = section("loading").getByRole("button").first();
      await steps.click();
      assert.equal(await steps.getAttribute("aria-expanded"), "false");
      await steps.click();
      await section("loading").getByText("tool log").waitFor();
      await section("empty").hover();
      await section("empty").locator("[aria-hidden=true]").first().waitFor();
      await button("empty", "Add").click();
      await section("empty").getByText("1 items").waitFor();
      await button("empty", "Add").click();
      await section("empty").getByText("2 items").waitFor();
      await button("lightbox", "Enlarge").click();
      await page.getByRole("dialog").waitFor();
      if (width === 1100) await page.locator('[role="dialog"][data-kokonut-morph]').waitFor();
      await page.keyboard.press("Escape");
      await page.getByRole("dialog").waitFor({ state: "hidden" });
      await button("toast", "Begin").click();
      await page.getByText("Saving", { exact: true }).waitFor();
      await button("toast", "Finish").click();
      await page.getByText("Saved", { exact: true }).waitFor();
      await button("island", "a").first().focus();
      await page.keyboard.press("ArrowRight");
      await section("island").getByText("active b").waitFor();
      await button("dock", /dock options/i).click();
      await page.getByRole("button", { name: "Dock right" }).click();
      await section("dock").locator('[data-edge="right"]').waitFor();
      assert.deepEqual(errors, []);
      await page.screenshot({ path: join(out, "desktop-" + width + ".png"), fullPage: true });
      await page.close();
    }
  } finally {
    await browser.close();
    await server.close();
  }
});
