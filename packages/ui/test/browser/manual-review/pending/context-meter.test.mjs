import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { chromium } from "playwright-core";

const root = fileURLToPath(new URL("../../../../../../", import.meta.url));
const entry = "/packages/ui/test/browser/manual-review/pending/context-meter.fixture.tsx";
let server;
let browser;
let origin;

before(async () => {
  server = await createServer({
    root,
    configFile: false,
    cacheDir: join(tmpdir(), "ling-context-meter-cache"),
    plugins: [
      react(),
      tailwindcss(),
      {
        name: "context-meter",
        configureServer(vite) {
          vite.middlewares.use(async (req, res, next) => {
            if (!req.url?.startsWith("/fixture?")) return next();
            res.setHeader("Content-Type", "text/html");
            res.end(
              await vite.transformIndexHtml(
                req.url,
                `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1" /></head><body><div id="root"></div><script type="module" src="${entry}"></script></body></html>`,
              ),
            );
          });
        },
      },
    ],
    resolve: { alias: { "@": `${root}packages/ui/src` } },
    optimizeDeps: { entries: [entry.slice(1)] },
    server: { host: "127.0.0.1", port: 0 },
  });
  await server.listen();
  origin = server.resolvedUrls.local[0];
  browser = await chromium.launch(
    process.env.CHROME_EXECUTABLE_PATH
      ? { executablePath: process.env.CHROME_EXECUTABLE_PATH }
      : { channel: "chrome" },
  );
});

after(async () => {
  await browser?.close();
  await server?.close();
});

const artifacts = join(root, "apps/desktop/.e2e-artifacts/context-meter");
for (const width of [1100, 390])
  test("Context meter at " + width, async () => {
    const small = width === 390;
    const page = await browser.newPage({
      viewport: { width, height: 600 },
      hasTouch: small,
      reducedMotion: small ? "reduce" : "no-preference",
    });
    page.setDefaultTimeout(7500);
    page.on("pageerror", (error) => process.stderr.write(error.message + "\n"));
    try {
      await page.goto(origin + "fixture?" + (small ? "zh&dark" : ""));
      const trigger = page.getByTestId("chat-context-usage-trigger");
      await trigger.getByText("63%").waitFor();
      const panel = page.locator("[data-kokonut-breakdown]");
      if (small) await trigger.tap();
      else {
        await trigger.hover();
        await panel.waitFor();
        await panel.locator('[data-context-source="messages"]').hover();
        await panel.waitFor();
        await page.mouse.move(0, 0);
        await panel.waitFor({ state: "hidden" });
        await trigger.click();
      }
      await panel.getByText(/80%/).waitFor();
      await panel.getByText("75k", { exact: true }).waitFor();
      await panel.getByText("37.5%", { exact: true }).waitFor();
      const box = await panel.boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= width && box.y >= 0);
      const footer = panel.getByRole("button", { name: /Compact now|立即压缩/ });
      const frame = await page.locator("[data-context-panel]").boundingBox();
      const action = await footer.boundingBox();
      assert.ok(action.y + action.height <= frame.y + frame.height);
      if (small)
        assert.equal(
          await trigger.evaluate(
            (el) =>
              getComputedStyle(el).color === getComputedStyle(document.querySelector("main")).color,
          ),
          true,
        );
      await mkdir(artifacts, { recursive: true });
      await page.screenshot({ path: join(artifacts, width + ".png") });
      if (!small) {
        await panel.locator('[data-context-source="messages"]').hover();
        await panel.locator('[data-context-bar="system_prompt"].opacity-30').waitFor();
        await page.keyboard.press("Escape");
        await panel.waitFor({ state: "hidden" });
        await trigger.press("Enter");
        await panel.waitFor();
      }
      await footer.click();
      await page.locator("output").getByText("/compact", { exact: true }).waitFor();
      await trigger.getByText("10%").waitFor();
      await page.goto(origin + "fixture?unknown&disabled");
      await trigger.click();
      await panel.waitFor();
      assert.equal(await panel.locator("[data-context-threshold]").count(), 0);
      assert.equal(await panel.locator("[data-context-source]").count(), 1);
      assert.ok(await footer.isDisabled());
      await page.getByText("Pi", { exact: true }).click();
      await panel.waitFor({ state: "hidden" });
    } finally {
      await page.close();
    }
  });
