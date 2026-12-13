import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { once } from "node:events";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { Worker } from "node:worker_threads";
import { createInterface } from "node:readline";
import { test } from "node:test";
import { buildPiWorker } from "../build-desktop-pi.mjs";

test(
  "desktop worker includes Pi and V4 without loading the CLI, its loop or tool registry",
  { timeout: 30000 },
  async (t) => {
    const home = await mkdtemp(join(tmpdir(), "desktop-pi-worker-"));
    const outfile = join(home, "pi.cjs");
    t.after(() => rm(home, { recursive: true, force: true }));
    const { metafile } = await buildPiWorker({ outfile });
    const sources = Object.keys(metafile.inputs).map((path) => path.replaceAll("\\", "/"));
    assert.ok(sources.some((path) => path.endsWith("packages/runtime/src/session.ts")));
    assert.ok(sources.some((path) => path.endsWith("ling-protocol-v4/command-inbox.ts")));
    assert.ok(sources.some((path) => path.includes("@earendil-works/pi-coding-agent/")));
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
    const worker = new Worker(outfile, {
      argv: ["--stdio", "--prepare-storage", "--cwd", home],
      env: {
        HOME: home,
        USERPROFILE: home,
        LING_DATA_BASE_DIR: home,
        LING_SESSION_DB: dbPath,
        LING_STORAGE_DIR: home,
      },
      stdin: true,
      stdout: true,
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
  },
);

test("desktop CJS loads the Pi SDK and runs a model request without installed Pi assets", async () => {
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
    await rm(directory, { recursive: true, force: true });
  }
});
