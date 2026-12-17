# @ling-dev/plugin-api

Type definitions for Ling plugin extensions. The package has types only; it has no runtime code.

Ling 插件扩展代码用的类型包。只有类型，没有运行时代码。

仓库提供[可直接安装的时钟模板](../../examples/pi-desktop/README.md)，包含 Pi 命令、独立桌面入口、设置页、资源订阅和释放。

## Install

```sh
npm install --save-dev @ling-dev/plugin-api
```

## Entries

| Import                             | Types                                                        |
| ---------------------------------- | ------------------------------------------------------------ |
| `@ling-dev/plugin-api`             | `ExtensionContext`, `Disposable`, scopes, views, error codes |
| `@ling-dev/plugin-api/manifest`    | The manifest `extension` key, slots, grants                  |
| `@ling-dev/plugin-api/sessions`    | Session projection, session action inputs and results        |
| `@ling-dev/plugin-api/protocol-v4` | Conversation rows, context composition, generation metrics   |

```ts
import type { ExtensionContext } from "@ling-dev/plugin-api";

export function activate(ctx: ExtensionContext): void {
  ctx.commands.register("hello", () => ctx.log.info("hello"));
}
```

Use `import type` only. The package has no JavaScript.

## Desktop entry in a Pi package

Use `package.json` → `ling.desktop` for the desktop manifest. Keep the Pi entry in `pi.extensions`. Install at user scope. Confirming trust during installation enables a basic desktop entry. Review extra permissions or changes under Installed. Review bundled MCP servers when enabling the plugin. They follow the plugin switch. A view with `scope: "app"` can appear in settings. Its backend can save preferences in `ctx.extension.dataPath`.

```json
{
  "ling": {
    "desktop": {
      "extension": {
        "engines": { "ling": "^2.0.0" },
        "main": "desktop.mjs",
        "contributes": {
          "views": [{ "id": "preferences", "scope": "app", "title": "Clock settings" }]
        }
      },
      "slots": {
        "settings.page": [{ "id": "settings", "target": { "view": "preferences" } }]
      }
    }
  }
}
```

Register the view in `activate(ctx)` with `ctx.views.register("preferences", { entry: "settings.html" })`. Add `nav.primary` with its own item ID to open a view from the sidebar. Each slot accepts one item per package.

## Task monitor

With Ling API 2.0.0, add `"activationEvents": ["onAvailable"]` and a command named `control` to the desktop extension. Declare the slot under `ling.desktop.slots`.

```json
{ "task.monitor": [{ "id": "jobs", "icon": "timer", "target": { "command": "control" } }] }
```

Pass the workspace and session ID from `ctx.workbench.onDidChange` to `ctx.slots.update`. Publish the full list for that session on each change. Give each run a new ID. An empty list removes the tasks.

```ts
import type { ExtensionContext, TaskMonitorJob, TaskMonitorScope } from "@ling-dev/plugin-api";

function report(ctx: ExtensionContext, scope: TaskMonitorScope, tasks: TaskMonitorJob[]) {
  const { workspace, sessionId } = scope;
  ctx.slots.update("jobs", { tasks }, { workspace, sessionId });
}
```

A task requires `id`, `title` and `status`. Set `action` to `cancel` for active tasks or `retry` for failed or cancelled tasks. Register `control` with `ctx.commands.register` to receive `{ scope, args }` with `args.taskId` and `args.action`. Publish the new state after processing the request.

## Desktop package management · 2.0.0

Use the `DesktopPackageOptions` type from `@ling-dev/plugin-api/manifest` for the `ling` property in `package.json`. Desktop modules must export a named `activate` function and may export a named `deactivate` function. Pi continues to load its own resources. Only user packages installed on the local desktop can request the following features.

```json
{
  "ling": {
    "desktop": {
      "extension": {
        "engines": { "ling": "^2.0.0" },
        "main": "desktop.mjs",
        "activationEvents": ["onAvailable"]
      }
    },
    "requires": { "commands": ["node"] },
    "settings": [
      { "key": "city", "type": "text", "label": "City" },
      { "key": "units", "type": "select", "label": "Units", "options": ["C", "F"] },
      { "key": "token", "type": "secret", "label": "Service token" }
    ],
    "mcpServers": { "weather": { "command": "node", "args": ["server.mjs"] } }
  }
}
```

```js
export async function activate(ctx) {
  const { city } = await ctx.configuration.read();
  ctx.log.info(city ? "City configured" : "Using local defaults");
}
```

- Open **Plugin Marketplace → Installed → … → Settings**. Settings are available before activation. Supported fields are `text`, `secret`, `number` with optional `min` and `max`, `boolean`, `select` with unique string options, `file` and `directory`. Use `description` and `required` as needed. Paths are strings. Choosing a path grants no extra OS access.
- Read settings when needed. The host validates the current package and returns only its declared values. Missing keys are omitted. The settings UI only receives the presence of saved secrets. Leave a secret blank to keep it or clear it explicitly. Never log credentials or send them to a view. Uninstalling revokes desktop activation and session grants. Users can keep settings or delete them together with the plugin data directory.
- `requires.commands` checks executable names on PATH. `requires.plugins` maps installed user package names to exact versions or caret ranges such as `^1.2.0`. Use **Settings → Plugins → Refresh** after resolving a dependency. The host never runs installation scripts during discovery.
- A package can declare `mcpServers` without a desktop entry. The activation prompt includes all declared servers. Stdio commands run from the package root. HTTP servers use `{"url":"https://example.org/mcp"}`. Keep all credentials out of manifests, arguments and URLs. Configure authentication through Pi. A connection test starts the server or connects to its URL. Edited entries stay under user control. Unchanged registrations resume after re-enabling the same version. A changed fingerprint requires fresh approval.
- Desktop entries share one Extension Host. Use the same SDK for commands, slots, capability calls and subscriptions, HTML views with tools and resources, and MCP server factories. Callbacks run in that shared host. Arguments, results and events must be JSON-serializable. Dispose subscriptions and release per-view state in `view.onDidClose`. Failed plugins offer a retry in the installed list.

### Trust boundary

Trust only code you would run as your own user. Desktop Node entries share the Extension Host and can read and write local files, access the network and run commands. Pi launches approved stdio MCP commands directly from the package directory. The SDK gateway governs host API calls. HTML views keep their isolated WebView. The Pi command sandbox still governs agent shell commands.

The desktop validates the `ling` fields strictly. Unknown fields and incompatible entry versions block activation. A changed package needs fresh approval.

## Versions

The package version is the plugin API version of Ling. Set `extension.engines.ling` in the plugin manifest to the version you build against, for example `"^2.0.0"`.

- A new capability or a new optional field raises the minor version.
- A removed capability or a changed meaning raises the major version.
- Ling loads an extension only when its plugin API version satisfies `engines.ling`.

插件清单的 `extension.engines.ling` 写你构建时用的版本，例如 `"^2.0.0"`。Ling 的插件 API 版本满足这个范围时才加载扩展。
