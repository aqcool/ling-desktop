# ling web

[ling](https://github.com/aqcool/ling-desktop) · [Report an issue](https://github.com/aqcool/ling-desktop/issues)

Run ling on your own machine or server. Open a project in your browser to work with one coding agent or coordinate dozens. [Connect your phone](https://docs.openchamber.dev/connect-devices/) to continue the same conversation and review changes away from your desk.

## Run from source

See the [quick start](../../README.md#quick-start) for the development server.

> **Prerequisites:** Node.js 24.14+. Bundles the matching [OpenCode](https://opencode.ai) server, so no separate OpenCode CLI installation is required (on Alpine/musl Linux, install the OpenCode CLI).

Published packages run emitted JavaScript from `build/server` and `build/bin`.
To build from a checkout, run `bun install` and `bun run build:web` at the repo
root. `bun run start:web` runs the source CLI with Bun; `bun run dev`,
`dev:server`, `dev:server:watch` and tests use sources without a server build.
`bun run build:server` builds only the backend and its runtime assets.

Vitest gives each suite a scratch directory inside a run-owned temporary root.
Each suite removes its scratch directory at teardown. The next run also removes
roots abandoned by an interrupted coordinator after their recorded workers
have exited. Any live PID keeps its directory, including after PID reuse.

## Usage

```bash
ling                          # Start on port 3000
ling --port 8080              # Custom port
ling --lan --port 3000        # Listen on LAN (0.0.0.0)
ling --ui-password secret     # Password-protect UI
ling startup enable           # Start at login as a native service
LING_UI_PASSWORD=secret ling startup enable # Save service password env
ling startup status           # Show startup service status
ling startup disable          # Remove startup service
ling tunnel help              # Tunnel lifecycle commands
ling tunnel providers         # Show provider capabilities
ling tunnel profile add --provider cloudflare --mode managed-remote --name prod-main --hostname app.example.com --token <token>
ling tunnel start --profile prod-main
ling tunnel start --provider cloudflare --mode quick --qr
ling tunnel start --provider cloudflare --mode managed-local --config ~/.cloudflared/config.yml
ling tunnel status --all      # Show tunnel state across instances
ling tunnel stop --port 3000  # Stop tunnel only (server stays running)
ling connect-url --port 3000  # Add this server to ling Desktop
ling connect-url --server http://host:3000 --qr
ling connect-url --port 3000 --qr
ling logs                     # Follow latest instance logs
OPENCODE_PORT=4096 OPENCODE_SKIP_START=true ling                    # Connect to external OpenCode server
OPENCODE_HOST=https://myhost:4096 OPENCODE_SKIP_START=true ling  # Connect via custom host/HTTPS
ling stop                     # Stop server
ling update                   # Update to latest version
```

`startup enable` saves provider tokens, SSH agent settings, and other CLI configuration from your shell into the native service. The snapshot does not save `PATH`. Use `--no-env-snapshot` for a minimal service environment.

On Linux the snapshot also leaves out login-session values such as `DISPLAY`, `WAYLAND_DISPLAY` and input-method settings. If you enabled the service on Linux with an earlier version, run `ling startup enable` again with your original flags, and `LING_UI_PASSWORD` again if you set it inline, from the shell whose environment the service should use. That rewrites the snapshot; restarting the service alone keeps the old one.

### LAN without a UI password

The web server refuses a LAN bind without a UI password unless
`LING_ALLOW_UNAUTHENTICATED_LAN=true`. With that opt-in, the server
warns after it starts listening. The warning goes to the server log in daemon
and quiet foreground modes. The daemon CLI also reports the exposure in its
startup output, including a `UI_PASSWORD_MISSING` message with `--json`.

Desktop keeps its local server on loopback when no Desktop UI password is set.
The VS Code extension runs a separate runtime. The mobile app connects to an
existing server and does not start a listener.

When ling launches the local OpenCode server, it also registers a native
`ling` agent tool for project, session, and scheduled-task orchestration.
The tool is not injected when connecting to an external OpenCode server.
Behavior settings can optionally inject a managed system-prompt optimizer on
the next OpenCode restart. It is disabled by default and is not available for
external OpenCode servers.

### Tunnel behavior notes

- One active tunnel per running ling instance (port).
- Starting a different tunnel mode/provider on the same instance replaces the active tunnel.
- Replacing or stopping a tunnel revokes existing connect links and invalidates remote tunnel sessions.
- Connect links are one-time tokens; generating a new link revokes the previous unused link.

### Connect other ling apps

Use `connect-url` when a web/API server should be added to ling Desktop or another ling app. If no server is running on the selected port, ling starts one first.

```bash
ling connect-url --port 3000
ling connect-url --port 3000 --qr
ling connect-url --port 3000 --json
ling connect-url --port 3000 --name "Workstation"
ling connect-url --port 3000 --lan --server http://workstation.local:3000 --qr
```

### Headless/API-only server for Desktop

Use this on a remote machine when you want ling running as a web/API server, then connect to it from ling Desktop on another machine:

```bash
ling connect-url --port 3000 --api-only --lan --server http://workstation.local:3000 --qr --ui-password your-password
```

`--api-only` starts API routes without serving browser UI assets. `--lan` binds the server so other machines can reach it. `--server` is the address saved into the Desktop connection link. `--ui-password` protects browser access if UI routes are enabled elsewhere; the generated client token is what Desktop uses for API access.

This creates a remote client token and prints an `ling://connect?...` link. The link contains the server URL, token, label, and payload version. In ling Desktop, paste it in **Settings -> Remote Instances -> Direct Instances -> Import Link** to add that server as an Instance.

If the server was started with `--lan` or `--host 0.0.0.0`, `connect-url` automatically advertises a detected LAN IP instead of `127.0.0.1`. Use `--server <url>` when you want to advertise a specific DNS name, Tailscale address, reverse proxy URL, or HTTPS endpoint.

If you are exposing the server beyond localhost, start it with a password:

```bash
ling serve --lan --port 3000 --ui-password your-password
```

Generating a client token does not automatically password-protect the hosted browser UI. `--ui-password` protects browser access; the client token lets another ling app connect to this server.

<details>
<summary>Connect to external OpenCode server</summary>

```bash
OPENCODE_PORT=4096 OPENCODE_SKIP_START=true ling
OPENCODE_HOST=https://myhost:4096 OPENCODE_SKIP_START=true ling
```

| Variable | Description |
|----------|-------------|
| `OPENCODE_HOST` | Full base URL of external server (overrides `OPENCODE_PORT`) |
| `OPENCODE_PORT` | Port of external server |
| `OPENCODE_SKIP_START` | Skip starting embedded OpenCode server |
| `LING_PLUGIN_KEY_FILE` | Absolute path to a private credential mounted by the service manager for [encrypted plugin options](#plugin-secrets-on-a-server). |
| `LING_OPENCODE_HOSTNAME` | Bind hostname for managed OpenCode server (default: `127.0.0.1`, use `0.0.0.0` for LAN/remote access — trusted networks only). Invalid values are rejected with an error and fall back to loopback |
| `LING_HOST` | Bind hostname for the ling web server (default: `127.0.0.1`; use `0.0.0.0` for LAN/remote access — trusted networks only) |
| `LING_VERBOSE_REQUEST_LOGS` | Set to `true` to log every HTTP request; disabled by default to keep user logs small |
| `LING_GITLAB_CLIENT_ID` | OAuth application ID used for GitLab device flow. Overrides the built-in application, which covers `gitlab.com` only; a self-managed instance needs its own. Personal access token and `glab` authentication remain available without it. |
| `LING_SKIP_API_COMPRESSION` | Set to `true` to disable gzip compression for `/api/*` responses |
| `LING_COMPRESS_API` | Set to `true` to force `/api/*` compression, or `false` to disable it. Desktop runtime disables API compression by default to reduce local sidecar CPU use |
| `LING_FS_UPLOAD_MAX_BYTES` | Maximum file upload size in bytes (default: 100 MiB) |
| `LING_PROXY_TIMEOUT_MS` | OpenCode upstream proxy deadline in milliseconds. Accepts integers from `0` to `2147483647`; defaults to `240000` (4 minutes). Invalid values warn and keep the default. `0` disables this proxy deadline, allowing unbounded waits until the client disconnects. Other client and upstream timeouts still apply. VS Code's separate extension bridge is unchanged. |
| `LING_TERMINAL_SHELL` | Preferred terminal shell executable used by the `Auto` setting before platform defaults |
| `npm_config_registry` / `NPM_CONFIG_REGISTRY` | Registry used for plugin metadata and npm version checks. Scoped registry settings and the user's `.npmrc` are also honored. The lowercase value takes precedence when both are set. |

</details>

<details>
<summary>Bind managed OpenCode to LAN / Tailscale</summary>

```bash
LING_OPENCODE_HOSTNAME=0.0.0.0 ling --port 3000
```

**Security note:** binding to `0.0.0.0` exposes the server on all network interfaces — use only on trusted networks and protect with firewall rules or `--ui-password`.

</details>

**Optional env vars:**
```yaml
environment:
  LING_UI_PASSWORD: your_secure_password
  LING_TUNNEL_MODE: quick # quick | managed-remote | managed-local
  LING_TUNNEL_PROVIDER: cloudflare
```

To keep the UI password in a file, create `./data/secrets/ling_ui_password`
with the password on the Docker host. Git and the Docker build both exclude
`./data`. The image runs as UID and GID 1000:

```bash
sudo chown 1000:1000 ./data/secrets/ling_ui_password
sudo chmod 0400 ./data/secrets/ling_ui_password
```

In `docker-compose.yml`, remove the required `LING_UI_PASSWORD` line,
set `LING_UI_PASSWORD_FILE` and add the read-only bind mount to the
existing `ling` service:

```yaml
services:
  ling:
    environment:
      LING_UI_PASSWORD_FILE: /run/secrets/ling_ui_password
    volumes:
      - type: bind
        source: ./data/secrets/ling_ui_password
        target: /run/secrets/ling_ui_password
        read_only: true
        bind:
          create_host_path: false
```

The file takes precedence over `--ui-password` and the password environment
variables. With no file, Docker uses `LING_UI_PASSWORD`, or the legacy
`UI_PASSWORD` if the canonical variable is unset or empty. The server reads the
file at startup, trims surrounding whitespace, and keeps the value out of
process arguments and the environment. A configured file that is missing,
unreadable or blank stops startup, even with
`LING_ALLOW_UNAUTHENTICATED_LAN=true`.

With a password file, start ling first, then sign in to the UI and start
the tunnel there. `ling tunnel start` cannot auto-start a file-backed
server.

For `managed-remote` mode, also set:

```yaml
environment:
  LING_TUNNEL_MODE: managed-remote
  LING_TUNNEL_HOSTNAME: app.example.com
  LING_TUNNEL_TOKEN: <token>
```

For `managed-local` mode, you can set:

```yaml
environment:
  LING_TUNNEL_MODE: managed-local
  LING_TUNNEL_CONFIG: /home/ling/.cloudflared/config.yml
```

Managed-local path note: `LING_TUNNEL_CONFIG` must use a container path under `/home/ling/...`. If the config file references `credentials-file`, ensure that JSON path is also mounted and reachable inside the container.

**Data directory:** mount `data/` for persistent storage. Ensure permissions:
```bash
mkdir -p data/ling data/opencode/share data/opencode/config data/ssh
chown -R 1000:1000 data/
```

</details>

<details>
<summary>Background & daemon mode</summary>

```bash
ling             # Runs in background by default
ling stop        # Stop background server
```

</details>

<details>
<summary>systemd service (VPN / LAN access)</summary>

Use `--foreground` to keep the CLI process alive so systemd (or any other process manager) can track and restart it. Combine with `OPENCODE_HOST` to connect to an OpenCode instance running as a separate service.

**`~/.config/systemd/user/opencode.service`**
```ini
[Unit]
Description=OpenCode Server

[Service]
Type=simple
ExecStart=opencode serve --port 4095
Environment="PATH=/home/linuxbrew/.linuxbrew/bin:/home/linuxbrew/.linuxbrew/sbin:/home/YOU/.local/bin:/home/YOU/.npm-global/bin:/usr/local/bin:/usr/bin:/bin"
Environment=SSH_AUTH_SOCK=%t/ssh-agent.socket
Restart=on-failure
RestartSec=5

[Install]
WantedBy=default.target
```

> **Why set `PATH` and `SSH_AUTH_SOCK`?**
> systemd user services start with a minimal environment — no shell profile is sourced.
> Without an explicit `PATH`, OpenCode won't find tools installed via Homebrew, npm, or `~/.local/bin`.
> Without `SSH_AUTH_SOCK`, git operations over SSH (push, pull, clone) will fail.
> `%t` expands to `$XDG_RUNTIME_DIR` (e.g. `/run/user/1000`), where most SSH agents write their socket.

**`~/.config/systemd/user/ling.service`**
```ini
[Unit]
Description=ling Web Server
After=opencode.service

[Service]
Type=simple
ExecStart=ling serve --port 3000 --host 0.0.0.0 --ui-password your-password --foreground
Environment="OPENCODE_HOST=http://localhost:4095"
Environment="OPENCODE_SKIP_START=true"
Restart=on-failure
RestartSec=5

[Install]
WantedBy=default.target
```

```bash
systemctl --user daemon-reload
systemctl --user enable --now opencode ling
```

`--host 0.0.0.0` is required to listen on all interfaces (the default is `127.0.0.1`). Use `--host <ip>` or `LING_HOST=<ip>` to bind to a specific interface instead.

</details>

## Plugin secrets on a server

Settings → Extensions saves plugin secrets across restarts using macOS Keychain, Windows DPAPI or Linux Secret Service with `secret-tool`. A background service needs access to the store as its own user. The bundled OpenCode server reads each secret when it loads the plugin. Pausing keeps the values. Clearing a field or uninstalling the extension removes it.

For a server without a system store, supply a dedicated random 32-byte key as 64 hexadecimal characters through a private, memory-backed credential mount. Set `LING_PLUGIN_KEY_FILE` in the **ling service environment** to the absolute path of the mount outside the data directory. Only the path goes in the environment. Give only the service user read access, mode `0400`.

- Docker Swarm: mount a Docker secret at `/run/secrets/plugin-key` with the service user's UID and mode `0400`. Persist the ling data directory on its own volume.
- systemd: use `LoadCredentialEncrypted=plugin-key:…` and `Environment=LING_PLUGIN_KEY_FILE=%d/plugin-key` in the service unit. Restart the service after configuring it.

ling encrypts each value with AES-256-GCM under `plugin-secrets-vault/`. Keep the same key and data volume through restarts and container replacements. Back up the key separately with your secret manager. Losing it makes the saved secrets unreadable. Changing storage backends does not migrate secrets.

Without protected storage, ordinary options still save. Secret writes fail and existing records stay intact. If the mounted key is missing, invalid or changed, restore the original mount and restart ling. Restoring the file alone does not unlock a running server. If only a single encrypted record is missing or damaged, Settings identifies that field. Re-enter it or clear it without changing the other fields. To replace a lost key, configure a new key, restart ling, clear the affected fields explicitly and enter the secrets again.

## What makes the web version special

- **Remote access** - Cloudflare tunnel with QR onboarding. Scan from your phone, start coding.
- **Mobile-first PWA** - optimized chat controls, keyboard-safe layouts, drag-to-reorder projects
- **Background notifications** - know when your agent finishes, even from another tab
- **Self-update** - update and restart from the UI, server settings stay intact
- **Cross-tab tracking** - session activity stays in sync across browser tabs

- Cloudflare tunnel access with quick, managed-remote, and managed-local modes
- One-scan onboarding with tunnel QR + password URL helpers
- Mobile-first experience: optimized chat controls, keyboard-safe layouts, and attachment-friendly UI
- Background notifications plus reliable cross-tab session activity tracking
- Built-in self-update + restart flow that keeps your server settings intact

## License

MIT
