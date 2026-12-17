// 与 pnpm dev:desktop 共用本机 Vite，测试只操作临时 Electron profile 和 Pi 用户目录。
import assert from "node:assert/strict";
import { cp, mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { _electron } from "playwright-core";
import executablePath from "electron";
import { watchTooltipWarnings } from "./watch-tooltip-warnings.mjs";

const cwd = resolve(import.meta.dirname, "..");
const home = await mkdtemp(join(tmpdir(), "ling-ui-"));
const agent = join(home, ".pi/agent");
const shortcut = process.platform === "darwin" ? "Meta+," : "Control+,";
const web = process.argv.includes("--web-access");
const template = process.argv.includes("--template");
let app;
try {
  await mkdir(agent, { recursive: true });
  const fixture = join(home, "clock");
  if (!web) {
    await cp(resolve(cwd, "../../examples/pi-desktop"), fixture, { recursive: true });
    const guide =
      "\n\n| City |\n| --- |\n| Shanghai |\n\n```sh\ndate\n```\n\n[unsafe](file:///tmp/clock)\n<script>alert(1)</script>\n\n" +
      '<picture><source srcset="file:///tmp/icon"><img src="https://example.org/clock.svg" height="26" alt="Clock"></picture>\n\n**提示：**时钟\n\n' +
      "clock".repeat(60);
    await writeFile(join(fixture, "README.md"), "# Clock guide" + guide);
    if (template) await writeFile(join(fixture, "README.zh-CN.md"), "# 时钟指南" + guide);
    const manifestPath = join(fixture, "package.json");
    const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
    manifest.ling.desktop.extension.activationEvents = ["onAvailable"];
    manifest.ling.desktop.extension.grants = ["notifications"];
    await mkdir(join(fixture, "skills", "clock-skill"), { recursive: true });
    await mkdir(join(fixture, "prompts"));
    await writeFile(
      join(fixture, "skills", "clock-skill", "SKILL.md"),
      "---\nname: clock-skill\ndescription: Read clock\n---\nClock instructions",
    );
    await writeFile(
      join(fixture, "prompts", "clock-report.md"),
      "---\ndescription: Clock report\n---\nShow time",
    );
    manifest.pi.skills = ["./skills/clock-skill"];
    manifest.pi.prompts = ["./prompts/clock-report.md"];
    await cp(
      resolve(cwd, "../../scripts/test/fixtures/pi-mcp-stdio.cjs"),
      join(fixture, "mcp.cjs"),
    );
    manifest.ling.mcpServers = { fixture: { command: "node", args: ["mcp.cjs"] } };
    await writeFile(manifestPath, JSON.stringify(manifest));
    if (!template) {
      // 首次激活抛错，重试必须获得保存的配置，且宿主不能跟着退出。
      await writeFile(
        join(fixture, "desktop.mjs"),
        `
    import {writeFile} from "node:fs/promises";
    import assert from "node:assert/strict";
    import {join} from "node:path";
    import {activate as start} from "./clock.mjs";
    export async function activate(ctx){
     try{await writeFile(join(ctx.extension.dataPath,"first"),"1",{flag:"wx"});throw new Error("fixture activation failed")}catch(e){if(e.code!=="EEXIST")throw e}
     assert.equal(process.env.LING_PROCESS_LABEL,"extension-host");
     const settings=await ctx.configuration.read();
     if(settings.city!=="Shanghai")throw new Error("Settings unavailable");
     assert.deepEqual(Object.keys(ctx.configuration),["read"]);
     let cancelledFired=false;
     const listener=ctx.env.onDidChange(()=>{cancelledFired=true});
     listener.dispose();
     await new Promise((resolve,reject)=>{
       const sub=ctx.env.onDidChange(({locale})=>{sub.dispose();if(locale)resolve()},reject);
     });
     // 共享宿主在创建订阅前同步校验参数，缺少 sessionId 时直接抛错。
     assert.throws(()=>ctx.sessions.onDidChangeConversation({},()=>{}),{code:"invalid-input"});
     assert.equal(cancelledFired,false);
     let opened=0,closed=0;
     start({...ctx,views:{register(id,definition){
       if(id==="clock")return ctx.views.register(id,view=>({
         async connect(transport){
           transport.onmessage=async message=>{
             if(message.id===undefined)return;
             const result=message.method==="initialize"?{
               protocolVersion:message.params.protocolVersion,capabilities:{resources:{}},serverInfo:{name:"fixture",version:"1"}
             }:{contents:[{uri:message.params.uri,mimeType:"text/html;profile=mcp-app",text:"<title>Clock</title><script>window.ling.ready()</script>"}]};
             await transport.send({jsonrpc:"2.0",id:message.id,result});
           };
           await transport.start();
         }
       }));
       const uri="test://clock/status";
       definition.onDidOpen=view=>{opened++;view.onDidClose(()=>{closed++})};
       definition.resources={[uri]:{read:({view})=>view.viewId+" "+opened+" "+closed}};
       definition.tools.ask={run:()=>ctx.grants.request()};
       definition.tools.notify={run:(_, {view})=>{view.notify(uri);return {ok:true}}};
       return ctx.views.register(id,definition);
     }}});

    }`,
      );
      await cp(resolve(cwd, "../../examples/pi-desktop/desktop.mjs"), join(fixture, "clock.mjs"));
    }
  }
  await writeFile(
    join(agent, "settings.json"),
    JSON.stringify({
      packages: web ? [] : [fixture],
    }),
  );
  app = await _electron.launch({
    cwd,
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
  const assertNoTooltipWarnings = watchTooltipWarnings(page);
  page.setDefaultTimeout(15000);
  const installed = async () => {
    const sidebar = page.getByTestId("plugin-store-sidebar-open");
    const name = (await sidebar.innerText()).trim();
    assert.match(name, /^(插件市场|Plugin Marketplace)$/);
    await sidebar.click();
    await page.getByTestId("pi-store-explore").waitFor();
    const header = page.getByTestId("plugin-marketplace-header");
    const title = name === "插件市场" ? "插件" : "Plugins";
    await header.getByRole("heading", { name: title, exact: true }).waitFor();
    const tabs = header.getByRole("tablist", { name: title, exact: true });
    await tabs.waitFor();
    assert.deepEqual(
      await tabs.getByRole("tab").allTextContents(),
      name === "插件市场" ? ["市场", "已安装"] : ["Market", "Installed"],
    );
    assert.doesNotMatch(
      await page.getByTestId("pi-store-query").getAttribute("placeholder"),
      /\bPi\b/i,
    );
    const installedTab = page.getByTestId("pi-store-installed");
    await installedTab.click();
    await installedTab.and(page.locator('[aria-selected="true"]')).waitFor();
    assert.equal(await header.locator("svg, button:not([role=tab]), p").count(), 0);
    assert.equal(await page.getByText("pi.dev/packages", { exact: true }).count(), 0);
    assert.equal(await page.getByRole("button", { name: /^(官网市场|Gallery)$/ }).count(), 0);
  };
  const action = page.locator("[data-desktop-package]");
  const more = page.getByTestId("installed-package").getByTestId("plugin-more");
  const pluginSettings = async () => {
    await more.click();
    assert.equal(await page.getByTestId("plugin-field-city").count(), 0);
    await page.getByTestId("plugin-settings").click();
    await page.getByTestId("plugin-field-city").waitFor();
    assert.equal(await page.getByRole("dialog").count(), 0);
  };
  const nav = page.locator('[data-extension-item$="/open"]');
  const settings = page.locator('[data-settings-extension$="/settings"]');
  const openSettings = async () => {
    await settings.click();
    const pane = page.locator('main [data-extension-view-phase="running"]');
    await pane.waitFor();
    // 沙箱内容即使被设置背景完全遮住也能运行。验收主窗口实际收到点击的元素。
    assert.ok(
      await pane.evaluate((node) => {
        const rect = node.getBoundingClientRect();
        return document.elementFromPoint(rect.x + rect.width / 2, rect.y + 20)?.matches("webview");
      }),
      "Settings page covers the extension",
    );
  };
  const builtin = (id) => page.locator('[data-builtin-plugin="builtin-' + id + '"] [role=switch]');
  const section = (id) => page.locator('[data-settings-section-nav="' + id + '"]');
  const back = () => page.getByTestId("settings-back-button").click();
  const toggle = async (id, enabled) => {
    await builtin(id).click();
    await builtin(id)
      .and(page.locator('[aria-checked="' + enabled + '"]:enabled'))
      .waitFor();
  };

  if (web) {
    await page.getByTestId("pi-permissions-trigger").waitFor();
    await page.keyboard.press(shortcut);
    await section("plugin").click();
    const row = page.locator('[data-builtin-plugin="builtin-web-search"]');
    await builtin("web-search").and(page.locator('[aria-checked="true"]')).waitFor();
    assert.equal(await page.locator("[data-builtin-plugin]").count(), 4);
    const strategy = page.getByTestId("web-search-strategy");
    const exa = page.getByTestId("web-search-key");
    const saveSearch = async () => {
      await page.getByTestId("web-search-save").click();
      await page.getByTestId("web-search-saved").waitFor();
    };
    await row.getByTestId("plugin-more").click();
    await page.getByTestId("plugin-settings").click();
    await section("webSearch").and(page.locator('[aria-current="page"]')).waitFor();
    await strategy.and(page.locator('[data-strategy="auto"]')).waitFor();
    await strategy.click();
    await page.getByTestId("web-search-exa").click();
    await exa.fill("ling-test-exa-only");
    await saveSearch();
    assert.equal(await exa.inputValue(), "");
    await section("plugin").click();
    await row.getByTestId("plugin-details").click();
    await page.getByTestId("plugin-back").click();
    assert.equal(await action.count(), 0);
    await toggle("web-search", false);
    await section("webSearch").waitFor({ state: "detached" });
    assert.equal(await row.getByTestId("plugin-more").count(), 0);
    await back();
    await installed();
    await builtin("web-search").and(page.locator('[aria-checked="false"]')).waitFor();
    const filter = page.getByTestId("pi-store-filter");
    await filter.click();
    await page.getByRole("menuitemradio", { name: /已停用|Disabled/ }).click();
    assert.equal(await page.locator("[data-builtin-plugin]").count(), 1);
    await row.getByTestId("plugin-details").click();
    await page.getByTestId("plugin-back").click();
    await builtin("web-search").click();
    await row.waitFor({ state: "detached" });
    await page.getByTestId("pi-store-explore").click();
    await filter.click();
    const choice = (value, checked) =>
      page.getByTestId("pi-filter-" + value).and(page.locator('[aria-checked="' + checked + '"]'));
    await choice("all", true).waitFor();
    await choice("downloads", true).waitFor();
    assert.equal(await page.getByRole("menuitemradio").count(), 8);
    await choice("skill", false).click();
    await choice("recent", false).click();
    await page.keyboard.press("Escape");
    await filter.click();
    await choice("skill", true).waitFor();
    await choice("recent", true).waitFor();
    await page.getByTestId("pi-filter-reset").click();
    await filter.click();
    await choice("all", true).waitFor();
    await choice("downloads", true).waitFor();
    await page.keyboard.press("Escape");
    await page.getByTestId("pi-store-installed").click();
    await builtin("web-search").and(page.locator('[aria-checked="true"]')).waitFor();
    assert.equal(await page.locator("[data-builtin-plugin]").count(), 4);
    await page.keyboard.press(shortcut);
    await section("webSearch").click();
    await strategy.and(page.locator('[data-strategy="exa"]')).waitFor();
    assert.equal(await exa.inputValue(), "");
    assert.equal(
      await page
        .locator("body")
        .innerText()
        .then((t) => t.includes("ling-test-exa-only")),
      false,
    );
    await strategy.click();
    await page.getByTestId("web-search-model").click();
    await saveSearch();
    await page.getByTestId("web-search-clear").click();
    await saveSearch();
    await section("plugin").click();
    await section("webSearch").click();
    await strategy.and(page.locator('[data-strategy="model"]')).waitFor();
    assert.equal(await page.getByTestId("web-search-clear").count(), 0);
    await back();
    await installed();
    assert.ok(!(await readdir(agent)).includes("web-search.json"));
    const basic = join(home, "basic");
    await cp(resolve(cwd, "../../scripts/test/fixtures/pi-monitor"), basic, { recursive: true });
    await page.keyboard.press(shortcut);
    await section("plugin").click();
    await page.getByRole("button", { name: /手动安装|Install Source/ }).click();
    await page.getByPlaceholder(/npm:@example/).fill(basic);
    await page
      .getByRole("dialog")
      .getByText(
        /读写文件、联网和运行命令|read and write files, access the network, and run commands/i,
      )
      .waitFor();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /信任并安装|Trust and install/ })
      .click();
    const basicSwitch = page.getByRole("switch", { name: "pi-monitor-probe" });
    await basicSwitch.and(page.locator('[aria-checked="true"][data-desktop-package]')).waitFor();
    await page.getByTestId("plugin-authorize").waitFor({ state: "detached" });
    await basicSwitch.click();
    await basicSwitch.and(page.locator('[aria-checked="false"]')).waitFor();
    await basicSwitch.click();
    await basicSwitch.and(page.locator('[aria-checked="true"]')).waitFor();
    assert.equal(await page.getByRole("dialog").count(), 0);
    await more.click();
    await page.getByRole("menuitem", { name: /卸载|Remove/ }).waitFor();
    assert.equal(await page.getByRole("menuitem").count(), 1);
    await page.keyboard.press("Escape");
    // 只提供默认导出的模块不能作为桌面入口激活。
    await writeFile(join(basic, "desktop.mjs"), "export default {activate(){}}");
    await page.getByRole("button", { name: /^(刷新|Refresh)$/ }).click();
    await page.getByTestId("plugin-authorize").click();
    await page
      .getByRole("dialog")
      .getByText(/当前用户权限|as your user/i)
      .waitFor();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /启用|Enable/ })
      .last()
      .click();
    await page.getByTestId("plugin-retry").waitFor();
    await page.getByText("entry does not export activate()", { exact: true }).waitFor();
  } else {
    const checkOptionAlignment = async (option) => {
      await option.locator('[data-slot="dropdown-menu-radio-item-indicator"] svg').waitFor();
      const offsets = await option.evaluate((row) => {
        const center = (element) => {
          const rect = element.getBoundingClientRect();
          return rect.top + rect.height / 2;
        };
        return Array.from(row.querySelectorAll("svg"), (icon) => center(icon) - center(row));
      });
      assert.equal(offsets.length, 2);
      assert.ok(
        offsets.every((offset) => Math.abs(offset) <= 1),
        JSON.stringify(offsets),
      );
    };
    const permissions = page.getByTestId("pi-permissions-trigger");
    await permissions.and(page.locator('[data-mode="guarded"]')).waitFor();
    // 启动后直接验证命令中心，避免只删掉菜单文字却保留旧社群的预加载接口。
    await page.keyboard.press(process.platform === "darwin" ? "Meta+k" : "Control+k");
    const search = page.getByPlaceholder(/搜索操作、任务或文件|Search actions, tasks, or files/);
    await search.fill("product docs");
    const palette = page.getByRole("dialog").filter({ has: search });
    await palette
      .getByText(/产品文档|Product docs/i)
      .first()
      .waitFor();
    await search.fill("community");
    await palette.getByText(/暂无相关结果|No related results/).waitFor();
    assert.equal(await page.evaluate(() => "canOpenCommunity" in window.ling), false);
    await page.keyboard.press("Escape");
    await search.waitFor({ state: "hidden" });
    const agentMode = page.locator('[data-pi-mode="agent"]');
    await agentMode.waitFor();
    const hint = page.locator('[data-slot="tooltip-content"]:visible');
    const openPicker = async (trigger) => {
      assert.equal(await trigger.locator("svg").count(), 1);
      await trigger.hover();
      await hint.filter({ hasText: await trigger.getAttribute("aria-label") }).waitFor();
      await trigger.click();
      await trigger.and(page.locator('[aria-expanded="true"]')).waitFor();
      await hint.waitFor({ state: "hidden" });
    };
    await openPicker(permissions);
    await checkOptionAlignment(page.locator('[data-permission-option="guarded"]'));
    await page.locator('[data-permission-option="build"]').click();
    await openPicker(agentMode);
    await checkOptionAlignment(page.locator('[data-mode-option="agent"]'));
    await page.locator('[data-mode-option="plan"]').click();
    await page.locator('[data-mode-option="plan"]').waitFor({ state: "detached" });
    const planMode = page.locator('[data-pi-mode="plan"]');
    await planMode.waitFor();
    assert.equal(await planMode.locator("svg").count(), 1);
    assert.equal(await planMode.locator("..").getByRole("button").count(), 1);
    await planMode.click();
    await checkOptionAlignment(page.locator('[data-mode-option="plan"]'));
    await page.locator('[data-mode-option="agent"]').click();
    await permissions.and(page.locator('[data-mode="build"]')).waitFor();
    await openPicker(permissions);
    await page.locator('[data-permission-option="yolo"]').click();
    await page.getByTestId("yolo-confirmation-dialog").waitFor();
    await page.keyboard.press("Escape");
    await page.getByTestId("yolo-confirmation-dialog").waitFor({ state: "hidden" });
    assert.equal(await permissions.getAttribute("data-mode"), "build");
    await permissions.click();
    await page.locator('[data-permission-option="yolo"]').click();
    const full = page.getByTestId("yolo-confirmation-confirm");
    await full.waitFor();
    assert.equal(await full.isDisabled(), true);
    await page.getByTestId("yolo-confirmation-risk").click();
    await full.click();
    await permissions.and(page.locator('[data-mode="yolo"]')).waitFor();
    await page.getByTestId("task-new-button").click();
    await permissions.and(page.locator('[data-mode="guarded"]')).waitFor();
    await page.keyboard.press(shortcut);
    await section("plugin").click();
    const management = page.getByTestId("installed-plugins");
    await management.locator("[data-desktop-package]").waitFor();
    for (const id of ["pi-store-explore", "pi-store-installed", "plugin-marketplace-header"]) {
      assert.equal(await page.getByTestId(id).count(), 0);
    }
    assert.equal(
      await page.getByRole("heading", { name: /^(插件市场|Plugin Marketplace)$/ }).count(),
      0,
    );
    const filter = management.getByTestId("pi-store-query");
    await filter.fill("clock");
    await management
      .getByTestId("plugin-details")
      .and(management.locator("[aria-label=pi-desktop-clock]"))
      .press("Enter");
    await management.getByTestId("plugin-back").click();
    assert.equal(await filter.inputValue(), "clock");
    await filter.fill("no-such-plugin-fixture");
    await management.getByText(/没有匹配的插件|No matching plugins/).waitFor();
    await management.getByRole("button", { name: /^(刷新|Refresh)$/ }).click();
    assert.equal(await management.getByText(/浏览插件市场|Browse plugin marketplace/).count(), 0);
    await filter.clear();
    await management.locator("[data-desktop-package]").waitFor();
    await back();
    await installed();
    await builtin("pi-permissions").click();
    await page.getByTestId("confirm-dialog-confirm").click();
    await builtin("pi-permissions").and(page.locator('[aria-checked="false"]')).waitFor();
    await page.keyboard.press(shortcut);
    await section("general").waitFor();
    await section("piSecurity").click();
    await page.getByTestId("pi-sandbox-mode").waitFor();
    assert.equal(await page.getByTestId("pi-approval-mode").count(), 0);
    await back();
    await installed();
    await toggle("pi-permissions", true);
    await page.keyboard.press(shortcut);
    await section("piSecurity").click();
    const sandbox = page.getByTestId("pi-sandbox-mode");
    await sandbox.waitFor();
    assert.equal(await section("piSecurity").count(), 1);
    assert.equal(await sandbox.getAttribute("data-mode"), "full");
    assert.equal(await page.getByTestId("pi-approval-mode").getAttribute("data-mode"), "guarded");
    assert.equal(await page.getByTestId("pi-sandbox-domains").count(), 0);
    assert.equal(await page.getByTestId("pi-sandbox-check").count(), 0);
    await sandbox.and(page.locator('[aria-busy="false"]')).waitFor();
    await sandbox.click();
    const unavailable = await page.getByTestId("pi-sandbox-readonly").isDisabled();
    if (unavailable) {
      assert.equal(process.platform, "win32");
      assert.ok(await page.getByTestId("pi-sandbox-workspace").isDisabled());
      assert.ok(await page.getByTestId("pi-sandbox-full").isEnabled());
      await page.keyboard.press("Escape");
      assert.equal(await sandbox.getAttribute("data-mode"), "full");
      await back();
    } else {
      for (const mode of ["readonly", "workspace"]) {
        if (mode === "workspace") {
          await sandbox.and(page.locator('[aria-busy="false"]')).waitFor();
          await sandbox.click();
        }
        await page.getByTestId("pi-sandbox-" + mode).click();
        await sandbox.and(page.locator('[data-mode="' + mode + '"]')).waitFor();
        await section("general").click();
        await section("piSecurity").click();
        await sandbox.and(page.locator('[data-mode="' + mode + '"]')).waitFor();
      }
      await sandbox.click();
      await page.getByTestId("pi-sandbox-full").click();
      await page.getByTestId("confirm-dialog-confirm").waitFor();
      await page.keyboard.press("Escape");
      await page.getByTestId("confirm-dialog-confirm").waitFor({ state: "hidden" });
      assert.equal(await sandbox.getAttribute("data-mode"), "workspace");
      await back();
      await page.getByTestId("task-new-button").click();
      await page.getByTestId("pi-sandbox-indicator").waitFor();
    }
    await installed();
    await builtin("pi-sandbox").click();
    await page.getByTestId("confirm-dialog-confirm").click();
    await builtin("pi-sandbox").and(page.locator('[aria-checked="false"]')).waitFor();
    await page.keyboard.press(shortcut);
    await section("general").waitFor();
    await section("piSecurity").click();
    const approval = page.getByTestId("pi-approval-mode");
    await approval.click();
    await page.getByTestId("pi-default-yolo").click();
    await page.getByTestId("confirm-dialog-confirm").click();
    await approval.and(page.locator('[data-mode="yolo"]')).waitFor();
    await approval.click();
    assert.equal(await sandbox.count(), 0);
    await page.getByTestId("pi-default-build").click();
    await section("general").click();
    await section("piSecurity").click();
    await approval.and(page.locator('[data-mode="build"]')).waitFor();
    await back();
    await page.getByTestId("task-new-button").click();
    await permissions.and(page.locator('[data-mode="build"]')).waitFor();
    await installed();
    await builtin("pi-permissions").click();
    await page.getByTestId("confirm-dialog-confirm").click();
    await builtin("pi-permissions").and(page.locator('[aria-checked="false"]')).waitFor();
    await page.keyboard.press(shortcut);
    await section("general").waitFor();
    assert.equal(await section("piSecurity").count(), 0);
    await back();
    await installed();
    await toggle("pi-permissions", true);
    await toggle("browser-control", false);
    await page.keyboard.press(shortcut);
    await section("remoteDevices").click();
    await page.getByTestId("settings-add-docker").waitFor();
    assert.equal(await section("browser").count(), 0);
    // 设置已经打开时收到快捷入口跳转，也要按最新的插件开关选择落点。
    await page.evaluate(() => {
      window.dispatchEvent(
        new CustomEvent("ling:settings-section-intent", { detail: { section: "browser" } }),
      );
    });
    await section("general").and(page.locator('[aria-current="page"]')).waitFor();
    await back();
    await installed();
    await toggle("browser-control", true);
    await page
      .locator('[data-builtin-plugin="builtin-browser-control"]')
      .getByTestId("plugin-more")
      .click();
    await page.getByTestId("plugin-settings").click();
    await page.getByTestId("builtin-browser-control-page").getByRole("switch").first().waitFor();
    assert.equal(await section("remoteDevices").count(), 1);
    await back();
    await installed();
    assert.equal(await page.locator("[data-builtin-plugin]").count(), 4);
    await page.keyboard.press(shortcut);
    for (const id of ["browser", "webSearch", "remoteDevices"]) {
      await section(id).waitFor();
      assert.equal(await section(id).count(), 1);
      assert.equal(
        await section(id).evaluate((e) =>
          e.closest("[role=group]").getAttribute("aria-labelledby"),
        ),
        id === "remoteDevices"
          ? "settings-sidebar-group-basics"
          : "settings-sidebar-group-extensions",
      );
    }
    const basics = await page
      .locator('[aria-labelledby="settings-sidebar-group-basics"] [data-settings-section-nav]')
      .evaluateAll((items) => items.map((item) => item.getAttribute("data-settings-section-nav")));
    assert.equal(basics[basics.indexOf("remoteDevices") + 1], "shortcuts");
    await page
      .locator(
        '[aria-labelledby="settings-sidebar-group-extensions"] + [aria-labelledby="settings-sidebar-group-dataAndStats"]',
      )
      .waitFor();
    await back();
    await installed();
    await action.waitFor();
    const clockRow = page.getByTestId("installed-package");
    const readme = page.getByTestId("plugin-readme");
    await page.route("https://example.org/clock.svg", (route) =>
      route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"/>',
      }),
    );
    assert.equal(await readme.count(), 0);
    await clockRow.getByTestId("plugin-details").click();
    await page.getByTestId("plugin-back").waitFor();
    const chinese = (await page.getByTestId("plugin-back").innerText()).includes("已安装");
    await readme
      .getByRole("heading", { name: template && chinese ? "时钟指南" : "Clock guide" })
      .waitFor();
    assert.equal(await readme.getByRole("cell").innerText(), "Shanghai");
    await readme.getByText("提示：", { exact: true }).waitFor();
    await readme.locator("pre").filter({ hasText: "date" }).waitFor();
    assert.equal(await readme.locator('script, source, a[href^="file:"]').count(), 0);
    assert.equal(await readme.getByAltText("Clock").evaluate((img) => img.height), 26);
    assert.ok(await readme.evaluate((el) => el.scrollWidth <= el.clientWidth));
    assert.equal(await page.getByTestId("extension-permissions").count(), 0);
    assert.equal(await page.getByTestId("plugin-field-city").count(), 0);
    await page.getByTestId("plugin-back").click();
    await pluginSettings();
    assert.equal(await readme.count(), 0);
    await page.getByTestId("plugin-field-city").fill("Shanghai");
    await page.getByTestId("plugin-save").click();
    await page.getByTestId("plugin-saved").waitFor();
    await page.getByTestId("plugin-back").click();
    await pluginSettings();
    await page.waitForFunction(
      () => document.querySelector('[data-testid="plugin-field-city"]')?.value === "Shanghai",
    );
    await page.getByTestId("plugin-back").click();
    assert.equal(await nav.count(), 0);
    await page.getByTestId("plugin-authorize").click();
    const activation = page.getByRole("dialog");
    await activation.getByText(/当前用户权限|as your user/i).waitFor();
    assert.match(await activation.innerText(), /fixture/);
    await activation
      .getByRole("button", { name: /启用|Enable/ })
      .last()
      .click();
    await action.and(page.locator('[aria-checked="true"]')).waitFor();
    await page.getByTestId("plugin-authorize").waitFor({ state: "detached" });
    if (!template) await page.getByTestId("plugin-retry").click();
    await nav.waitFor();
    await page.getByTestId("plugin-retry").waitFor({ state: "detached" });
    assert.equal(await page.getByTestId("plugin-status").count(), 0);
    assert.equal(await page.getByTestId("plugin-register").count(), 0);
    assert.equal(await page.getByTestId("extension-permissions").count(), 0);
    if (template) {
      await clockRow.getByTestId("plugin-details").click();
      await clockRow.getByText("clock-skill", { exact: true }).click();
      await clockRow.getByText("Clock instructions", { exact: true }).waitFor();
      await clockRow.getByText("/clock-report", { exact: true }).waitFor();
      await clockRow.getByText("fixture", { exact: true }).click();
      await clockRow.getByText("Check fixture", { exact: true }).waitFor();
      assert.equal(await clockRow.getByText("/clock", { exact: true }).count(), 0);
      await page.getByTestId("plugin-back").click();
      await page.keyboard.press(shortcut);
      await section("mcp").click();
      await page.getByTestId("plugin-origin").waitFor();
      for (const op of ["edit", "delete", "toggle"])
        assert.equal(await page.getByTestId("pi-mcp-" + op + "-fixture").count(), 0);
      await section("commands").click();
      await page.getByText("/clock-report", { exact: true }).waitFor();
      await section("skill").click();
      const skill = page.locator('[data-pi-skill="clock-skill"]');
      await skill.getByText("clock-skill", { exact: true }).click();
      await page.getByText("Clock instructions", { exact: true }).waitFor();
      await page.getByTestId("plugin-origin").click();
      await clockRow.getByText("/clock-report", { exact: true }).waitFor();
      assert.equal(await page.getByTestId("plugin-settings-search").isVisible(), false);
      await page.getByTestId("plugin-back").click();
      await page.getByText("Clock instructions", { exact: true }).waitFor();
      await back();
      await page
        .getByRole("button", { name: /^(新建任务|New task)/ })
        .first()
        .click();
      const editor = page.locator("[contenteditable=true]:visible").first();
      const label = (await nav.innerText()).trim();
      for (const method of ["add", "slash"]) {
        if (method === "add") {
          await page.locator("[data-composer-action-menu] button:visible").first().click();
          await page.getByTestId("add-plugins").click();
        } else {
          await editor.click();
          await page.keyboard.insertText("/clock-report");
        }
        const command = page.getByRole("option").filter({ hasText: "/clock-report" });
        await command.getByText(label, { exact: true }).waitFor();
        await command.click();
        const mention = editor.locator('[data-mention-category="commands"]');
        await mention.waitFor();
        assert.equal(await mention.getAttribute("data-mention-id"), "slash:clock-report");
        await editor.press(process.platform === "darwin" ? "Meta+a" : "Control+a");
        await editor.press("Backspace");
        await mention.waitFor({ state: "detached" });
      }
      await installed();
    }
    const label = (await nav.innerText()).trim();
    const query = page.getByTestId("pi-store-query");
    await query.fill(label);
    await page.locator("[data-builtin-plugin]").first().waitFor({ state: "detached" });
    await clockRow.waitFor();
    await query.clear();
    await clockRow.hover();
    assert.equal(await more.evaluate((el) => getComputedStyle(el).opacity), "1");
    const checkMenu = async () => {
      await more.click();
      const menu = page.getByRole("menu");
      await menu.getByTestId("plugin-settings").waitFor();
      assert.deepEqual(
        await menu.getByRole("menuitem").allTextContents(),
        chinese ? ["设置", "卸载"] : ["Settings", "Remove"],
      );
      await page.keyboard.press("Escape");
      await menu.waitFor({ state: "hidden" });
    };
    await checkMenu();
    const grantDialog = page.getByTestId("extension-grant-dialog");
    assert.equal(await grantDialog.count(), 0);
    assert.deepEqual(
      JSON.parse(await readFile(join(agent, "mcp.json"), "utf8")).mcpServers.fixture,
      { command: "node", args: ["mcp.cjs"], cwd: await realpath(fixture) },
    );
    await pluginSettings();
    await page.locator('main [data-extension-view-phase="running"]').waitFor();
    await back();
    await installed();
    await clockRow.getByTestId("plugin-details").click();
    await checkMenu();
    await page.getByTestId("plugin-open").click();
    await page.locator('[data-extension-view-phase="running"]').waitFor();
    if (template) {
      const label = await app.evaluate(async ({ webContents }) => {
        for (const contents of webContents.getAllWebContents()) {
          if (contents.getType() !== "webview") continue;
          for (const frame of contents.mainFrame.framesInSubtree) {
            if ((await frame.executeJavaScript("document.title")) !== "Clock") continue;
            return frame.executeJavaScript(`(async()=>{
              const start=performance.now();
              while(!document.querySelector("time")?.textContent){
                if(performance.now()-start>5000)throw new Error("Clock did not start");
                await new Promise(requestAnimationFrame);
              }
              return document.querySelector("span").textContent;
            })()`);
          }
        }
      });
      assert.match(label, /Shanghai/);
    }
    await page.locator("[data-side-pane-add-tab-trigger]:visible").click();
    const logs = page.getByTestId("side-pane-extension-logs-item");
    await logs.waitFor();
    const launcher = page.locator(".side-pane-open-tab-shell:visible");
    await launcher.getByRole("heading", { name: /快捷打开|Quick open/i }).waitFor();
    assert.ok(await launcher.evaluate((el) => el.scrollWidth <= el.clientWidth));
    await logs.press("Enter");
    await page.getByTestId("extension-logs").waitFor();
    await nav.click();
    await page.locator('[data-extension-view-phase="running"]:visible').waitFor();
    await page.keyboard.press(shortcut);
    await openSettings();

    // 插件页面在独立沙箱内，等待保存响应后再切换页面。
    const checkSettings = (save) =>
      app.evaluate(
        async ({ webContents }, { save, template }) => {
          const title = "Clock settings";
          for (const contents of webContents.getAllWebContents()) {
            if (contents.getType() !== "webview") continue;
            for (const frame of contents.mainFrame.framesInSubtree) {
              if ((await frame.executeJavaScript("document.title")) !== title) continue;
              return frame.executeJavaScript(`(async () => {
            const ready = async () => {
              const start = performance.now();
              while (document.querySelector("fieldset:disabled, input[type=checkbox]:disabled")) {
                if (performance.now() - start > 5000) throw new Error("Settings unavailable");
                await new Promise(requestAnimationFrame);
              }
            };
            await ready();
              if(!${template}){
              const grant = await window.ling.callTool("ask", {});
              if (!grant.structuredContent?.granted.includes("notifications")) throw new Error("Missing runtime grant");
              const uri="test://clock/status";
              const resource=await window.ling.readResource(uri);
              const [name,opened,closed]=resource.contents[0].text.split(" ");
              if(name!=="preferences"||Number(opened)!==Number(closed)+1||(!${save}&&Number(closed)<1))throw new Error("View lifecycle mismatch");
              const notified=new Promise(resolve=>{const off=window.ling.onResourceUpdated(key=>{if(key===uri){off();resolve()}})});
              await window.ling.subscribeResource(uri);
              await window.ling.callTool("notify",{});
              await Promise.race([notified,new Promise((_,reject)=>setTimeout(()=>reject(new Error("Resource notification missing")),5000))]);
              await window.ling.unsubscribeResource(uri);
              }
              const box = document.querySelector("input");
              if (${save}) box.click();
              await ready();
              return box.checked;
          })()`);
            }
          }
          throw new Error("Missing settings frame");
        },
        { save, template },
      );
    const [saved] = await Promise.all([
      checkSettings(true),
      !template && grantDialog.getByTestId("confirm-dialog-confirm").click(),
    ]);
    assert.equal(saved, true);
    await page.locator('[data-settings-section-nav="general"]').click();
    await openSettings();
    assert.equal(await checkSettings(false), true);
    await page
      .getByRole("button", { name: /返回工作区|Back to workspace/i })
      .first()
      .click();
    await installed();
    await checkMenu();
    await action.click();
    await action.and(page.locator('[aria-checked="false"]')).waitFor();
    assert.equal(
      JSON.parse(await readFile(join(agent, "settings.json"), "utf8")).packages[0].autoload,
      false,
    );
    assert.equal(
      JSON.parse(await readFile(join(agent, "mcp.json"), "utf8")).mcpServers?.fixture,
      undefined,
    );
    await nav.waitFor({ state: "detached" });
    await page.keyboard.press(shortcut);
    await page.locator('[data-settings-section-nav="general"]').waitFor();
    assert.equal(await settings.count(), 0);
  }
  assertNoTooltipWarnings();
  // 覆盖冷启动、插件清单变更和读取扩展日志，防止其他监听器把扩展通知误判为坏消息。
  const logsDir = join(home, ".ling/v2/logs");
  const logFiles = (await readdir(logsDir)).filter((file) => file.endsWith(".log"));
  const output = (
    await Promise.all(logFiles.map((file) => readFile(join(logsDir, file), "utf8")))
  ).join("\n");
  assert.ok(!output.includes("ling-test-exa-only"), "密钥进入日志");
  if (!web)
    assert.ok(/\[extension-host\] gen=\d+ status=running/.test(output), "扩展进程未进入运行状态");
  assert.ok(output.includes('[rpc:register] channel "pi-packages"'), "Pi 包服务没有注册");
  assert.ok(!output.includes('[rpc:register] channel "client-config"'), "仍在注册旧远程配置服务");
  assert.equal(output.match(/invalid host response message/g)?.length ?? 0, 0, "Host 消息校验误报");
} finally {
  await app?.close();
  await rm(home, { recursive: true, force: true });
}
