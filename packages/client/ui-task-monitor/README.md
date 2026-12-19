---
description: "Live progress, elapsed time and tool history for the latest turn in the Session panel."
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-task-monitor

English | [中文](README.zh.md)

## Summary

The [Session panel](../ui-session-panel/README.md) shows the latest turn's stage and elapsed time. Expand the tool history to see more than four calls. Select a call to reveal it in Chat. The progress orb follows Appearance settings and the system motion preference.

## Use this package

The [Web bundle](../../bundle/web-app/cordis.patch.yml) loads this plugin on desktop and Web. It registers the `task-progress` section in `conversation.session.panel.section`. It reads Chat's per-turn tool, assistant, retry and compaction records and the Session's pending interaction. The end event fixes the final state and duration.

## Model Experience

None. This plugin reads existing Client state.

#### KV Cache effect

None. The plugin does not change provider requests.

## Known Limitations and Deferred Work

History covers the loaded portion of the latest turn. A nested call whose row is unmounted links to its parent tool. Calls without paired timestamps show their status.

## Dev Note

The particle renderer retains the [original MIT license](src/client/AGY-LICENSE.txt). The [panel scenarios](../../../apps/web/tests/session-panel-layout.e2e.ts) exercise replay and live updates.
