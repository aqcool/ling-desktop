# ling for VS Code

[ling](https://github.com/aqcool/ling-desktop) · [Report an issue](https://github.com/aqcool/ling-desktop/issues)

Select code in VS Code and ask an agent to explain it or make a change. Review the diff in your editor. For a second opinion, send the same task to several models and compare their solutions side by side.

The extension uses your installed [OpenCode CLI](https://opencode.ai).

![VS Code Extension](./extension.jpg)

## What you get

- **Chat beside your code** — responsive layout that adapts to narrow and wide panels
- **Run on several models** — send one prompt to several models at once, compare the answers side by side, keep the best or fuse them
- **Right-click actions** — add context, explain selections, and improve code in-place
- **Click-to-open** — file paths in tool output open directly in your editor; edit-style results land in a focused diff view
- **Session editor panel** — keep chat sessions open alongside files
- **Theme-aware** — adapts to your VS Code light, dark, and high-contrast themes

Plus everything from the shared ling UI: branchable timeline, smart tool UIs, voice mode, Git workflows, and more.

## Commands

With no folder open, new sessions start in Chats. Each chat has its own directory
under `~/.config/ling/chats`. Open a workspace folder to use project sessions.

| Command | Description |
|---------|-------------|
| `ling: Focus Chat` | Focus the chat panel |
| `ling: New Session` | Start a new chat session |
| `ling: Open Sidebar` | Open the ling sidebar |
| `ling: Run on Several Models` | Open a new tab set up to run one prompt on several models |
| `ling: Open Session in Editor` | Open current or new session in an editor tab |
| `ling: Settings` | Open Settings in an editor tab. Repeat invocations reveal the same tab and leave the chat sidebar unchanged. |
| `ling: Restart API Connection` | Restart the private OpenCode server or reconnect to a shared or external server |
| `ling: Show OpenCode Status` | Debug info for development or bug reports |
| `ling: Generate Commit Message` | Fill VS Code's Source Control commit box from staged changes, or unstaged if nothing is staged |

### Right-click menu

Select code in the editor, right-click, and find the **ling** submenu:

| Action | Description |
|--------|-------------|
| Add to Context | Attach selection to your next prompt |
| Add Comment | Open a comment thread on the selected lines (or, from a line number, on that line). The comment stays anchored in the editor and goes out with your next message as a context card. The gutter `+` does the same once the extension is active. With `ling.lineCommentPlacement` set to `chat`, the note is written in the chat composer instead |
| Explain | Ask the agent to explain the selected code |
| Improve Code | Ask the agent to improve the selection in-place |

## Configuration

| Setting | Default | Description |
|---------|---------|-------------|
| `ling.apiUrl` | _(empty)_ | URL of an external OpenCode API server. Takes precedence over shared and private startup. Authenticates with `OPENCODE_PASSWORD` (or the legacy `OPENCODE_SERVER_PASSWORD`); when both are unset and the URL points at OpenCode's background service (`opencode service start`), the service's own password is used. |
| `ling.opencodeBinary` | _(empty)_ | Absolute path to the `opencode` CLI binary. Useful when PATH lookup fails. Requires window reload to apply. |
| `ling.useSharedOpenCodeService` | `false` | Reuse or start the OpenCode background service on the extension host. Reload the window to apply. |
| `ling.openSessionsInEditorTabs` | `false` | Keep the sidebar as a session list. Click a session to open it in the current editor group or reveal its existing tab. New sessions and notification actions open there too. Open tabs return when VS Code restores the window. Reload the window after changing this setting. |
| `ling.lineCommentPlacement` | `editor` | Where the text of a code comment is written: `editor` opens the native comment thread on the selected lines, `chat` files the comment as context in the chat composer and keeps the anchor in the editor. In `chat` placement the gutter `+` is not offered, because VS Code builds that thread itself with no extension hook to place its text in chat. |

`ling.apiUrl` and `ling.opencodeBinary` belong to one machine. In a Remote-SSH window the extension ignores the values from your local User settings: set them in the Remote or Workspace tab of the Settings editor. With no value on the server, the extension finds `opencode` there on its own.

Set the shared-service option in VS Code's **User** settings, or in **Remote** settings for SSH, WSL, and dev containers. It is independent of the Desktop switch. The extension leaves the shared service running when you close or reload the window. If it cannot connect, it shows an error; turn the option off and reload to return to a private worker.

npm metadata and OpenCode version checks use the registry from the extension host environment or the user's `.npmrc`, including scoped registries and authentication.

## Requirements

- [OpenCode CLI](https://opencode.ai) installed and available in PATH (or set `OPENCODE_BINARY` env var)
- VS Code 1.85+

<details>
<summary>Development</summary>

```bash
bun install
bun run vscode:dev
```

`bun run vscode:dev` now starts watchers + opens an Extension Development Host automatically. Webview UI changes use Vite HMR automatically.

Optional overrides:

- `LING_VSCODE_BIN=cursor bun run vscode:dev`
- `LING_VSCODE_DEV_WORKSPACE=/path/to/workspace bun run vscode:dev`
- `bun run vscode:dev /path/to/workspace`
- `LING_VSCODE_REMOTE_DEBUGGING_PORT=9334 bun run vscode:dev` runs the host as its own VS Code instance in a throwaway profile, with Chrome DevTools Protocol on that port, even while another VS Code is open. The ling webview is the `vscode-webview://` iframe target; its document is that target's inner `iframe`. Stopping the script closes the instance and removes the profile. To keep the extension's OpenCode off your own config and sessions, set only `XDG_CONFIG_HOME`, `XDG_DATA_HOME`, `XDG_CACHE_HOME` and `XDG_STATE_HOME`: with a changed `HOME`, VS Code on macOS waits on a keychain prompt at startup and its debugging port never answers.

To package manually:

```bash
bun run --cwd packages/vscode build
cd packages/vscode && bunx vsce package --no-dependencies
```

Install locally: `code --install-extension packages/vscode/ling-*.vsix`

The Settings command regression check runs in the real extension host after
`bun run vscode:build`. With an isolated home and OpenCode data directories, run:

```bash
LING_DISABLE_WEBVIEW_HMR=1 code --disable-extensions --skip-welcome \
  --user-data-dir=/path/to/temporary-profile \
  --extensions-dir=/path/to/temporary-extensions \
  --extensionDevelopmentPath="$PWD/packages/vscode" \
  --extensionTestsPath="$PWD/packages/vscode/src/settings-command.integration.cjs"
```

It checks null and omitted arguments, valid navigation, repeated invocation,
and rejection of malformed navigation. It is separate from `bun run test`
because it needs VS Code's extension API and window.

The managed restart check also runs in the extension host. On macOS or Linux,
use a new test profile with `ling.apiUrl` empty and
`ling.opencodeBinary` set to `<scratch>/opencode`. Keep your normal `HOME`.
Set `XDG_CONFIG_HOME`, `XDG_DATA_HOME`, `XDG_CACHE_HOME`, `XDG_STATE_HOME` and
`LING_DATA_DIR` to directories under `<scratch>`. From `packages/vscode`, run:

```bash
bun x esbuild src/opencode-restart.integration.ts --bundle --platform=node \
  --format=cjs --main-fields=module,main --external:vscode --outfile=<scratch>/restart.cjs
```

Use the VS Code launch arguments above with `LING_RESTART_TEST_DIR` set
to `<scratch>` and `--extensionTestsPath` pointing to `restart.cjs`. The fixture
requires `node` on `PATH`. The test checks that a failed startup reports failure
and that a retry reports success once the server is ready. It then makes the
server exit on its own three times, each time leaving a child that ignores
SIGTERM in its process group. The status must turn to `error` at once, and the
child must get no signal until a start, a Restart or a stop ends it. The second
time a detached descendant also keeps stderr open, so cleanup cannot finish:
the registry entry must stay and Restart must still bring a new server back.
The third time the exit comes while a CLI upgrade holds the manager and a stop
waits behind it. Between the second and third exits it stops the server with
SIGSTOP: the health check must answer false and the status turn to `error`, a
start must keep `error`, and after SIGCONT the health check must answer true
and the status return to `connected`. The test also starts with OpenCode still
running and stderr held open by a detached descendant. Both Stop and Restart
must report the cleanup timeout and keep the registry record.

</details>

## License

MIT
