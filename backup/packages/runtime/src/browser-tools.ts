import type { BrowserCommand, BrowserCommandResult, BrowserControlPort } from "@ling/contracts";
import type { ExtensionAPI, ExtensionFactory } from "@earendil-works/pi-coding-agent";

type ToolParameters = Parameters<ExtensionAPI["registerTool"]>[0]["parameters"];

export interface BrowserToolTurnContext {
  sessionId: string;
  turnId?: string;
  signal: AbortSignal;
  browserControl?: BrowserControlPort;
}

const schema = (jsonSchema: Record<string, unknown>) => jsonSchema as unknown as ToolParameters;

const str = (description?: string) =>
  description ? { type: "string", description } : { type: "string" };
const num = (description?: string) =>
  description ? { type: "number", description } : { type: "number" };
const bool = (description?: string) =>
  description ? { type: "boolean", description } : { type: "boolean" };

async function resolveBrowserTarget(
  port: BrowserControlPort,
  ctx: BrowserToolTurnContext,
  requestedBrowserId?: string,
) {
  const browsers = await port.list({
    sessionId: ctx.sessionId,
    turnId: ctx.turnId,
    signal: ctx.signal,
  });
  if (!browsers.length) {
    throw new Error("No built-in browser backend is currently available.");
  }
  const selected = requestedBrowserId
    ? browsers.find((b) => b.id === requestedBrowserId)
    : (browsers.find((b) => b.type === "iab") ?? browsers[0]);
  if (!selected) {
    throw new Error(`Browser backend not found: ${requestedBrowserId}`);
  }
  return selected;
}

async function execBrowser(
  ctx: BrowserToolTurnContext,
  command: BrowserCommand,
  browserId?: string,
): Promise<{ browserId: string; result: BrowserCommandResult }> {
  const port = ctx.browserControl;
  if (!port) {
    throw new Error("Built-in browser control is not enabled for this session.");
  }
  const target = await resolveBrowserTarget(port, ctx, browserId);
  const result = await port.execute({
    browserId: target.id,
    browserGeneration: target.generation,
    sessionId: ctx.sessionId,
    turnId: ctx.turnId,
    command,
    signal: ctx.signal,
  });
  if (!result.ok) {
    const code = result.error?.code ?? "execution_error";
    const msg = result.error?.message ?? `Browser command "${command.method}" failed`;
    throw new Error(`[${code}] ${msg}`);
  }
  return { browserId: target.id, result };
}

function textResult(payload: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(payload, null, 2) }],
    details: payload,
  };
}

/**
 * 原生 Pi 内置浏览器工具扩展：直接经由 BrowserControlPort 驱动桌面内置 BrowserView（IAB），
 * 不再经过 node-repl-host MCP JS 沙箱。
 */
