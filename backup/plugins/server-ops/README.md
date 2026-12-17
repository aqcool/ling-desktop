# antigravity-server-ops (Server Ops)

A multi-host SSH operations plugin for **Ling Desktop** (Pi native extension + Extension Host 2.0), **Google Antigravity**, **Codex Desktop**, and standard **MCP clients**.

Manage SSH servers with **separated metadata + encrypted credential storage** (no `~/.ssh/config` dependency), authorize specific servers for the agent, execute remote commands, and atomically upload files.

## Architecture

```text
src/
├── core/                  # Host-agnostic domain core (storage, Keychain/AES vault, SSH/SFTP, TUN bypass, job IPC bridge)
├── ui/                    # Unified MCP Apps UI (adaptive to Ling Desktop sandbox & Antigravity/Codex)
└── hosts/
    ├── ling/              # Ling Desktop adapter
    │   ├── desktop.mjs    # Extension Host 2.0 (nav.primary badge, settings.page, sidePane.launcher,
    │   │                  #   composer.status, composer.mention, task.monitor, notifications)
    │   └── pi-extension.mjs # Pi Worker native tools (server_list, remote_run, server_copy, /servers, prompt context)
    └── mcp/               # Antigravity / Codex / generic stdio MCP Server & CLI adapter
```

All host clients share `~/.config/server-ops` and OS Keychain credentials transparently.

## Use with Ling Desktop

1. Build (for local development) or install from npm:
   ```bash
   pnpm install
   pnpm build
   ```
2. Open Ling Desktop → **Plugin Gallery → Manual Install** (scope: **User**), and enter either:
   - Local absolute path: `/path/to/server-ops`
   - Or npm package: `npm:antigravity-server-ops`
3. Confirm trust during installation. All Ling Desktop integrations activate automatically:
   - **Sidebar (`nav.primary`) & Settings (`settings.page`) & Side Pane Launcher (`sidePane.launcher`)**: Persistent app-scoped Server Ops manager with live authorized server count badge and cross-view sync.
   - **Composer Status (`composer.status`)**: Displays `N SSH` next to context usage; click to open Server Ops.
   - **`@` Server Mention (`composer.mention`)**: Type `@` in the composer to pick an authorized SSH server directly into the prompt.
   - **Task Monitor (`task.monitor`)**: Real-time progress for remote commands and SFTP uploads with one-click cancel.
   - **Native Pi Tools & `/servers`**: `server_list`, `remote_run`, and `server_copy` run natively inside Pi with real workspace `cwd` resolution and pre-injected authorized server context.
   - **Plugin Settings (`ling.settings`)**: Configure default command timeout, default Bypass TUN preference, and completion notifications in **Installed → Details → Settings**.

## Use with Google Antigravity

```bash
npx -y antigravity-server-ops init
```

To uninstall:

```bash
npx -y antigravity-server-ops uninstall
```

## Use with Codex Desktop

```bash
codex mcp add server_ops -- npx -y antigravity-server-ops
```

## Use with Other MCP Clients

```json
{
  "mcpServers": {
    "server-ops": {
      "command": "npx",
      "args": ["-y", "antigravity-server-ops"]
    }
  }
}
```

## Development

```bash
pnpm install
pnpm build
pnpm test
```

## License

MIT
