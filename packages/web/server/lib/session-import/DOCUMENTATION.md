# Local session import

The desktop window requests summaries from `GET /api/session-import/sessions`
and submits selected IDs to `POST /api/session-import/import`. Both require
the local desktop token and an OpenCode runtime that shares the host filesystem.
The server resolves the registered project, checks trust, and looks up each ID
under the source's own history root. Clients cannot supply transcript paths.
The same desktop check applies during HMR. A denied window, OpenCode still
starting, an incompatible runtime, an unavailable project and unreadable
history have separate response codes so the UI can give the right next step.

Source readers open JSONL transcripts or the ZCode database read-only. They
extract visible conversation text and supported inline user images. No tools
run and no prompt is sent. A new chat uses the normal project defaults.

Codex can emit both an event and a response item for one message. Pair only
matching adjacent representations within a turn, keeping inline images.
For selected ZCode sessions, match the hashed IDs against the CLI database's
keys before reading metadata from either database.

The OpenCode session ID depends on the source and original ID, across projects.
OpenCode owns the copy and rejects duplicates. The original message timestamps
survive, while the new session is active and updated at import time so retention
does not immediately remove old history. A failed item leaves other copies
intact. Retry uses the same IDs, including after a lost response.
