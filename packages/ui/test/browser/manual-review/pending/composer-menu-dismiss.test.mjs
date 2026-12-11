import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import { mkdir, writeFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { chromium, _electron } from "playwright-core";

const root = fileURLToPath(new URL("../../../../../../", import.meta.url));
const entry = "/packages/ui/test/browser/manual-review/pending/composer-menu-dismiss.fixture.tsx";
const artifacts = join(root, "apps/desktop/.e2e-artifacts/composer-menu-dismiss");
let server, browser, electron, origin, temporary;
before(async () => {
  await mkdir(artifacts, { recursive: true });
  temporary = await mkdtemp(join(tmpdir(), "composer-menu-dismiss-"));
  server = await createServer({
    root,
    configFile: false,
    cacheDir: join(tmpdir(), "ling-model-selector-vite"),
    plugins: [
      react(),
      tailwindcss(),
      {
        name: "composer-dismiss-fixture",
        configureServer(vite) {
          vite.middlewares.use(async (req, res, next) => {
            if (req.url === "/guest") {
              res.setHeader("Content-Type", "text/html");
              res.end(
                '<html><body style="margin:0;background:#ddd"><button style="position:fixed;inset:0" onclick="this.dataset.clicks=String(Number(this.dataset.clicks)+1)" data-clicks="0">Plugin action</button></body></html>',
              );
            } else if (req.url?.startsWith("/fixture?")) {
              res.setHeader("Content-Type", "text/html");
              res.end(
                await vite.transformIndexHtml(
                  req.url,
                  `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1" /></head><body><div id="root"></div><script type="module" src="${entry}"></script></body></html>`,
                ),
              );
            } else next();
          });
        },
      },
    ],
    resolve: { alias: { "@": `${root}packages/ui/src` } },
    optimizeDeps: { entries: [entry.slice(1)] },
    server: { host: "127.0.0.1", port: 0, hmr: false },
  });
  await server.listen();
  origin = server.resolvedUrls.local[0];
  browser = await chromium.launch(
    process.env.CHROME_EXECUTABLE_PATH
      ? { executablePath: process.env.CHROME_EXECUTABLE_PATH }
      : { channel: "chrome" },
  );
  const main = join(temporary, "main.cjs");
  await writeFile(
    main,
    `const { app, BrowserWindow } = require('electron'); app.on('window-all-closed', () => app.quit()); app.whenReady().then(() => { const win = new BrowserWindow({width:1200,height:800,webPreferences:{webviewTag:true}}); win.loadURL(${JSON.stringify(origin + "fixture?electron&theme=light")}); });`,
  );
  const require = createRequire(
    new URL("../../../../../../apps/desktop/package.json", import.meta.url),
  );
  electron = await _electron.launch({
    executablePath: require("electron"),
    args: [main, `--user-data-dir=${join(temporary, "profile")}`],
  });
  await (await electron.firstWindow()).waitForLoadState("load");
});
after(async () => {
  await electron?.close();
  await browser?.close();
  await server?.close();
  if (temporary) await rm(temporary, { recursive: true, force: true });
});

for (const surface of ["electron", "mobile"])
  for (const locale of ["en-US", "zh-CN"])
    for (const theme of ["light", "dark"]) {
      test(`SPFV-MODEL-001 ${surface}/${theme}/${locale}`, async () => {
        const page =
          surface === "electron"
            ? await electron.firstWindow()
            : await browser.newPage({
                viewport: { width: 390, height: 800 },
                hasTouch: true,
                isMobile: true,
              });
        const trace = [];
        try {
          await page.goto(
            `${origin}fixture?${surface === "electron" ? "electron&" : ""}theme=${theme}&locale=${locale}`,
          );
          await page.waitForSelector(surface === "electron" ? "webview" : "iframe");
          const guestClicks = () =>
            page.evaluate(
              async (native) =>
                native
                  ? await document
                      .querySelector("webview")
                      .executeJavaScript('document.querySelector("button").dataset.clicks')
                  : document.querySelector("iframe").contentDocument.querySelector("button").dataset
                      .clicks,
              surface === "electron",
            );
          await page.waitForFunction(async (native) => {
            try {
              return native
                ? await document
                    .querySelector("webview")
                    ?.executeJavaScript('Boolean(document.querySelector("button"))')
                : Boolean(
                    document.querySelector("iframe")?.contentDocument?.querySelector("button"),
                  );
            } catch {
              return false;
            }
          }, surface === "electron");
          await page.evaluate(() => {
            window.__menuEvents = [];
            for (const type of ["pointerdown", "pointerout", "focusin", "focusout"])
              document.addEventListener(
                type,
                (event) =>
                  window.__menuEvents.push({
                    type,
                    target: event.target.tagName,
                    testid: event.target.dataset?.testid,
                  }),
                true,
              );
          });
          const trigger = page.getByTestId("chat-model-select-trigger");
          const open = async () => {
            await trigger.click();
            await page.getByTestId("composer-model-panel").waitFor();
          };
          const closed = async () => {
            await page
              .getByTestId("composer-model-panel")
              .waitFor({ state: "hidden", timeout: 3000 });
            assert.equal(await trigger.getAttribute("aria-expanded"), "false");
          };
          await open();
          trace.push(
            await page.evaluate(() => ({
              bodyPointerEvents: getComputedStyle(document.body).pointerEvents,
              hit: document.elementFromPoint(80, 80)?.tagName,
              events: window.__menuEvents,
            })),
          );
          const before = await guestClicks();
          if (surface === "mobile") await page.touchscreen.tap(80, 80);
          else await page.mouse.click(80, 80);
          trace.push({
            guestBefore: before,
            guestAfter: await guestClicks(),
            events: await page.evaluate(() => window.__menuEvents),
            expanded: await trigger.getAttribute("aria-expanded"),
          });
          await closed();
          assert.equal(await guestClicks(), before, "dismissal must not activate the plugin");
          await page.mouse.click(80, 80);
          assert.equal(
            Number(await guestClicks()),
            Number(before) + 1,
            "plugin remains interactive after dismissal",
          );
          await open();
          assert.equal(await page.getByRole("searchbox").count(), 0);
          const first = page.getByRole("option", { name: "Model One", exact: true });
          const second = page.getByRole("option", { name: "Model Two", exact: true });
          await first.focus();
          await page.keyboard.press("ArrowDown");
          await page.waitForFunction(
            () => document.activeElement?.getAttribute("aria-label") === "Model Two",
          );
          assert.equal(await page.getByTestId("selection").textContent(), "two");
          assert.equal(await second.getAttribute("aria-selected"), "true");
          await trigger.getByText("Model Two", { exact: true }).waitFor();
          await second.locator("[data-model-check]").waitFor();
          await page.keyboard.press("ArrowUp");
          await page.waitForFunction(
            () => document.activeElement?.getAttribute("aria-label") === "Model One",
          );
          assert.equal(await page.getByTestId("selection").textContent(), "one");
          await page.keyboard.press("ArrowDown");
          assert.equal(await page.getByTestId("selection").textContent(), "two");
          assert.equal(await trigger.getAttribute("aria-expanded"), "true");
          trace.push({
            afterSelection: await page.getByTestId("selection").textContent(),
            expanded: await trigger.getAttribute("aria-expanded"),
          });
          const clicksAfterSelection = await guestClicks();
          if (surface === "mobile") await page.touchscreen.tap(80, 80);
          else await page.mouse.click(80, 80);
          await closed();
          assert.equal(await guestClicks(), clicksAfterSelection);
          await open();
          await page.getByRole("option", { name: "Locked Model" }).click({ force: true });
          assert.equal(await page.getByTestId("selection").textContent(), "two");
          assert.equal(await trigger.getAttribute("aria-expanded"), "true");
          const panel = page.getByTestId("composer-model-panel");
          const panelId = await panel.getAttribute("id");
          await panel.getByRole("option", { name: "Model Three", exact: true }).click();
          assert.equal(await panel.getAttribute("id"), panelId);
          assert.equal(await page.getByTestId("composer-provider-panel").count(), 0);
          assert.equal(await page.getByTestId("selection").textContent(), "three");
          assert.equal(await trigger.getAttribute("aria-expanded"), "true");
          await page.getByRole("option", { selected: true }).first().focus();
          await page.getByRole("slider").hover();
          assert.equal(
            await page
              .getByRole("option", { selected: true })
              .first()
              .evaluate((element) => element === document.activeElement),
            true,
          );
          await page.getByRole("slider").click();
          await page.keyboard.press("Home");
          assert.equal(await page.getByRole("slider").getAttribute("aria-valuetext"), "Low");
          await page.keyboard.press("End");
          assert.equal(await page.getByRole("slider").getAttribute("aria-valuetext"), "High");
          const sliderBox = await page.getByRole("slider").boundingBox();
          await page.mouse.move(
            sliderBox.x + sliderBox.width - 14,
            sliderBox.y + sliderBox.height / 2,
          );
          await page.mouse.down();
          await page.mouse.move(sliderBox.x + 14, sliderBox.y + sliderBox.height / 2, { steps: 5 });
          await page.mouse.up();
          assert.equal(await page.getByRole("slider").getAttribute("aria-valuetext"), "Low");
          assert.equal(await trigger.getAttribute("aria-expanded"), "true");
          await page.screenshot({ path: join(artifacts, `${surface}-${theme}-${locale}.png`) });
          await page.keyboard.press("Escape");
          await closed();
        } finally {
          trace.push({
            finalEvents: await page.evaluate(() => window.__menuEvents),
            active: await page.evaluate(() => document.activeElement?.getAttribute("data-testid")),
          });
          await writeFile(
            join(artifacts, `${surface}-${theme}-${locale}.json`),
            JSON.stringify(trace, null, 2),
          );
          if (surface !== "electron") await page.close();
        }
      });
    }

for (const width of [390, 1200]) {
  for (const theme of ["light", "dark"]) {
    test(`LING Fast and model settings ${width}/${theme}`, async () => {
      const page = await browser.newPage({ viewport: { width, height: 844 } });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      try {
        await page.goto(`${origin}fixture?ling&theme=${theme}&locale=en-US`);
        await page.getByTestId("chat-model-select-trigger").click();
        const fast = page.getByTestId("composer-fast-toggle");
        await fast.waitFor();
        assert.equal(await fast.getAttribute("aria-pressed"), "false");
        await fast.click();
        assert.equal(await fast.getAttribute("aria-pressed"), "true");
        assert.equal(await page.getByTestId("composer-model-panel").isVisible(), true);
        await fast.click();
        assert.equal(await fast.getAttribute("aria-pressed"), "false");
        await page.getByRole("button", { name: "Manage models", exact: true }).click();
        await page.getByTestId("composer-model-panel").waitFor({ state: "hidden" });
        assert.equal(await page.getByTestId("managed").textContent(), "true");
        assert.deepEqual(errors, []);
      } finally {
        await page.close();
      }
    });
  }
}

for (const width of [820, 390])
  test("Kokonut model selector " + width, async () => {
    const small = width === 390;
    const page = await browser.newPage({
      viewport: { width, height: 550 },
      hasTouch: small,
      reducedMotion: small ? "reduce" : "no-preference",
    });
    page.setDefaultTimeout(8000);
    try {
      await page.goto(origin + "fixture?single&theme=" + (small ? "dark&locale=zh-CN" : "light"));
      const trigger = page.getByTestId("chat-model-select-trigger");
      if (small) await trigger.tap();
      else await trigger.click();
      const panel = page.getByTestId("composer-model-panel");
      await panel.locator("[data-model-check]").waitFor();
      assert.equal(await page.locator('[data-ai-model-selector="trigger"]').count(), 1);
      assert.equal(await page.locator('[data-ai-model-selector="panel"]').count(), 1);
      assert.equal(await trigger.getAttribute("aria-controls"), await panel.getAttribute("id"));
      assert.equal(await page.getByRole("menu").count(), 0);
      assert.equal(await panel.getByRole("searchbox").count(), 0);
      assert.equal(await panel.locator("[data-model-description]").count(), 4);
      assert.equal(await panel.locator("[data-composer-thought-stop]").count(), 4);
      const hint = panel.getByTestId("composer-effort-hint");
      const previous = await hint.innerText();
      const slider = panel.getByRole("slider");
      assert.equal(await slider.getAttribute("aria-valuetext"), "High");
      await panel.evaluate((el) =>
        Promise.allSettled(el.getAnimations({ subtree: true }).map((a) => a.finished)),
      );
      const bounds = await panel.boundingBox();
      assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width && bounds.y >= 0);
      await page.screenshot({ path: join(artifacts, "model-" + width + ".png") });
      const track = await slider.boundingBox();
      if (small) {
        await page.touchscreen.tap(track.x + track.width / 8, track.y + track.height / 2);
        assert.equal(await slider.getAttribute("aria-valuetext"), "Low");
        await slider.press("End");
        await slider.press("ArrowLeft");
      }
      await slider.press("ArrowLeft");
      assert.equal(await slider.getAttribute("aria-valuetext"), "Medium");
      await page.waitForFunction(
        (before) =>
          document.querySelector('[data-testid="composer-effort-hint"]').innerText !== before,
        previous,
      );
      const row = panel.getByRole("option", { name: "GPT-5.6", exact: true });
      if (small) await row.tap();
      else await row.click();
      assert.equal(await row.getAttribute("aria-selected"), "true");
      await trigger.getByText("GPT-5.6", { exact: true }).waitFor();
      await page.keyboard.press("Escape");
      await panel.waitFor({ state: "hidden" });
    } finally {
      await page.close();
    }
  });

test("A single model panel handles an empty draft and its first choice", async () => {
  const page = await browser.newPage({ viewport: { width: 820, height: 550 } });
  page.setDefaultTimeout(6000);
  try {
    await page.goto(origin + "fixture?single&empty");
    const trigger = page.getByTestId("chat-model-select-trigger");
    await trigger.click();
    const panel = page.getByTestId("composer-model-panel");
    const first = panel.getByRole("option").first();
    await first.waitFor();
    const id = await panel.getAttribute("id");
    assert.equal(await panel.getByRole("option", { selected: true }).count(), 0);
    assert.equal(await panel.getByRole("slider").count(), 0);
    assert.equal(await trigger.innerText(), "Select model");
    await first.click();
    await panel.getByRole("slider").waitFor();
    assert.equal(await panel.getAttribute("id"), id);
    assert.equal(await first.getAttribute("aria-selected"), "true");
    assert.match(await trigger.innerText(), /Claude Opus/);
    assert.equal(await page.getByRole("dialog").count(), 1);
  } finally {
    await page.close();
  }
});
