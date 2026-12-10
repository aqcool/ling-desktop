import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { build } from "esbuild";
import {
  assertZodBundleIdentity,
  createZodDedupePlugin,
  readRootPackageVersion,
  resolveBuildAliases,
  resolveBuildOptions,
  resolveBuildExternal,
} from "../scripts/build.mjs";

async function withZodFixture(run) {
  const directory = await mkdtemp(join(tmpdir(), "zcode-zod-bundle-"));
  try {
    for (const [consumer, version] of [
      ["first", "4.6.5"],
      ["second", "4.6.5"],
      ["legacy", "3.25.76"],
    ]) {
      const packageRoot = join(directory, consumer, "node_modules", "zod");
      await mkdir(packageRoot, { recursive: true });
      await writeFile(
        join(packageRoot, "package.json"),
        JSON.stringify({
          name: "zod",
          version,
          type: "module",
          exports: {
            ".": { import: "./index.js", require: "./index.cjs" },
            "./v3": "./v3.js",
          },
        }),
      );
      await writeFile(
        join(packageRoot, "index.js"),
        `export const schema = {version: ${JSON.stringify(version)}, format: "esm"};`,
      );
      await writeFile(
        join(packageRoot, "index.cjs"),
        `exports.schema = {version: ${JSON.stringify(version)}, format: "cjs"};`,
      );
      await writeFile(join(packageRoot, "v3.js"), 'export const schema = {format: "compat-v3"};');
      await writeFile(
        join(directory, consumer, "entry.mjs"),
        'export {schema} from "zod"; export {schema as compat} from "zod/v3";',
      );
      await writeFile(join(directory, consumer, "entry.cjs"), 'module.exports = require("zod");');
    }
    const entry = join(directory, "entry.mjs");
    await writeFile(
      entry,
      `
      import {schema as first, compat as firstCompat} from "./first/entry.mjs";
      import {schema as second, compat as secondCompat} from "./second/entry.mjs";
      import {schema as legacy} from "./legacy/entry.mjs";
      import cjsFirst from "./first/entry.cjs";
      import cjsSecond from "./second/entry.cjs";
      export {first, second, legacy, firstCompat, secondCompat, cjsFirst, cjsSecond};
    `,
    );
    const options = {
      absWorkingDir: directory,
      entryPoints: [entry],
      bundle: true,
      write: false,
      metafile: true,
      platform: "node",
      format: "cjs",
      logLevel: "silent",
    };
    await run({ directory, options });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

test("Zod dedupe shares equal versions while preserving majors, subpaths and export conditions", async () => {
  await withZodFixture(async ({ options }) => {
    const result = await build({
      ...options,
      plugins: [createZodDedupePlugin({ expectedV4Version: "4.6.5" })],
    });
    const context = { module: { exports: {} } };
    runInNewContext(result.outputFiles[0].text, context);
    const { first, second, legacy, firstCompat, secondCompat, cjsFirst, cjsSecond } =
      context.module.exports;
    assert.equal(first, second);
    assert.equal(firstCompat, secondCompat);
    assert.equal(firstCompat.format, "compat-v3");
    assert.notEqual(first, firstCompat);
    assert.notEqual(first, legacy);
    assert.equal(legacy.version, "3.25.76");
    assert.equal(cjsFirst.schema, cjsSecond.schema);
    assert.notEqual(first, cjsFirst.schema);
    assert.equal(first.format, "esm");
    assert.equal(cjsFirst.schema.format, "cjs");
  });
});

test("Zod metafile gate rejects duplicate physical packages even when versions match", async () => {
  await withZodFixture(async ({ directory, options }) => {
    const result = await build(options);
    await assert.rejects(
      assertZodBundleIdentity(result.metafile, {
        workingDirectory: directory,
        expectedV4Version: "4.6.5",
      }),
      /Duplicate Zod 4\.6\.5/,
    );
  });
});

test("Zod bundle rejects an unexpected v4 version without rewriting it across versions", async () => {
  await withZodFixture(async ({ options }) => {
    await assert.rejects(
      build({ ...options, plugins: [createZodDedupePlugin({ expectedV4Version: "4.4.3" })] }),
      /Expected Zod v4 4\.4\.3/,
    );
  });
});

test("Zod resolver preserves missing-export failures", async () => {
  await withZodFixture(async ({ directory, options }) => {
    await writeFile(join(directory, "first", "entry.mjs"), 'export * from "zod/not-exported";');
    await assert.rejects(
      build({ ...options, plugins: [createZodDedupePlugin({ expectedV4Version: "4.6.5" })] }),
      /zod\/not-exported/,
    );
  });
});

test("reads CLI build version from the repository root package", async () => {
  const directory = await mkdtemp(join(tmpdir(), "zcode-root-version-"));

  try {
    await mkdir(join(directory, "packages", "cli"), {
      recursive: true,
    });
    await writeFile(join(directory, "package.json"), JSON.stringify({ version: "9.8.7" }));
    await writeFile(
      join(directory, "packages", "cli", "package.json"),
      JSON.stringify({ version: "1.2.3" }),
    );

    assert.equal(
      await readRootPackageVersion({
        root: directory,
      }),
      "9.8.7",
    );
  } finally {
    await rm(directory, {
      force: true,
      recursive: true,
    });
  }
});

test("rejects missing root package versions during CLI builds", async () => {
  const directory = await mkdtemp(join(tmpdir(), "zcode-root-version-"));

  try {
    await writeFile(join(directory, "package.json"), JSON.stringify({ name: "zcode-cli" }));

    await assert.rejects(
      readRootPackageVersion({
        root: directory,
      }),
      /Root package\.json must define a non-empty string version/,
    );
  } finally {
    await rm(directory, {
      force: true,
      recursive: true,
    });
  }
});

test("desktop agent builds minify the app-facing JS bundle", () => {
  assert.deepEqual(resolveBuildOptions([]), {
    minify: false,
    sourcemap: true,
  });
  assert.deepEqual(resolveBuildOptions(["--desktop-agent"]), {
    minify: true,
    sourcemap: false,
  });
  assert.deepEqual(resolveBuildOptions(["--desktop-agent"], { ZCODE_E2E_COVERAGE: "1" }), {
    minify: false,
    sourcemap: true,
  });
});

test("CLI bundle externalizes native koffi so esbuild does not parse platform .node files", () => {
  assert.ok(resolveBuildExternal().includes("koffi"));
});

test("every shared package export has an exact build alias, including SQLite migrations", async () => {
  const shared = JSON.parse(
    await readFile(new URL("../../../../../packages/shared/package.json", import.meta.url), "utf8"),
  );
  const rootDirectory = resolve("/repo/apps/zcode-cli");
  const aliases = resolveBuildAliases({ rootDirectory });
  for (const [subpath, target] of Object.entries(shared.exports)) {
    const name = subpath === "." ? "@zcode/shared" : `@zcode/shared/${subpath.slice(2)}`;
    assert.equal(aliases[name], resolve(rootDirectory, "../../packages/shared", target));
    if (subpath !== ".")
      assert.ok(Object.keys(aliases).indexOf(name) < Object.keys(aliases).indexOf("@zcode/shared"));
  }
});

test("CLI bundles session migrations through the shared sqlite subpath", async () => {
  const result = await build({
    entryPoints: [
      fileURLToPath(
        new URL("../../adapters/src/storage/session-store/migration-runner.ts", import.meta.url),
      ),
    ],
    alias: resolveBuildAliases(),
    bundle: true,
    platform: "node",
    format: "cjs",
    write: false,
    metafile: true,
    logLevel: "silent",
  });

  assert.equal(
    Object.keys(result.metafile.inputs).filter((path) =>
      path.endsWith("/shared/src/sqlite-migrations/index.ts"),
    ).length,
    1,
  );
  assert.ok(
    Object.values(result.metafile.outputs).every((output) =>
      output.imports.every((entry) => entry.path !== "@zcode/shared/sqlite-migrations"),
    ),
  );
});

test("built CLI embeds the compact registry without a runtime Fig dependency", async (t) => {
  let bundle;
  try {
    bundle = await readFile(new URL("../dist/zcode.cjs", import.meta.url), "utf8");
  } catch {
    t.skip("build the CLI before running the bundle content gate");
    return;
  }

  assert.match(bundle, /"@commercelayer\/cli"\s*:/);
  assert.match(bundle, /(?:"git"|git)\s*:\s*\[\["git"\]/);
  assert.doesNotMatch(bundle, /node_modules\/@withfig\/autocomplete/);
  assert.doesNotMatch(bundle, /@withfig\/autocomplete\/build/);
});

test("request security subpath bundles through its edition entry", async () => {
  const result = await build({
    stdin: {
      contents: 'import * as security from "@zcode/shared/request-security"; export { security };',
      resolveDir: resolve(import.meta.dirname, ".."),
    },
    alias: resolveBuildAliases(),
    bundle: true,
    platform: "node",
    format: "esm",
    write: false,
    metafile: true,
  });
  assert.ok(
    Object.keys(result.metafile.inputs).some((path) =>
      path.endsWith("shared/src/request-security-edition/index.ts"),
    ),
  );
});

test("CLI leaves system keyring native loading to the runtime", () => {
  assert.ok(resolveBuildExternal().includes("@napi-rs/keyring"));
});

test("desktop CJS loads the Pi SDK and runs a model request without installed Pi assets", async () => {
  const { cjsModuleUrl } = await import("../scripts/build.mjs");
  const directory = await mkdtemp(join(tmpdir(), "desktop-pi-bundle-"));
  try {
    const agentDir = join(directory, "agent");
    await mkdir(join(agentDir, "extensions"), { recursive: true });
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
    await build({
      entryPoints: [resolve(import.meta.dirname, "../../bootstrap/src/app/desktop-pi.ts")],
      outfile,
      bundle: true,
      platform: "node",
      format: "cjs",
      target: "node22",
      ...cjsModuleUrl,
    });
    const { runDesktopSession } = await import(outfile);
    for (const [type, path] of [
      ["openai-chat-completions", "/v1/chat/completions"],
      ["openai-responses", "/v1/responses"],
    ]) {
      let calls = 0;
      const baseUrl = "https://fixture.test/v1";
      await runDesktopSession(
        {
          cwd: directory,
          sessionId: "bundle",
          history: [],
          prompt: "hello",
          readOnly: type === "openai-responses",
          signal: new AbortController().signal,
          model: {
            providerId: "fixture",
            modelId: "fixture",
            properties: { contextWindow: 64000, inputFormat: { supportsImage: true } },
            optionSpecs: { maxOutputTokens: { max: 4096 } },
          },
          async prepare(prompt, tools) {
            assert.ok(prompt.length > 0);
            assert.ok(tools.some((t) => t.name === "read"));
            assert.equal(
              tools.some((t) => t.name === "bash"),
              type !== "openai-responses",
            );
            assert.equal(
              tools.some((t) => t.name === "bundle_tool"),
              type !== "openai-responses",
            );
            const messages = [
              { role: "system", content: "fixture instructions" },
              { role: "user", content: "hello" },
              {
                role: "assistant",
                content: [
                  {
                    type: "reasoning",
                    text: "summary",
                    providerOptions: {
                      openai: { itemId: "rs_1", reasoningEncryptedContent: "opaque" },
                    },
                  },
                  { type: "text", text: "previous" },
                ],
              },
              { role: "user", content: "next" },
            ];
            return {
              messages,
              async submit(stream) {
                let answer = "";
                for await (const part of stream({
                  maxTokens: 4096,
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
                        if (type === "openai-responses") {
                          assert.equal(body.instructions, "fixture instructions");
                          assert.deepEqual(body.include, ["reasoning.encrypted_content"]);
                          assert.equal(
                            body.input.find((part) => part.type === "reasoning")?.encrypted_content,
                            "opaque",
                          );
                        } else assert.ok(!JSON.stringify(body).includes("opaque"));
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
            };
          },
        },
        { type, baseUrl },
        undefined,
        undefined,
        agentDir,
      );
      assert.equal(calls, 1);
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
