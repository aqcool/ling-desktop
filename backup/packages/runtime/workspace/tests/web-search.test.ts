import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const request = vi.fn<typeof fetch>();
const context = {
  model: {
    provider: "openai",
    api: "openai-responses",
    baseUrl: "https://api.openai.com/v1",
    id: "gpt-5",
  },
  modelRegistry: { getApiKeyAndHeaders: async () => ({ ok: true, apiKey: "fixture" }) },
} as unknown as ExtensionContext;
const exa = () =>
  Response.json({
    results: [{ title: "Exa result", url: "https://example.com", highlights: ["snippet"] }],
  });
let dir: string;
let web: typeof import("../../src/web-search.js");

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "ling-search-"));
  vi.stubEnv("PI_CODING_AGENT_DIR", dir);
  vi.stubEnv("EXA_API_KEY", "fixture");
  vi.stubGlobal("fetch", request.mockReset());
  web = await import("../../src/web-search.js");
});
afterEach(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
});

it.each([
  [
    "openai",
    "openai-responses",
    "https://api.openai.com/v1",
    "https://api.openai.com/v1/responses",
  ],
  [
    "openai-codex",
    "openai-codex-responses",
    "https://chatgpt.com/backend-api",
    "https://chatgpt.com/backend-api/codex/responses",
  ],
  [
    "azure",
    "azure-openai-responses",
    "https://test.openai.azure.com/openai/v1",
    "https://test.openai.azure.com/openai/v1/responses",
  ],
])(
  "uses the active %s model with hosted web_search before Exa",
  async (provider, api, baseUrl, url) => {
    const ctx = { ...context, model: { ...context.model!, provider, api, baseUrl } };

    request.mockResolvedValueOnce(
      Response.json({
        output: [
          {
            type: "web_search_call",
            action: { sources: [{ type: "url", url: "https://example.com" }] },
          },
          { type: "message", content: [{ type: "output_text", text: "Hosted answer" }] },
        ],
      }),
    );
    expect(await web.searchWeb("test", ctx)).toContain("Hosted answer");
    expect(request).toHaveBeenCalledTimes(1);
    expect(String(request.mock.calls[0][0])).toBe(url);
    expect(JSON.parse(String(request.mock.calls[0][1]?.body))).toMatchObject({
      model: "gpt-5",
      tools: [{ type: "web_search" }],
    });
  },
);

it("falls back once on a hosted search failure", async () => {
  request.mockResolvedValueOnce(new Response(null, { status: 503 })).mockResolvedValueOnce(exa());
  expect(await web.searchWeb("test", context)).toContain("Exa result");
  expect(request).toHaveBeenCalledTimes(2);
  expect(String(request.mock.calls[1][0])).toBe("https://api.exa.ai/search");
});

it("does not try other model credentials for unsupported models", async () => {
  request.mockResolvedValueOnce(exa());
  expect(await web.searchWeb("test", {} as ExtensionContext)).toContain("Exa result");
  expect(request).toHaveBeenCalledTimes(1);
  expect(String(request.mock.calls[0][0])).toBe("https://api.exa.ai/search");
});

it("uses Exa MCP without a key when the native result is empty", async () => {
  vi.stubEnv("EXA_API_KEY", undefined);
  request
    .mockResolvedValueOnce(Response.json({ output: [{ type: "web_search_call" }] }))
    .mockResolvedValueOnce(
      Response.json({ result: { content: [{ type: "text", text: await exa().text() }] } }),
    );
  expect(await web.searchWeb("test", context)).toContain("Exa result");
  expect(request).toHaveBeenCalledTimes(2);
  expect(new URL(String(request.mock.calls[1][0])).hostname).toBe("mcp.exa.ai");
  expect(JSON.stringify(request.mock.calls[1])).not.toContain("fixture");
});

it("uses the current Kimi Code account", async () => {
  const model = { ...context.model!, provider: "kimi-coding" };
  const auth = vi.fn(context.modelRegistry.getApiKeyAndHeaders);
  const ctx = {
    ...context,
    model,
    modelRegistry: { getApiKeyAndHeaders: auth, getAll: () => [{ ...model, id: "other" }, model] },
  } as ExtensionContext;
  request.mockResolvedValueOnce(
    Response.json({ search_results: [{ title: "Kimi result", url: "https://example.com" }] }),
  );
  expect(await web.searchWeb("test", ctx)).toContain("Kimi result");
  expect(request).toHaveBeenCalledTimes(1);
  expect(auth).toHaveBeenCalledExactlyOnceWith(model);
  expect(String(request.mock.calls[0][0])).toBe("https://api.kimi.com/coding/v1/search");
});

it("never falls back after cancellation", async () => {
  const controller = new AbortController();
  request.mockImplementationOnce(async () => {
    controller.abort();
    throw controller.signal.reason;
  });
  await expect(web.searchWeb("test", context, controller.signal)).rejects.toMatchObject({
    name: "AbortError",
  });
  expect(request).toHaveBeenCalledTimes(1);
});

it("reads bounded page text and refuses redirects to private addresses", async () => {
  request.mockResolvedValueOnce(
    new Response("<script>hidden</script><p>public &amp; visible</p>" + "a".repeat(50000), {
      headers: { "content-type": "text/html" },
    }),
  );
  const text = await web.readPage("https://1.1.1.1/");
  expect(text).toContain("public & visible");
  expect(text).not.toContain("hidden");
  expect(text.length).toBeLessThan(20000);
  request.mockResolvedValueOnce(Response.redirect("http://127.0.0.1/"));
  await expect(web.readPage("https://1.1.1.1/")).rejects.toThrow();
  expect(request).toHaveBeenCalledTimes(2);
});

it("仅当前模型时不向 Exa 发送查询", async () => {
  await expect(
    web.searchWeb("test", {} as ExtensionContext, undefined, { strategy: "model" }),
  ).rejects.toThrow(/model/i);
  expect(request).not.toHaveBeenCalled();
  request.mockResolvedValueOnce(new Response(null, { status: 503 }));
  await expect(web.searchWeb("test", context, undefined, { strategy: "model" })).rejects.toThrow();
  expect(request).toHaveBeenCalledTimes(1);
});
it("仅 Exa 时只使用本轮密钥，清除后回到上游配置", async () => {
  for (const exaApiKey of ["first-fixture", "next-fixture", undefined]) {
    request.mockResolvedValueOnce(exa());
    expect(
      await web.searchWeb("test", context, undefined, { strategy: "exa", exaApiKey }),
    ).toContain("Exa result");
    const [url, init] = request.mock.calls.at(-1)!;
    expect(String(url)).toBe("https://api.exa.ai/search");
    expect(new Headers(init?.headers).get("x-api-key")).toBe(exaApiKey ?? "fixture");
    if (exaApiKey) expect(init?.redirect).toBe("error");
  }
  expect(request).toHaveBeenCalledTimes(3);
  expect(process.env.EXA_API_KEY).toBe("fixture");
});
it("自动回退失败不向工具回显 Exa 凭据", async () => {
  request.mockResolvedValueOnce(new Response("sensitive-fixture", { status: 401 }));
  const result = web.searchWeb("test", {} as ExtensionContext, undefined, {
    strategy: "auto",
    exaApiKey: "sensitive-fixture",
  });
  await expect(result).rejects.toThrow(/401/);
  await expect(result).rejects.not.toThrow(/sensitive-fixture/);
});
