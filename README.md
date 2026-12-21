# <picture><source media="(prefers-color-scheme: dark)" srcset="docs/references/badges/ling-logo-dark.svg"><img src="docs/references/badges/ling-logo-light.svg" width="32" height="32" align="absmiddle" /></picture> ling

English | [简体中文](README.zh-CN.md)

[Repository](https://github.com/aqcool/ling-desktop) · [Report an issue](https://github.com/aqcool/ling-desktop/issues) · [External services](docs/ling-external-services.md)

## The home for coding agents

**Work with one agent or coordinate dozens. Choose your models, run on your own machines and pick up where you left off from any device.**

Open a project and ask an agent to trace a bug. Review its proposed fix line by line, compare it with another model's approach or pick up the same conversation on your phone.

ling is based on the open-source OpenChamber project. The desktop and web apps include OpenCode. If you already use Claude Code, connect your local CLI through [Claude Agent](https://docs.openchamber.dev/integrations/#claude-code). There's also a [VS Code extension](packages/vscode/README.md).

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/references/desktop_dark.png"><img src="docs/references/desktop_light.png" alt="ling desktop app"></picture>

<details>
<summary>More screenshots</summary>

![VS Code Extension](packages/vscode/extension.jpg)

<p>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/references/mobile/new_session_dark.png"><img src="docs/references/mobile/new_session_light.png" width="30%" alt="ling mobile new session"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/references/mobile/chat_dark.png"><img src="docs/references/mobile/chat_light.png" width="30%" alt="ling mobile chat"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/references/mobile/context_usage_dark.png"><img src="docs/references/mobile/context_usage_light.png" width="30%" alt="ling mobile context and usage"></picture>
</p>

</details>

## What you can do with ling

### Let a lead manage part of your project

A [lead](https://docs.openchamber.dev/leads/) directs other agents, checks their work and decides what to tackle next. For example: "Make uploads resume after a restart. Have one agent reproduce the failure and another fix it. Show me the passing test. Ask before changing the API."

### Goals that continue on their own

Give a session a finish line with **Session Goals**. ling checks the result after every turn and keeps the agent working until it completes the goal, gets blocked, or reaches the limit you set. It can continue after you close the app.

### Compare and combine runs

Use **Multi-run** to give the same task to up to five models, each in its own session and optionally its own worktree. See what each one actually built, choose the best result, or use **Fusion** to combine the strongest parts into a new session.

### Guided changes walkthroughs

**Changes Walkthrough** turns a large diff into an AI-guided tour of the change. It groups related edits into steps, puts them in the order the change makes sense, and explains how the pieces fit together.

### Inspect a running app

Open your app beside the conversation with **Preview**. Point at an element to send the agent its screenshot, styles, position, and browser errors. No more trying to explain "this thing here." The desktop app can do the same with any web page in its built-in browser.

### GitHub context from issue to pull request

Start a session from a GitHub issue or pull request with its context attached. Send failed checks or review comments back to the agent, then update or merge the pull request from ling.

### Continue on another device

Open the same projects and sessions from Desktop, Web/PWA, VS Code, iOS, or Android. Check progress, answer questions, review changes, and reattach to a running terminal.

### Private remote access

Pair a device with a one-time QR code and connect through **Private Relay** without opening ports or exposing a public server. The connection is end-to-end encrypted and can be revoked at any time. Direct connections, LAN/VPN access, Cloudflare/Ngrok tunnels, and SSH are also supported.

### Track work across projects

See which sessions are working, waiting, finished, or failed, along with approvals, scheduled tasks, provider limits, token use, and costs. Organize sessions into folders and keep notes, todos, and reusable project actions nearby.

### Schedule recurring work

Run a prompt once, daily, weekly, or on a cron schedule. Scheduled tasks can use Session Goals, so they continue toward an outcome instead of stopping after one response.

## Use it where you work

| Surface | Role |
| --- | --- |
| **Desktop** | The complete workspace for macOS, Windows, and Linux, with multiple windows, Mini Chat, remote machines, SSH, and native notifications |
| **Web / PWA** | Open your workspace in a browser, install it as an app, and stay up to date through background notifications |
| **VS Code** | Keep sessions beside your code, send selections to the agent, open results in the editor, and compare parallel runs |
| **iOS / Android** | Review and steer work away from your desk, receive completion alerts, and use the terminal with touch controls |
| **CLI / Server** | Run ling on a workstation or server, schedule work, manage remote access, and keep it available after login |

## Quick start

To run the desktop app from the repository root, use Node.js 24.14.0 or later and Bun 1.4.5.

```sh
bun install --frozen-lockfile
bun run --cwd packages/electron prepare:opencode-server
bun run electron:dev
```

For the web app, run `bun run dev` and open the Vite URL printed in the terminal. See also [VS Code](packages/vscode/README.md), [mobile](packages/mobile/README.md) and [build instructions](CONTRIBUTING.md#getting-started).

### Docker

Build the image from this checkout. Set the `LING_UI_PASSWORD` environment variable before running the container.

```bash
docker build -t ling:local .
docker run -d --name ling -p 127.0.0.1:3000:3000 \
  -e LING_UI_PASSWORD \
  -v ling-config:/home/ling/.config \
  -v ling-data:/home/ling/.local \
  -v ling-ssh:/home/ling/.ssh \
  -v ling-workspaces:/home/ling/workspaces \
  ling:local
```

Open `http://localhost:3000`. The volumes keep settings, sessions, the SSH key and your projects when you replace the container.

## Guides

These upstream OpenChamber guides describe shared features. Installation and release details may differ for ling.

- [Quick start](packages/docs/content/docs/quickstart.mdx)
- [Installation](packages/docs/content/docs/install.mdx)
- [Build instructions](CONTRIBUTING.md#getting-started)
- [Connect devices](packages/docs/content/docs/connect-devices.mdx)
- [Private Relay](packages/docs/content/docs/private-relay.mdx)
- [Multi-run](packages/docs/content/docs/multi-run.mdx)
- [Session Goals](packages/docs/content/docs/session-goals.mdx)
- [Changes Walkthrough](packages/docs/content/docs/walkthrough.mdx)
- [Preview and dev servers](packages/docs/content/docs/preview.mdx)
- [GitHub workflows](packages/docs/content/docs/github.mdx)
- [Mobile](packages/docs/content/docs/mobile.mdx)
- [Security](packages/docs/content/docs/security.mdx)
- [Troubleshooting](packages/docs/content/docs/troubleshooting.mdx)

For self-hosting details, see the [reverse proxy guide](docs/REVERSE_PROXY.md). For custom theme authoring, see the [custom themes guide](docs/CUSTOM_THEMES.md).

## Why OpenCode?

ling uses [OpenCode](https://opencode.ai) to run coding agents. We chose it because it is open source, has a solid API, and is easy to extend.

ling handles the rest of the workflow. You can decide what to try, keep the agent on track, review the result, connect from another device, and ship the change.

ling is an independent project and is not affiliated with the OpenCode team.

## Contributing

Bug fixes are welcome as PRs that link their bug report. For a feature or behavior change, the surest way is a [feature request](https://github.com/aqcool/ling-desktop/issues/new?template=feature_request.yml) first; once it is marked `accepted`, a PR is welcome. Read [CONTRIBUTING.md](./CONTRIBUTING.md) before opening a PR; it has the setup and the review contract. Documentation authoring guidance lives in [`packages/docs`](packages/docs/README.md).

Use [Issues](https://github.com/aqcool/ling-desktop/issues) for bugs and questions.

## Acknowledgments

Special thanks to:

- [OpenCode](https://opencode.ai) for the API and open-source architecture ling builds on
- [Pierre](https://pierrejs-docs.vercel.app/) for the diff viewer and syntax highlighting
- The [T3 Code](https://github.com/pingdotgg/t3code) team for their browser adapter for [libghostty-vt](https://github.com/ghostty-org/ghostty), which our terminal is built on
- [Yulia Ivashko](https://github.com/yulia-ivashko), who built the firework celebration that plays on every successful push
- Everyone who contributed code, reported bugs, or shared ideas

## License

MIT