export function createDesktopBrowserExtension(
  getCurrent: () => BrowserToolTurnContext,
): ExtensionFactory {
  return (pi: ExtensionAPI) => {
    pi.registerTool({
      name: "browser_list",
      label: "List Browser Tabs",
      description:
        "List available built-in browser backends, controlled tabs, and open user tabs.",
      parameters: schema({
        type: "object",
        properties: { browserId: str("Optional browser backend ID.") },
      }),
      async execute(_id, raw) {
        const params = raw as { browserId?: string };
        const ctx = getCurrent();
        const port = ctx.browserControl;
        if (!port) throw new Error("Built-in browser control is not enabled for this session.");
        const backends = await port.list({
          sessionId: ctx.sessionId,
          turnId: ctx.turnId,
          signal: ctx.signal,
        });
        if (!backends.length) return textResult({ backends: [], tabs: [], userTabs: [] });
        const target = params.browserId
          ? backends.find((b) => b.id === params.browserId)
          : (backends.find((b) => b.type === "iab") ?? backends[0]);
        if (!target) throw new Error(`Browser backend not found: ${params.browserId}`);
        const [tabsRes, userTabsRes] = await Promise.all([
          port.execute({
            browserId: target.id,
            browserGeneration: target.generation,
            sessionId: ctx.sessionId,
            turnId: ctx.turnId,
            command: { method: "list" },
            signal: ctx.signal,
          }),
          port.execute({
            browserId: target.id,
            browserGeneration: target.generation,
            sessionId: ctx.sessionId,
            turnId: ctx.turnId,
            command: { method: "listUserTabs" },
            signal: ctx.signal,
          }),
        ]);
        return textResult({
          browserId: target.id,
          backend: target.type,
          backends: backends.map((b) => ({ browserId: b.id, backend: b.type, name: b.name })),
          tabs: tabsRes.ok ? (tabsRes.tabs ?? []) : [],
          userTabs: userTabsRes.ok ? (userTabsRes.userTabs ?? []) : [],
        });
      },
    });

    pi.registerTool({
      name: "browser_navigate",
      label: "Navigate Browser",
      description:
        "Navigate the built-in browser to a URL, or go back/forward/reload. Optionally open in a new tab.",
      parameters: schema({
        type: "object",
        properties: {
          action: { type: "string", enum: ["goto", "back", "forward", "reload"] },
          url: str("Target URL for goto action."),
          tabId: str("Target tab ID."),
          newTab: bool("Open a new tab before navigating to url."),
          browserId: str(),
        },
      }),
      async execute(_id, raw) {
        const params = raw as {
          action?: "goto" | "back" | "forward" | "reload";
          url?: string;
          tabId?: string;
          newTab?: boolean;
          browserId?: string;
        };
        const ctx = getCurrent();
        const action = params.action ?? "goto";
        let tabId = params.tabId;
        if (action === "goto") {
          if (!params.url) throw new Error("url is required for browser_navigate goto");
          if (params.newTab) {
            const created = await execBrowser(ctx, { method: "newTab" }, params.browserId);
            tabId = created.result.tab?.tabId ?? tabId;
          }
          const { browserId, result } = await execBrowser(
            ctx,
            { method: "navigate", url: params.url, ...(tabId ? { tabId } : {}) },
            params.browserId,
          );
          return textResult({ browserId, tabId, state: result.state, tab: result.tab });
        }
        const { browserId, result } = await execBrowser(
          ctx,
          { method: action, ...(tabId ? { tabId } : {}) },
          params.browserId,
        );
        return textResult({ browserId, tabId, state: result.state });
      },
    });

    pi.registerTool({
      name: "browser_snapshot",
      label: "Browser Snapshot",
      description:
        "Capture the current page title, URL, and interactive elements with refs for clicking or typing.",
      parameters: schema({
        type: "object",
        properties: {
          tabId: str(),
          maxElements: num(),
          includeHidden: bool(),
          browserId: str(),
        },
      }),
      async execute(_id, raw) {
        const params = raw as {
          tabId?: string;
          maxElements?: number;
          includeHidden?: boolean;
          browserId?: string;
        };
        const ctx = getCurrent();
        const { browserId, result } = await execBrowser(
          ctx,
          {
            method: "snapshot",
            ...(params.tabId ? { tabId: params.tabId } : {}),
            ...(params.maxElements !== undefined ? { maxElements: params.maxElements } : {}),
            ...(params.includeHidden !== undefined ? { includeHidden: params.includeHidden } : {}),
          },
          params.browserId,
        );
        return textResult({ browserId, snapshot: result.snapshot, state: result.state });
      },
    });

    pi.registerTool({
      name: "browser_screenshot",
      label: "Browser Screenshot",
      description: "Take a screenshot of the built-in browser page and return the PNG image.",
      parameters: schema({
        type: "object",
        properties: {
          tabId: str(),
          ref: str("Optional element ref to capture."),
          fullPage: bool(),
          browserId: str(),
        },
      }),
      async execute(_id, raw) {
        const params = raw as {
          tabId?: string;
          ref?: string;
          fullPage?: boolean;
          browserId?: string;
        };
        const ctx = getCurrent();
        const { browserId, result } = await execBrowser(
          ctx,
          {
            method: "screenshot",
            ...(params.tabId ? { tabId: params.tabId } : {}),
            ...(params.ref ? { ref: params.ref } : {}),
            ...(params.fullPage !== undefined ? { fullPage: params.fullPage } : {}),
          },
          params.browserId,
        );
        const summary = JSON.stringify({ browserId, state: result.state }, null, 2);
        const content: Array<
          { type: "text"; text: string } | { type: "image"; data: string; mimeType: string }
        > = [{ type: "text", text: summary }];
        if (result.image?.base64) {
          content.push({
            type: "image",
            data: result.image.base64,
            mimeType: result.image.mimeType,
          });
        }
        return { content, details: { browserId, state: result.state } };
      },
    });

    pi.registerTool({
      name: "browser_click",
      label: "Browser Click",
      description: "Click an element by ref (from browser_snapshot) or by viewport coordinates.",
      parameters: schema({
        type: "object",
        properties: {
          ref: str("Element ref from browser_snapshot."),
          x: num(),
          y: num(),
          button: { type: "string", enum: ["left", "right", "middle"] },
          doubleClick: bool(),
          tabId: str(),
          browserId: str(),
        },
      }),
      async execute(_id, raw) {
        const params = raw as {
          ref?: string;
          x?: number;
          y?: number;
          button?: "left" | "right" | "middle";
          doubleClick?: boolean;
          tabId?: string;
          browserId?: string;
        };
        const ctx = getCurrent();
        const { browserId, result } = await execBrowser(
          ctx,
          {
            method: "click",
            ...(params.ref ? { ref: params.ref } : {}),
            ...(params.x !== undefined ? { x: params.x } : {}),
            ...(params.y !== undefined ? { y: params.y } : {}),
            ...(params.button ? { button: params.button } : {}),
            ...(params.doubleClick !== undefined ? { doubleClick: params.doubleClick } : {}),
            ...(params.tabId ? { tabId: params.tabId } : {}),
          },
          params.browserId,
        );
        return textResult({ browserId, state: result.state });
      },
    });

    pi.registerTool({
      name: "browser_type",
      label: "Browser Type",
      description:
        "Fill an input element by ref, type text, or press a keyboard key in the built-in browser.",
      parameters: schema({
        type: "object",
        properties: {
          action: { type: "string", enum: ["fill", "type", "press"] },
          ref: str("Element ref from browser_snapshot."),
          text: str("Text to fill or type."),
          key: str("Key name for press action (e.g. Enter)."),
          tabId: str(),
          browserId: str(),
        },
      }),
      async execute(_id, raw) {
        const params = raw as {
          action?: "fill" | "type" | "press";
          ref?: string;
          text?: string;
          key?: string;
          tabId?: string;
          browserId?: string;
        };
        const ctx = getCurrent();
        const action = params.action ?? (params.key ? "press" : params.ref ? "fill" : "type");
        let command: BrowserCommand;
        if (action === "press") {
          if (!params.key) throw new Error("key is required for browser_type press");
          command = {
            method: "press",
            key: params.key,
            ...(params.ref ? { ref: params.ref } : {}),
            ...(params.tabId ? { tabId: params.tabId } : {}),
          };
        } else if (action === "fill") {
          if (!params.ref) throw new Error("ref is required for browser_type fill");
          command = {
            method: "fill",
            ref: params.ref,
            value: params.text ?? "",
            ...(params.tabId ? { tabId: params.tabId } : {}),
          };
        } else {
          command = {
            method: "type",
            text: params.text ?? "",
            ...(params.ref ? { ref: params.ref } : {}),
            ...(params.tabId ? { tabId: params.tabId } : {}),
          };
        }
        const { browserId, result } = await execBrowser(ctx, command, params.browserId);
        return textResult({ browserId, state: result.state });
      },
    });

    pi.registerTool({
      name: "browser_scroll",
      label: "Browser Scroll",
      description: "Scroll the built-in browser page or a specific element.",
      parameters: schema({
        type: "object",
        properties: {
          ref: str(),
          x: num(),
          y: num(),
          tabId: str(),
          browserId: str(),
        },
      }),
      async execute(_id, raw) {
        const params = raw as {
          ref?: string;
          x?: number;
          y?: number;
          tabId?: string;
          browserId?: string;
        };
        const ctx = getCurrent();
        const { browserId, result } = await execBrowser(
          ctx,
          {
            method: "scroll",
            ...(params.ref ? { ref: params.ref } : {}),
            ...(params.x !== undefined ? { x: params.x } : {}),
            ...(params.y !== undefined ? { y: params.y } : {}),
            ...(params.tabId ? { tabId: params.tabId } : {}),
          },
          params.browserId,
        );
        return textResult({ browserId, state: result.state });
      },
    });

    pi.registerTool({
      name: "browser_eval",
      label: "Browser Evaluate JS",
      description:
        "Evaluate a JavaScript expression in the active built-in browser page and return its JSON result.",
      parameters: schema({
        type: "object",
        required: ["expression"],
        properties: {
          expression: str("JavaScript expression to evaluate in the page."),
          tabId: str(),
          browserId: str(),
        },
      }),
      async execute(_id, raw) {
        const params = raw as { expression: string; tabId?: string; browserId?: string };
        const ctx = getCurrent();
        const { browserId, result } = await execBrowser(
          ctx,
          {
            method: "evaluate",
            expression: params.expression,
            ...(params.tabId ? { tabId: params.tabId } : {}),
          },
          params.browserId,
        );
        return textResult({ browserId, value: result.value, state: result.state });
      },
    });

    pi.registerTool({
      name: "browser_tabs",
      label: "Manage Browser Tabs",
      description: "Create, activate, claim a user tab, or close a tab in the built-in browser.",
      parameters: schema({
        type: "object",
        required: ["action"],
        properties: {
          action: { type: "string", enum: ["new", "activate", "close", "claim"] },
          tabId: str(),
          browserId: str(),
        },
      }),
      async execute(_id, raw) {
        const params = raw as {
          action: "new" | "activate" | "close" | "claim";
          tabId?: string;
          browserId?: string;
        };
        const ctx = getCurrent();
        let command: BrowserCommand;
        if (params.action === "new") {
          command = { method: "newTab" };
        } else if (params.action === "activate") {
          if (!params.tabId) throw new Error("tabId is required for activate");
          command = { method: "activateTab", tabId: params.tabId };
        } else if (params.action === "claim") {
          if (!params.tabId) throw new Error("tabId is required for claim");
          command = { method: "claimTab", tabId: params.tabId };
        } else {
          command = { method: "close", ...(params.tabId ? { tabId: params.tabId } : {}) };
        }
        const { browserId, result } = await execBrowser(ctx, command, params.browserId);
        return textResult({ browserId, tab: result.tab, tabs: result.tabs, state: result.state });
      },
    });
  };
}
