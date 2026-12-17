import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readdir, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { once } from "node:events";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { Worker } from "node:worker_threads";
import { createInterface } from "node:readline";
import { test } from "node:test";
import { buildPiWorker, buildSandboxRunner } from "../build-desktop-pi.mjs";

test("桌面开发构建各自发布就绪标记，普通打包不发布", async (t) => {
  const home = await mkdtemp(join(tmpdir(), "desktop-ready-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  await mkdir(join(home, "out", "extension-host"), { recursive: true });
  // 在子进程中执行真实 tsup 配置的回调，避免修改开发窗口正在使用的 out。
  const check = `
    import assert from "node:assert/strict";
    import { readdir, readFile } from "node:fs/promises";
    import configs from "./apps/desktop/tsup.config.ts";
    process.chdir(process.argv[1]);
    const expected = ["extension-host"];
    for (const name of ["main", "host", "preload", "extension-host"]) {
      const target = configs.find((config) => config.name === name);
      assert.ok(target);
      await target.onSuccess?.();
      if (name === "extension-host") {
        const pkg = JSON.parse(await readFile("out/extension-host/package.json", "utf8"));
        assert.equal(pkg.type, "module");
      }
      if (process.argv.includes("--watch")) expected.push("." + name + "-build-ready");
      assert.deepEqual((await readdir("out")).sort(), expected.sort());
    }
  `;
  for (const flags of [[], ["--watch"]]) {
    await promisify(execFile)(
      process.execPath,
      ["--import", "tsx", "--input-type=module", "-e", check, "--", home, ...flags],
      { cwd: new URL("../../", import.meta.url) },
    );
  }
});

test(
  "desktop worker includes Pi and V4 without loading the CLI, its loop or tool registry",
  { timeout: 30000 },
  async (t) => {
    const home = await mkdtemp(join(tmpdir(), "desktop-pi-worker-"));
    const outfile = join(home, "pi.cjs");
    t.after(() => rm(home, { recursive: true, force: true }));
    const { metafile } = await buildPiWorker({ outfile });
    assert.doesNotMatch(await readFile(outfile, "utf8"), /z[- ]?code compatibility fallback/i);
    const sources = Object.keys(metafile.inputs).map((path) => path.replaceAll("\\", "/"));
    assert.ok(
      !sources.some((path) =>
        /\/(runner-attribution|openrouter-attribution|official-coding-plan-gateway)\.ts$/.test(
          path,
        ),
      ),
    );
    assert.ok(sources.some((path) => path.endsWith("/pi-web-access/exa.ts")));
    assert.deepEqual(
      sources.filter((path) =>
        /\/pi-web-access\/(dist\/|index\.|pdf-|youtube|video-|extract\.)/.test(path),
      ),
      [],
    );
    const retiredModules = [
      "/workspace/src/plugins.ts",
      "/workspace/src/plugin-resolution.ts",
      "/workspace/src/app/bundled-plugins.ts",
      "/workspace/src/process/plugin-host-command.ts",
      "/workspace/src/ling-protocol/plugins.ts",
      "/workspace/src/ling-protocol/plugin-install-interaction.ts",
      "/workspace/src/plugin-discovery/",
      "/workspace/src/plugin-startup-budget/",
      "/adapters/src/plugins/",
      "/adapters/src/mcp/",
      "/session/src/mcp/",
      "/workspace/src/ling-protocol/mcp-ui/",
      "/contracts/src/interfaces/mcp.port.ts",
    ];
    assert.deepEqual(
      sources.filter((path) => retiredModules.some((entry) => path.includes(entry))),
      [],
    );
    assert.ok(sources.some((path) => path.endsWith("packages/runtime/src/session.ts")));
    assert.ok(sources.some((path) => path.endsWith("ling-protocol-v4/command-inbox.ts")));
    assert.ok(sources.some((path) => path.includes("@earendil-works/pi-coding-agent/")));
    assert.ok(sources.some((path) => path.endsWith("/pi-ai/dist/auth/oauth/google-ai-ultra.js")));
    assert.deepEqual(
      sources.filter((path) =>
        /\/agent\/turn-machine\.[jt]s$|tools\/ling-cli\/|\/methods\/turn-loop\.[jt]s$|\/tool\/handlers\/index\.[jt]s$/.test(
          path,
        ),
      ),
      [],
    );

    const version = await promisify(execFile)(process.execPath, [outfile, "--version"]);
    const manifest = JSON.parse(
      await readFile(new URL("../../package.json", import.meta.url), "utf8"),
    );
    assert.equal(version.stdout.trim(), manifest.version);
    const dbPath = join(home, "session.sqlite");
    const workerOptions = {
      env: {
        HOME: home,
        USERPROFILE: home,
        LING_DATA_BASE_DIR: home,
        LING_SESSION_DB: dbPath,
        LING_STORAGE_DIR: home,
      },
      stdin: true,
      stdout: true,
    };
    const worker = new Worker(outfile, {
      ...workerOptions,
      argv: ["--stdio", "--prepare-storage", "--cwd", home],
    });
    t.after(() => worker.terminate());
    const exit = once(worker, "exit");
    const frames = [];
    for await (const line of createInterface({ input: worker.stdout })) {
      const frame = JSON.parse(line);
      frames.push(frame.method);
      if (frame.method === "startup/storagePath") {
        assert.equal(frame.params.path, dbPath);
        worker.stdin.write(JSON.stringify({ method: "startup/storagePathReady" }) + "\n");
      }
      if (frame.method === "startup/storagePrepared") worker.stdin.end();
    }
    assert.equal(frames[0], "startup/storagePath");
    assert.equal(frames.at(-1), "startup/storagePrepared");
    assert.deepEqual(await exit, [0]);

    const runtime = new Worker(outfile, { ...workerOptions, argv: ["--stdio", "--cwd", home] });
    t.after(() => runtime.terminate());
    const methods = ["mcp/list", "plugins/list", "plugins/overview", "plugins/marketplace/list"];
    const pending = new Set(methods);
    for (const method of methods) {
      runtime.stdin.write(JSON.stringify({ id: method, method, params: {} }) + "\n");
    }
    for await (const line of createInterface({ input: runtime.stdout })) {
      const frame = JSON.parse(line);
      if (!pending.delete(frame.id)) continue;
      assert.equal(frame.error?.code, -32601, frame.id);
      if (!pending.size) break;
    }
    assert.deepEqual([...pending], []);
  },
);

test("desktop CJS derives Google AI Ultra OAuth headers without sibling SDK files", async (t) => {
  const home = await mkdtemp(join(tmpdir(), "desktop-pi-oauth-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  const outfile = join(home, "pi.cjs");
  await buildPiWorker({
    outfile,
    entryPoint: "packages/runtime/adapters/src/model/pi-model-runtime.ts",
  });
  const providerId = "google-ai-ultra";
  await writeFile(
    join(home, "auth.json"),
    JSON.stringify({
      [providerId]: {
        type: "oauth",
        access: "offline-fixture",
        refresh: "unused",
        expires: Date.now() + 3600000,
      },
    }),
  );
  const { openPiModel } = await import(pathToFileURL(outfile).href);
  const { runtime, selected } = await openPiModel(providerId, "gemini-4-neon", home);
  const result = await runtime.getAuth(selected);
  assert.equal(result?.auth.headers?.Authorization, "Bearer offline-fixture");
});

test("desktop CJS loads the Pi SDK and runs a model request without installed Pi assets", async () => {
  const directory = await mkdtemp(join(tmpdir(), "desktop-pi-bundle-"));
  const previousAgentDir = process.env.PI_CODING_AGENT_DIR;
  try {
    const agentDir = join(directory, "agent");
    process.env.PI_CODING_AGENT_DIR = agentDir;
    await mkdir(join(agentDir, "extensions"), { recursive: true });
    await writeFile(
      join(agentDir, "mcp.json"),
      JSON.stringify({
        mcpServers: {
          fixture: {
            command: process.execPath,
            args: [join(import.meta.dirname, "fixtures", "pi-mcp-stdio.cjs")],
            exposure: "direct",
          },
        },
      }),
    );
    await writeFile(
      join(agentDir, "extensions", "bundle.ts"),
      `
      import { Type } from "typebox";
      import { defineTool } from "@earendil-works/pi-coding-agent";
      export default function (pi: any) {
        pi.registerTool(defineTool({name:"bundle_tool",label:"Bundle",description:"Bundle tool", parameters:Type.Object({}), async execute(){return {content:[],details:{}}}}));
      }`,
    );
    const outfile = join(directory, "pi.cjs");
    await buildPiWorker({ outfile, entryPoint: "packages/runtime/src/index.ts" });
    const { createPiRuntime } = await import(pathToFileURL(outfile).href);
    for (const [type, path] of [
      ["openai-chat-completions", "/v1/chat/completions"],
      ["openai-responses", "/v1/responses"],
    ]) {
      let calls = 0;
      const baseUrl = "https://fixture.test/v1";
      const publications = [];
      const runtime = createPiRuntime(async (entries, branch, turn) => {
        publications.push({ entries, branch, turn });
        return "published";
      });
      const turn = await runtime.run(
        {
          cwd: directory,
          sessionId: "bundle",
          compactWindow: 48000,
          compactReserve: 8192,
          prompt: "hello",
          readOnly: type === "openai-responses",
          signal: new AbortController().signal,
          model: {
            providerId: "fixture",
            modelId: "fixture",
            properties: { contextWindow: 64000, inputFormat: { supportsImage: true } },
            optionSpecs: { maxOutputTokens: { max: 4096 } },
          },
          inputContext: [{ role: "user", content: "hello" }],
          userMessageId: "bundle-user",
          takeSteering: () => [],
          canUseTool: () => true,
          async projectRequest(messages, tools, stream, context) {
            assert.deepEqual(context, { contextWindow: 48000, autoCompactThresholdTokens: 39808 });
            assert.ok(messages.length > 0);
            assert.ok(tools.some((t) => t.name === "read"));
            assert.equal(
              tools.some((t) => t.name === "bash"),
              type !== "openai-responses",
            );
            assert.equal(
              tools.some((t) => t.name === "bundle_tool"),
              type !== "openai-responses",
            );
            assert.equal(
              tools.some((t) => t.name === "mcp__fixture__ping"),
              type !== "openai-responses",
            );
            let answer = "";
            for await (const part of stream({
              maxTokens: 4096,
              providerRetries: 0,
              maxRetryDelayMs: 0,
              attempt: () => ({
                signal: new AbortController().signal,
                next: (iterator) => iterator.next(),
                complete() {},
                failed(error) {
                  throw error;
                },
                dispose() {},
                open: async () => ({
                  baseUrl,
                  kind: type === "openai-responses" ? "openai" : "openai-compatible",
                  modelId: "fixture",
                  apiKey: "!literal-fixture",
                  chatGptSubscription: type === "openai-responses",
                  fetch: async (url, init) => {
                    calls++;
                    const req = new Request(url, init);
                    assert.equal(new URL(req.url).pathname, path);
                    assert.equal(req.headers.get("authorization"), "Bearer !literal-fixture");
                    const body = await req.json();
                    assert.equal(body.model, "fixture");
                    assert.equal(body.stream, true);
                    const item = {
                      type: "message",
                      id: "msg_1",
                      role: "assistant",
                      content: [{ type: "output_text", text: "ok", annotations: [] }],
                    };
                    const events =
                      type === "openai-responses"
                        ? [
                            {
                              type: "response.output_item.added",
                              output_index: 0,
                              item: { ...item, content: [] },
                            },
                            {
                              type: "response.output_text.delta",
                              output_index: 0,
                              delta: "ok",
                            },
                            { type: "response.output_item.done", output_index: 0, item },
                            {
                              type: "response.completed",
                              response: {
                                id: "resp_1",
                                status: "completed",
                                output: [item],
                                usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 },
                              },
                            },
                          ]
                        : [
                            {
                              id: "chat_1",
                              model: "fixture",
                              object: "chat.completion.chunk",
                              choices: [
                                {
                                  index: 0,
                                  delta: { role: "assistant", content: "ok" },
                                  finish_reason: "stop",
                                },
                              ],
                            },
                          ];
                    return new Response(
                      events.map((e) => "data: " + JSON.stringify(e) + "\n\n").join("") +
                        "data: [DONE]\n\n",
                      { headers: { "content-type": "text/event-stream" } },
                    );
                  },
                }),
              }),
            }))
              if (part.type === "text_delta") answer += part.text;
            assert.equal(answer, "ok");
            return "accepted";
          },
        },
        { type, baseUrl },
        JSON.stringify({
          type: "session",
          version: 3,
          id: "bundle",
          cwd: directory,
          timestamp: new Date().toISOString(),
        }) + "\n",
        undefined,
        agentDir,
      );
      const commit = turn.commit();
      assert.equal(turn.commit(), commit);
      await commit;
      assert.equal(publications.length, 1);
      assert.deepEqual(publications[0].turn, { inputId: "bundle-user" });
      assert.ok(publications[0].entries.length > 0);
      await runtime.close();
      assert.equal(calls, 1);
    }
  } finally {
    if (previousAgentDir === undefined) delete process.env.PI_CODING_AGENT_DIR;
    else process.env.PI_CODING_AGENT_DIR = previousAgentDir;
    await rm(directory, { recursive: true, force: true });
  }
});

test("桌面 Pi 和安装包不再依赖额外的模型目录", async (t) => {
  const home = await mkdtemp(join(tmpdir(), "ling-provider-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  for (const environment of ["test", "production"]) {
    const output = join(home, environment);
    const { stdout } = await promisify(execFile)(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `import config from "./apps/desktop/electron-builder.config.js";
         import { prepareAgentBundle } from "./apps/desktop/scripts/prepare-agent-node-bundle.mjs";
         await prepareAgentBundle(process.argv[1]);
         process.stdout.write(String(config.extraResources.some(r=>r.to?.startsWith("config/provider"))));`,
        output,
      ],
      { env: { ...process.env, LING_ENV: environment } },
    );
    assert.equal(stdout, "false");
    await assert.rejects(readFile(join(output, "config/provider/ling-builtin.json")), {
      code: "ENOENT",
    });
    assert.equal(JSON.parse(await readFile(join(output, "bundle.json"), "utf8")).entry, "pi.cjs");
    if (process.platform === "darwin" && environment === "test") {
      const runner = join(output, "pi-sandbox.cjs");
      const check = (path) =>
        promisify(execFile)(process.execPath, [runner, "--check"], {
          cwd: home,
          env: { HOME: home, PATH: path },
        });
      assert.deepEqual(JSON.parse((await check("/usr/bin:/bin")).stdout), []);
      assert.deepEqual(JSON.parse((await check("/nonexistent")).stdout), ["shell"]);
      const cwd = join(home, "sandbox workspace");
      await mkdir(cwd);
      for (const mode of ["--plugin", "--mcp"]) {
        await assert.rejects(
          promisify(execFile)(process.execPath, [runner, mode], { cwd }),
          /无效的命令沙箱模式/,
        );
      }
      const { stdout: result } = await promisify(execFile)(
        process.execPath,
        [
          join(output, "pi-sandbox.cjs"),
          "--workspace",
          "echo ok > allowed && cat allowed; echo blocked > ../blocked || true",
        ],
        { cwd },
      );
      assert.equal(result.trim(), "ok");
      await assert.rejects(
        promisify(execFile)(
          process.execPath,
          [join(output, "pi-sandbox.cjs"), "--workspace", "echo bad > skipped"],
          { cwd, env: { HOME: home, PATH: "/nonexistent" } },
        ),
        /Pi sandbox.*env/,
      );
      await assert.rejects(readFile(join(cwd, "skipped")), { code: "ENOENT" });
      await assert.rejects(readFile(join(home, "blocked")), { code: "ENOENT" });
    }
  }
});

test("发行声明保留生产依赖的许可和工作区包路径", async () => {
  const { collectWorkspaceMaterials } = await import("../distribution.mjs");
  const { notices, packageDirs } = await collectWorkspaceMaterials();
  assert.equal(packageDirs.get("@ling/server"), join(import.meta.dirname, "../../packages/server"));
  assert.match(notices, /zod@4\./);
  assert.match(notices, /Permission is hereby granted/);
  assert.ok(!notices.includes(import.meta.dirname));
});

test("桌面安装包包含四款 Ling 透明图标，外观页使用同名小图", async () => {
  const { default: config } = await import("../../apps/desktop/electron-builder.config.js");
  const resource = config.extraResources.find((entry) => entry.to === "application-icons");
  assert.ok(resource);
  for (const name of ["fold-indigo", "fold-coral", "relay-dark", "relay-light"]) {
    for (const [dir, size] of [
      ["apps/desktop/" + resource.from, 1024],
      ["packages/ui/src/assets/application-icons", 144],
    ]) {
      const png = await readFile(new URL("../../" + dir + "/" + name + ".png", import.meta.url));
      assert.equal(png.readUInt32BE(16), size);
      assert.equal(png.readUInt32BE(20), size);
      assert.equal(png[25], 6);
    }
  }
});

test("Windows MXC 随桌面沙箱独立打包，仅包含目标架构", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "ling mxc "));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const arch of ["x64", "arm64"]) {
    const cwd = join(root, arch);
    const outfile = join(cwd, "pi-sandbox.cjs");
    await buildSandboxRunner({ outfile, os: "win32", arch });
    const files = await readdir(cwd, { recursive: true });
    assert.deepEqual(
      files.filter((f) => f.endsWith(".dll")).map((f) => f.replaceAll("\\", "/")),
      ["node_modules/@microsoft/mxc-sdk/bin/" + arch + "/mxc_ffi.dll"],
    );
    const bindings = files.filter((f) => f.endsWith(".node"));
    assert.equal(bindings.length, 1);
    assert.ok(bindings[0].includes("koffi-win32-" + arch));
    assert.ok(!files.some((f) => f.endsWith("srt-win.exe")));
    assert.ok(!files.includes(join("node_modules", "koffi", "package.json")));
    // 即使主机不具备 BaseContainer，也不能让 SDK 缺件被误认为平台不支持。
    await promisify(execFile)(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `
      import { createRequire } from "node:module";
      const fromSdk = createRequire(import.meta.resolve("@microsoft/mxc-sdk/v1"));
      for (const dep of ["semver", "@koromix/koffi-win32-" + process.argv[1]]) fromSdk.resolve(dep);
      if (process.platform === "win32" && process.arch === process.argv[1]) {
        await import("@microsoft/mxc-sdk/v1");
      }
    `,
        arch,
      ],
      { cwd },
    );
    if (process.platform !== "win32" || arch !== process.arch) continue;
    const run = (...args) =>
      promisify(execFile)(process.execPath, [outfile, ...args], { cwd, timeout: 30000 });
    const issues = JSON.parse((await run("--check")).stdout);
    if (issues.length) {
      assert.deepEqual(issues, ["mxc"]);
      await assert.rejects(run("--workspace", "Set-Content marker bad"), /Pi sandbox/);
      await assert.rejects(readFile(join(cwd, "marker")), { code: "ENOENT" });
      continue;
    }
    await writeFile(join(cwd, "original"), "unchanged");
    await writeFile(join(cwd, ".env"), "blocked");
    assert.match(
      (await run("--readonly", "Set-Content original bad; Get-Content original")).stdout,
      /unchanged/,
    );
    await run(
      "--workspace",
      "Set-Content marker ok; Set-Content .env bad; Set-Content ../outside bad; exit 0",
    );
    assert.match(await readFile(join(cwd, "marker"), "utf8"), /ok/);
    assert.equal(await readFile(join(cwd, ".env"), "utf8"), "blocked");
    await assert.rejects(readFile(join(root, "outside")), { code: "ENOENT" });
  }
});
