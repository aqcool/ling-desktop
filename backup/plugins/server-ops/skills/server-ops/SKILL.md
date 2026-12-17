---
name: server-ops
description: Inspect logs and services, execute shell commands, and upload local files to SSH servers explicitly authorized by the user.
---

Identify the target SSH server ID before calling `remote_run` or `server_copy`:

1. Check whether the target `serverId` is already provided in the conversation (for example from a Ling Desktop `@` server mention or the pre-injected authorized server context). If so, use that exact `serverId` directly without an unnecessary `server_list` call.
2. Otherwise, call `server_list` to inspect the SSH servers currently authorized by the user.
3. If no server is authorized or the target server is missing/ambiguous:
   - When `open_server_picker` is available (Antigravity / Codex / MCP Apps clients), call `open_server_picker` so the user can add or authorize servers.
   - Otherwise (Ling Desktop / Pi), ask the user to open **Server Ops** from the left sidebar or **Settings → Extensions → Server Ops** to add and toggle authorization on.

Use the authorized server `id` with `remote_run` or `server_copy`. Keep commands scoped to the task. Use an absolute destination file path on the remote server for uploads. Summarize command results and errors clearly, including the exit code when available. Never ask the user to paste SSH passwords or private key passphrases into chat; credentials are managed directly inside the Server Ops UI and stored encrypted locally.
