# Local session import

The desktop window requests summaries from `GET /api/session-import/sessions`
and submits selected IDs to `POST /api/session-import/import`. Both require
the local desktop token and an OpenCode runtime that shares the host filesystem.
The server resolves the registered project, checks trust, and looks up each ID
under the source's own history root. Clients cannot supply transcript paths.
The same desktop check applies during HMR. A denied window, OpenCode still
starting, an incompatible runtime, an unavailable project and unreadable
history have separate response codes so the UI can give the right next step.

The listing resolves each distinct local folder once. The registered project
lookup accounts for nested projects and linked worktrees. An unregistered
checkout uses its primary root, and a plain folder uses its own path.
Unavailable or excluded folders return a null `projectPath`. Import resolves
the source again and fails individual IDs whose original project no longer
matches the registered destination. This keeps a stale listing or an older
desktop client from moving a conversation into a different project.

Source readers open JSONL transcripts or the ZCode database read-only. They
extract visible conversation text and supported inline user images. No tools
run and no prompt is sent. A new chat uses the normal project defaults.

The JSONL reader splits UTF-8 text on LF and accepts CRLF and an unterminated
last line. Unicode separators inside JSON strings are content. A malformed
record stops that session before any messages are written. For parse failures
during the full read, `invalidLines` maps session IDs to one-based line numbers.
Raw parser errors can include conversation text and must stay out of logs.

Codex can emit both an event and a response item for one message. Pair only
matching adjacent representations within a turn, keeping inline images.
For selected ZCode sessions, match the hashed IDs against the CLI database's
keys before reading metadata from either database.

The OpenCode session ID depends on the source and original ID, across projects.
OpenCode owns the copy and rejects duplicates. The original message timestamps
survive, while the new session is active and updated at import time so retention
does not immediately remove old history. A failed item leaves other copies
intact. Retry uses the same IDs, including after a lost response.
