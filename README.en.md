# Ling Desktop

<div align="center">
  <img src="public/logo/icons/1024x1024.png" alt="LING" width="128" height="128" />
</div>
<p align="center">
  <a href="https://applink.feishu.cn/client/chat/chatter/add_by_link?link_token=47ag983c-8fcb-4d6d-814b-5395193a712c&amp;qr_code=true">Feishu community</a> ·
  <a href="https://discord.gg/z9aBcQXZQ3">Discord</a>
</p>
<p align="center">
  <a href="README.md">简体中文</a> | English
</p>

Ling is a Pi desktop client built on the Ling UI and its plugin system. The React Native companion is planned.

## Updates

- **2026-11-23**: Updated to Ling v4.0.0.
- 2026-11-12: Updated to Ling v3.18.2.
- 2026-11-12: Updated to Ling v3.18.1.
- 2026-11-11: Updated to Ling v3.18.0.
- 2026-11-03: Updated to Ling v3.17.2.
- 2026-10-30: Updated to Ling v3.17.1.
- 2026-10-29: Updated to Ling v3.17.0.
- 2026-10-19: Updated to Ling v3.16.2.
- 2026-10-16: Updated to Ling v3.16.1.
- 2026-10-16: Updated to Ling v3.15.4.
- 2026-10-10: Updated to Ling v3.15.1.
- 2026-9-23: Updated to Ling v3.14.3.

## Setup

Install Git, Node.js **24.14.0**, and pnpm **10.33.2**. [mise.toml](mise.toml) is the source of truth for tool versions. Run all development and packaging commands below from the repository root.

```bash
pnpm bootstrap
```

`pnpm bootstrap` installs workspace dependencies, prepares local desktop runtime assets, and runs `build:bootstrap`.

The [desktop app](apps/desktop/) builds its [Pi runtime](packages/runtime/).

Additional setup and build commands:

| Command                        | Purpose                                                                                                                             |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm install`                 | Install dependencies                                                                                                                |
| `pnpm prepare:desktop-runtime` | Prepare local desktop runtime assets                                                                  |
| `pnpm prepare:remote-assets`   | Prepare remote runtime assets separately                                                                                            |
| `pnpm bootstrap:with-remote`   | Set up dependencies and local and remote assets, then build the relevant packages sequentially; skip the desktop application bundle |
| `pnpm build`                   | Recursively run each workspace package's build script, including its asset preparation steps                                        |

The default `bootstrap` skips remote asset preparation and is suitable for local desktop development. Run the corresponding preparation command when working with remote workspaces or validating remote distribution assets.

## Development and Usage

### Desktop

```bash
pnpm dev:desktop

# Use the test environment
pnpm dev:desktop:test
```

`pnpm dev:desktop` defaults to `pnpm dev:desktop:prod` and uses production service configuration. The startup script prepares local runtime assets, builds the desktop Agent, then starts Electron and source watchers.

Set `LING_DATA_BASE_DIR` to use a separate development data directory. For example, on macOS / Linux:

```bash
LING_DATA_BASE_DIR="$HOME/.ling-dev-home" pnpm dev:desktop:test
```

### Server development

Run `pnpm dev:server` to start [the HTTP server](packages/server/). Desktop development uses `pnpm dev:desktop`.

### Server CLI

```bash
pnpm --filter @ling/server-cli build
node packages/ling-server-cli/dist/server-cli.js --version --json
```

### UI Plugin development

See the [UI Plugin guide](UI_PLUGIN.en.md) for the Excalidraw workflow, supported APIs, plugin installation and updates, and host debugging.

**Plugin PRs in `ling-plugins` must declare whether they affect a UI Plugin and list the plugin names in the PR template.** See the [required plugin-type declaration](UI_PLUGIN.en.md#declare-the-plugin-type-in-pull-requests).

## Configuration

Service URLs have built-in defaults. Set environment variables or use a local `.env.local` to override them. Select the Desktop development environment with `dev:desktop:test` or `dev:desktop:prod`.

| Setting                              | Purpose                                                                                 |
| ------------------------------------ | --------------------------------------------------------------------------------------- |
| `LING_DATA_BASE_DIR`                | Base directory for application data, stored under its `.ling/` subdirectory            |
| `LING_SERVER_WORKSPACE`             | Workspace path for the Web backend                                                      |
| `LING_BUILTIN_PROVIDER_CONFIG_FILE` | Path to a local provider configuration file; uses the built-in configuration when unset |

Runtime variables can be set explicitly in the environment of the startup command. See [client defaults](docs/ui/settings-community-link-config.md) for the default configuration shipped with the client.

## Packaging

The build generates `THIRD-PARTY-NOTICES.md` from production dependencies and includes it in the distribution.

### Desktop

```bash
pnpm bundle:desktop

# Set the target platform and CPU architecture
pnpm bundle:desktop -- --os win --arch x64

pnpm bundle:desktop -- --help
```

The default target is macOS arm64, and the default output directory is `apps/desktop/dist/`. `--os` accepts `mac`, `win`, or `linux`; `--arch` accepts `x64` or `arm64`. Packaging and signing require the tools and configuration for the target platform.

### Remote server assets

```bash
pnpm prepare:remote-assets

# Linux only
pnpm prepare:remote-assets:linux
```

## Repository Structure

| Directory | Responsibility |
| --- | --- |
| [`apps/desktop`](apps/desktop/) | Electron main, Host, preload, renderer and packaging |
| [`packages/runtime`](packages/runtime/) | Pi SDK, session execution and workspace coordination |
| [`packages/ui`](packages/ui/) | React components, hooks and Zustand stores |
| [`packages/services`](packages/services/) | Services and persistence |
| [`packages/shared`](packages/shared/), [`packages/rpc`](packages/rpc/), [`packages/client`](packages/client/) | Desktop protocols, RPC and client SDK |
| [`packages/provider`](packages/provider/), [`packages/provider-node`](packages/provider-node/) | Provider configuration and Node adapters |
| [`packages/server`](packages/server/), [`packages/ling-server-cli`](packages/ling-server-cli/) | Server and standalone launcher |
| [`packages/plugin-api`](packages/plugin-api/), [`plugins`](plugins/) | Desktop plugin SDK, plugins and shared assets |
| [`scripts`](scripts/), [`docs`](docs/) | Engineering scripts and documentation |
| [`apps/mobile`](apps/mobile/), [`plugins/mobile-link`](plugins/mobile-link/), [`packages/protocol`](packages/protocol/) | Reserved for React Native, phone connectivity and the cross-device protocol |
| [`extensions`](extensions/), [`skills`](skills/) | Reserved for first-party Pi extensions and skills |

[Workspace boundaries and acceptance criteria](docs/specs/workspace-layout.md)

## Project Notice

See [NOTICE.md](NOTICE.md) for feature and promotion scope, maintenance policy, execution and data risks, licensing, and third-party copyright information.
