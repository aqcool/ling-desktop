# Ling Mobile

## Settings scope

The app runs an agent on the phone and can switch to a paired computer. Settings follow the selected host. The sections below inventory the desktop controls in desktop source order. Entries marked **Native baseline** describe the comparison made before live settings were connected. See [README.md](README.md) for the current native entry points.

| Owner | Behavior |
| --- | --- |
| Phone | Persist interface and reading preferences, focused alerts, speech controls and defaults for new phone sessions. |
| Selected runtime | Read the live catalog. Write phone configuration in the private runtime and computer configuration through the paired server. Preserve the selected project and source. |
| Paired computer | Keep pairing in memory. Use the computer profile for global settings. Show account, client and tunnel status without exposing credentials. |
| Conversation | Apply changes to the current conversation in the composer. Handle pending requests in place. |

### Existing boundaries

- Sessions owns host selection, QR or link pairing, project selection, drafts and session management. Switching hosts does not transfer history. Overview locates waiting sessions. The original conversation owns one-time tool decisions. Mobile Settings has no standalone permissions or approval inbox.
- The composer changes the active conversation. Default choices for future sessions, project overrides and the actual model used for one turn have distinct lifetimes.
- The native [settings page](src/components/LiveSettings.tsx), [preference store](src/lib/reading.ts), [session menu](src/components/LiveSessions.tsx) and [host adapter](../ui/src/lib/opencode/native-host.ts) establish coverage by code inspection. The web sample and [hosted mobile client](../ui/src/apps/mobileSettingsNavigation.ts) are separate implementations.
- The conversation, session details and files have their own screens. Handoff, editing and review, schedules, workflows, isolated environments and plugin panels need separate live feature decisions.

### Sources and storage

The [page switch](../ui/src/components/views/SettingsView.tsx) contains 29 destinations plus search home. [Metadata](../ui/src/lib/settings/metadata.ts) and [availability checks](../ui/src/lib/settings/search-availability.ts) determine what each runtime offers. The [search index](../ui/src/lib/settings/search.ts) has 302 fixed entries across 28 destinations. About has no fixed field entry. Shortcuts, source-control providers and trackers add entries dynamically. Sections, commands and fields can all be search results. Nested controls may have no individual entry.

The [registry](../ui/src/lib/settings/registry.ts) and [persistence contract](../ui/src/lib/settings/DOCUMENTATION.md) distinguish the following storage owners. The [server snapshot](../web/server/lib/settings/settings-registry.json) contains 201 profile fields, 104 instance fields and 46 device fields, including computed and internal state. These counts do not measure visible controls.

| Owner | Examples and write boundary |
| --- | --- |
| Profile | Locale, clock, response style and notification events. Theme, typography and some chat and sidebar choices have separate surface values. |
| Device or shell | Keyboard behavior, input offset, panel state and window controls. A phone preference must not change a computer. |
| Host instance | Tool switches, default permission mode, indexing, network, retention and service configuration. |
| Machine or project | [Target selection](../ui/src/lib/settings/machine-target.ts) resolves the machine and checkout. Inspect inheritance before editing agents, commands, skills, prompts or plugins. |
| Account and secrets | Account sync has item controls. Provider, SSH, pairing and recovery credentials have dedicated storage and access rules. |
| Current native app | Reading preferences and phone defaults persist locally. Computer defaults and credentials are in memory. |

## Settings inventory

Each row groups related controls for one decision. Page links open the implementation. The final index links search entries to their declarations.

### General and account

#### 01 [Account](../ui/src/components/sections/account/AccountPage.tsx)

**Native baseline** — Account access, sync and export are absent.

- **01.1** Sign in through the browser, add and switch accounts where offered, identify the owner, inspect machines and sign out. Account services and policy control availability.
- **01.2** Set up encrypted storage, join with a device or recovery kit, verify the safety code, approve or deny device enrollment, manage devices, rotate the kit and restore. Phone notifications require a registered delivery channel.
- **01.3** Choose sync categories and items, sync now, resolve conflicts and deletions, restore or remove items and review blocked changes. Categories include profile, themes, prompts, snippets, agents, commands, skills and catalogs, plugins, OpenCode config, MCP, extensions, memory, notes, todos, plans, tasks, folders and drafts. [Secrets, SSH keys and sign-ins](../ui/src/lib/account/syncKinds.ts) have their own controls.
- **01.4** Inspect storage and quota, export account data where available. The shared mobile search excludes export.

#### 02 [General](../ui/src/components/sections/ling/LingPage.tsx)

**Native baseline** — The phone shows local engine status. It does not expose these administration controls.

- **02.1** Desktop app and server. Launch at login, background server after quit, start and stop, updates, keep awake, tray, macOS menu bar and Dock badge, Linux window frame, Mini Chat shortcut and Quake mode. These require the desktop shell.
- **02.2** Local computer access. Screen capture and accessibility grants, refresh and stop, UI password and LAN access. Browser passkeys have a web-only guard. These grants belong to their operating system.
- **02.3** Runtime. OpenCode executable, shared service, restart, update notices, outbound proxy and environment variables. Availability depends on the active host. Keep host secrets separate from phone preferences.
- **02.4** Agent tools. Independent switches for session control, scheduling, web browsing, terminal, project actions, rendering, images and image model, secrets, notifications, usage, knowledge, memory and workflows. Check the selected host's tool support before offering each switch.
- **02.5** Tool options. Browser provider and saved logins, memory maintenance and its model, workflow auto-approval and Lead exceptions, automatic Lead compaction. These are host policies with separate effects.
- **02.6** Workspace. File tree side, panel rail side, edge reveal, scrollbars, layout animations, session tabs, browser panel links, live browser tabs and tracker links. The hosted phone also has screen wake and workspace tab order and visibility.
- **02.7** Files and terminal. Editor keymap and Vim mappings, autosave, confirm moves, dotfiles, preview by default, shell and login shell, close on exit, open on action and terminal quick keys.
- **02.8** Connections. Allowed app link schemes and removal, automatic message transport, WebSocket or SSE. This does not pair a device.

#### 03 [Appearance](../ui/src/components/sections/ling/LingVisualSettings.tsx)

**Native baseline** — The phone saves system, light or dark appearance, text size and two glass options locally. Its language follows the OS.

- **03.1** Interface language, time format and first day of the week. Changing language independently of the OS is a separate choice.
- **03.2** Follow system, light and dark theme choices, theme catalog, import and palette preview. Desktop window transparency, app icon, control position and style require the appropriate shell.
- **03.3** Interface font size and weight, chat size and line height, terminal and editor sizes, spacing density and activity animations in the sidebar, orb and composer. Some indicators are desktop-only.
- **03.4** Phone keyboard mode and input bar offset. Install name and orientation are PWA settings. Keep the existing monochrome glass design independent of these controls.

#### 04 [Chat](../ui/src/components/sections/ling/ChatSettings.tsx)

**Native baseline** — The phone saves return-to-send and compact display. Conversation actions alone do not implement saved defaults.

- **04.1** Activity. Show reasoning, collapse thinking, expand it while streaming, show file icons, retain earlier replies and step notes, expand steps and show changed files per turn.
- **04.2** Reading. Conversation width, collapse user messages, sticky prompt header, prompt navigation, inline assistant actions, plain text or Markdown for user messages, SVG or ASCII Mermaid diagrams.
- **04.3** Code, images and search. Dynamic, inline or side-by-side diffs, code and table wrapping, copy as plain text, export images to file, clipboard or both. Message search has a host index switch.
- **04.4** Composer. Enter behavior, phone return key, steer the current run or queue follow-ups, popup or inline questions, selection quick replies, snippet picker, spellcheck, read-only subagent notice and keeping the model when switching agents.
- **04.5** Attachments and history. Large paste handling, document attachment behavior, save no attachments, only pasted images or all attachments. Choose prompt history scope and count.
- **04.6** Assistance. Draft starters, recap, next prompt suggestion and review offer. Goal tracking has a checker model, maximum turns, audit timeout and default token budget.

#### 05 [Notifications](../ui/src/components/sections/ling/NotificationSettings.tsx)

**Native baseline** — Focused conversation alerts and opt-in APNs or FCM delivery from a paired computer. Home-network-only pairings skip remote delivery.

- **05.1** Enable delivery, control delivery while focused, suppress phone pushes while desktop is active, register background push and send a test. OS consent and account device registration are separate prerequisites.
- **05.2** Choose completion, work done, waiting for input, pull requests, subtasks, failures, subagent errors and questions independently. Review per-extension delivery.

#### 06 [Sessions](../ui/src/components/sections/ling/DefaultsSettings.tsx)

**Native baseline** — The phone saves its own default model and agent. Computer defaults live only in the current connection and project. Archive and restore are session actions.

- **06.1** Default model, variant and agent, fallback model, separate Chats defaults, title model, small model with inheritance and walkthrough model with variant. Separate project overrides from host defaults.
- **06.2** Default permission mode for new work. Ask, safety check or auto, limited by enterprise policy and classifier availability. See [the field](../ui/src/components/sections/ling/PermissionDefaultModeField.tsx). This needs an explicit mobile decision.
- **06.3** [Work](../ui/src/components/sections/ling/SessionWorkSettings.tsx). Show Chats and subagents, enable work tracking, done hints and automatic completion. Import is restricted to the local desktop origin.
- **06.4** [Cost](../ui/src/components/sections/ling/SessionCostSettings.tsx). Enable alerts and set warning and critical spending thresholds. These differ from a provider quota or goal token budget.
- **06.5** Context. Prompt cache warming mode and duration, automatic compaction, reserve buffer, retained context and background compaction. See [compaction controls](../ui/src/components/sections/ling/CompactionSettings.tsx).
- **06.6** [Retention](../ui/src/components/sections/ling/SessionRetentionSettings.tsx). Deletion confirmation, automatic cleanup, archived-only and in-work filters, age and archive versus delete. Finished worktrees have separate archive-on-done and merged cleanup options.

#### 07 [Routing](../ui/src/components/sections/routing/RoutingPage.tsx)

**Native baseline** — No native routing configuration.

- **07.1** Configure classifier access, routing availability, enablement, cache preservation and fallback model. A host may disable routing or require a managed classifier.
- **07.2** Add, name, edit, remove and restore categories, select agent and model per category and choose fallback behavior. Keep classifier credentials under Providers.

#### 08 [Shortcuts](../ui/src/components/sections/ling/KeyboardShortcutsSettings.tsx)

**Native baseline** — No native keybinding editor.

- **08.1** Search actions, record and reset bindings and handle conflicts. The action list depends on runtime features. System-wide desktop shortcuts belong to General. Hardware keyboard support on phones needs a decision.

#### 09 [Voice](../ui/src/components/sections/ling/VoiceSettings.tsx)

**Native baseline** — System dictation with language choice and optional automatic send. Device playback supports read-aloud, automatic reading, rate and pitch.

- **09.1** Voice input, conversation mode, recognition provider, language, automatic sending after dictation, correction and transcription prompt.
- **09.2** Recognition backend. Local models and downloads, compatible server URL, path, model, key source and OpenCode transcription model. Device support varies.
- **09.3** Read-aloud button, automatic reading, speech provider, OpenCode or custom endpoint, voice by language and preview, rate, pitch, volume, chunking and raw, cleaned or summarized text.

#### 10 [Integrations](../ui/src/components/sections/integrations/IntegrationsPage.tsx)

**Native baseline** — Native reads OpenCode integration names and connection status. This is a different inventory from the desktop integration catalog.

- **10.1** Browse first-party, extension-provided and guest integrations. Connect, renew and disconnect accounts. Provider-specific OAuth, tokens, instance URLs and scopes depend on the server.
- **10.2** Source control accounts, tracker workspaces, project mapping, session comments and notification channels. These are generated from server descriptors.
- **10.3** Install, configure, enable and update supported catalog integrations such as Excalidraw and Resource Monitor. Follow the extension's declared capabilities.

#### 11 [Extensions](../ui/src/components/sections/extensions/ExtensionsPage.tsx)

**Native baseline** — No live native UI extension manager or third-party panel runtime.

- **11.1** Browse catalog, install from supported folders, ZIP archives, Git or URLs, choose Git identity, check and apply updates, reinstall, enable, disable and remove.
- **11.2** Review requested powers and changes, scope to folders or global access, configure extension fields and secrets, inspect status, panels and contributed integrations. Only panels declaring phone support are candidates.

#### 12 [Usage](../ui/src/components/sections/usage/UsagePage.tsx)

**Native baseline** — The session menu shows returned token and cost totals. Provider quota management is absent.

- **12.1** Select provider and account, connect quota credentials where supported, validate, replace or clear them, refresh windows and distinguish stale data.
- **12.2** Used or remaining, absolute or relative reset time, status panel visibility, visible models and groups, vendor and workspace budgets when provided.

#### 13 [About](../ui/src/components/sections/ling/AboutSettings.tsx)

**Native baseline** — Native shows the installed app version.

- **13.1** App, server and OpenCode versions, service URLs, release notes, update checks, install or manual instructions and reload. Desktop and server updates are independent of a phone app release.

### Projects and machines

#### 14 [Projects](../ui/src/components/sections/projects/ProjectsPage.tsx)

**Native baseline** — Native lists and switches projects and can start a session. It has no project editor.

- **14.1** Add or close a project, edit name, icon, image and color. Set the project default agent, model and variant.
- **14.2** Create, edit and remove project actions with commands, platform selection, URL handling and SSH forwarding when available.
- **14.3** Worktree creation, setup and teardown commands, wait or replace behavior, review results and rerun. Project environment variables have their own scope.
- **14.4** Personal and shared project settings, plans directory and repository storage of notes and todos. Distinguish hiding a shared entry from removing it for the team.

#### 15 [Computers and devices](../ui/src/components/sections/remote-instances/RemoteInstancesPage.tsx)

**Native baseline** — Native pairs one computer by phone QR or pasted link over supported HTTPS or encrypted relay. Switching and disconnecting live in Sessions. Pairing lasts for the current app process.

- **15.1** [Phone pairing](../ui/src/components/sections/remote-instances/ConnectComputerDialog.tsx). Choose a device name and connection type on the host, create a one-time QR or link, inspect and cancel pending pairs, list paired clients and revoke access. The phone consumes the code. Computer-to-computer links have a different audience.
- **15.2** Saved connections. Add by address, pairing link, account or SSH, name, edit, reconnect, open at startup or remove. Removing a saved connection, removing a server-side machine and revoking a client affect different records.
- **15.3** SSH. Managed or existing server, authentication, ports, bind address, remote LAN and password, installation, keep running, additional forwards, timeout and logs. Desktop shell capabilities apply.
- **15.4** Machine pool. Allow account hubs, include this computer in automatic selection, set agent slots, preview domain and project clone folder. Inspect machine status and project availability. Service policy gates these operations.

#### 16 [External tunnel](../ui/src/components/sections/ling/TunnelSettings.tsx)

**Native baseline** — No native tunnel administration. A tunnel access QR has a separate purpose from client pairing.

- **16.1** Select provider and mode, configure Cloudflare quick or managed local or remote access, saved hostnames and tokens, local config, or Tailscale and HTTPS port where offered. Inspect prerequisites, start, replace or stop.
- **16.2** Create a one-time access link or QR, set link and session lifetimes independently and inspect redeemed access. Enterprise policy can hide this page.

#### 17 [Git](../ui/src/components/sections/git-identities/GitPage.tsx)

**Native baseline** — Native file preview does not include Git settings or operations.

- **17.1** Read the global identity, create, update and delete profiles, set or clear the default, edit author, email, icon and color, link an account, SSH key, passphrase, signing key and commit signing.
- **17.2** Discover or import managed SSH keys with fingerprint confirmation and inspect repository bindings. Provider account availability comes from the host.
- **17.3** [Display options](../ui/src/components/sections/ling/GitSettings.tsx). Flat list or tree for changes, Gitmoji and showing ignored files. Keep display preferences separate from identity credentials.

#### 18 [Isolated spaces](../ui/src/components/sections/ling/IsolatedSpacesSettings.tsx)

**Native baseline** — No native environment administration.

- **18.1** Enable isolated workspaces on a supported release, select the machine, set idle stop and reset it. Running work needs separate handling.
- **18.2** Inspect Docker or Colima, image availability, downloads, disk use, orphaned data and cleanup. In-use resources are protected.

### OpenCode

#### 19 [Providers and models](../ui/src/components/sections/providers/ProvidersPage.tsx)

**Native baseline** — The phone lists chat models, sets a default and accepts a single API key through a native prompt on the phone host. The computer catalog is readable.

- **19.1** Browse available providers and configured sources, connect with API key, OAuth, device flow or provider-specific fields, renew, disconnect, choose account and configure switching on limits when offered.
- **19.2** Custom provider name, identifier, base URL, API format and logo. Discover models, import selected models or enter them manually. Distinguish environment, user and project configuration and managed sources.
- **19.3** Model IDs and labels, context and output limits, input and output capabilities, images, reasoning, tool calling, pricing, visibility and bulk selection.
- **19.4** [Classification providers](../ui/src/components/sections/classification). Configure access, model, endpoint and API format where supported, check the connection and remove a source. Routing and safety checks depend on this capability.

#### 20 [Web search](../ui/src/components/sections/websearch/WebSearchPage.tsx)

**Native baseline** — No native search-provider configuration.

- **20.1** Choose a provider, random selection or off. Inspect effective source, project overrides, environment keys and required or optional provider fields. Configure, replace or remove credentials. The browser tool switch in General has a different role.

#### 21 [Agents](../ui/src/components/sections/agents/AgentsPage.tsx)

**Native baseline** — Native lists available agents and selects one for the session or as a default. It cannot author agents.

- **21.1** Create, duplicate, rename, enable, disable or delete within the allowed user or project scope. Preserve built-in restrictions. Choose name, description, color and primary, subagent or both roles.
- **21.2** Model inheritance or override, variant, temperature, top-p, step limit, system prompt and capabilities.
- **21.3** View inherited and effective tool permissions and edit agent-specific action and resource rules. This is the persistent editor. Whether the phone may change these rules is pending.

#### 22 [Behavior](../ui/src/components/sections/behavior/BehaviorPage.tsx)

**Native baseline** — No native editor for global instructions or response style.

- **22.1** Inspect the effective system prompt, edit machine instructions and handle AGENTS.md changes on disk. Preserve the distinction between a file and a stored override.
- **22.2** Enable response style, choose a preset such as concise, detailed or mentor, or write custom instructions. Style is a profile preference.

#### 23 [Commands](../ui/src/components/sections/commands/CommandsPage.tsx)

**Native baseline** — No native command editor.

- **23.1** List built-in and custom commands, choose global or project scope, create, duplicate, rename, override, reset and delete where allowed.
- **23.2** Edit name, description and template, insert user input, file contents and shell output, select agent, model and variant and choose subagent execution.

#### 24 [MCP](../ui/src/components/sections/mcp/McpPage.tsx)

**Native baseline** — Native shows server names and status for the selected location.

- **24.1** Create or import server JSON. Choose user or project scope, local command, arguments, working directory and environment, or remote URL, transport, headers and OAuth metadata.
- **24.2** Configure startup, catalog and execution timeouts, pooling and code mode. Review runtime-only switching and MCP Apps support independently.
- **24.3** Enable, disable, authorize, connect, disconnect, refresh status, test, edit or delete. Preserve the distinction between a runtime change and a saved configuration.

#### 25 [Runtime plugins](../ui/src/components/sections/plugins/PluginsPage.tsx)

**Native baseline** — Native lists plugin sources and status. This is separate from UI extensions.

- **25.1** Inspect user and project entries, package, file and effective loaded version, overrides and load failures. Add or edit package references, JSON options or local plugin file contents. Refresh, update or remove within scope.

### Content

#### 26 [Magic prompts](../ui/src/components/sections/magic-prompts/MagicPromptsPage.tsx)

**Native baseline** — No native editor for built-in task prompts.

- **26.1** View inherited defaults, edit a global or project override, change the visible request separately from model instructions and reset overrides.
- **26.2** Groups include commit, pull request, walkthrough, conflict and cherry-pick resolution, plan improvement, todos and implementation, summary, review, planning, goal drafting, catch-up, debug, weighing options, exploration, fusion and memory cleanup or documentation.

#### 27 [Snippets](../ui/src/components/sections/snippets/SnippetsPage.tsx)

**Native baseline** — No native snippet library.

- **27.1** Global and project snippets, create, rename, edit, preview and delete. Validate names and aliases. Picker visibility is a Chat preference.

#### 28 [Installed skills](../ui/src/components/sections/skills/SkillsPage.tsx)

**Native baseline** — Native lists host skills and attaches a selected skill to a prompt. It cannot change installed files.

- **28.1** Inspect source and location, choose user or project scope, enable or disable subject to rules, create, duplicate, rename and remove skills. Edit description, instructions and supporting files. MCP-provided skills have a separate capability flag.

#### 29 [Skill catalog](../ui/src/components/sections/skills/SkillsPage.tsx)

**Native baseline** — No native discovery or installation.

- **29.1** Choose catalog or repository and optional subpath, select a Git identity if required, scan, search and preview. Add, edit or remove catalogs.
- **29.2** Select skills and destination, install in the supported location, choose overwrite or skip on conflicts and inspect individual outcomes.

## Technical direction

1. Expo Development Build, TypeScript and Expo Router. Hermes runs React Native. Gesture Handler, Reanimated and safe area insets own navigation and keyboard interaction. FlashList virtualizes the transcript. Native controls own conversation rendering and session decisions.
2. An Expo module starts NodeMobile and the existing OpenCode distribution in the app sandbox. Keep model credentials out of Hermes and plugin payloads. The local adapter and the authenticated direct or relay adapter must expose the same host-scoped operations. The earlier iOS proof exercised real SQLite, tools and approvals with a scripted model. Device lifecycle, Android, provider access, shell and Git still need separate verification.
3. The proposed plugin path renders trusted OpenUI primitives natively. Reuse the TypeScript protocol for validation and state. Use a bounded WebView for plugin UI, MCP Apps or generated HTML with a clearly defined lifetime. Expo DOM components are an option for app-owned web content. Validate messages with the Ling SDK, bind each capability to the active host, project and invocation, and tear down the bridge when that context changes. Never expose a general Node bridge. Reject unsupported actions by default.

## Monochrome glass

| Token | Light | Dark |
| --- | --- | --- |
| Canvas | #F5F5F7 | #000000 |
| Content | #FFFFFF | #1C1C1E |
| Text | #1D1D1F | #F5F5F7 |
| Secondary | #626265 | #A9A9AE |
| User message | #E8E8EB | #252527 |
| Primary action | #1D1D1F | #FFFFFF |

Use Glasscn's native glass treatment on floating controls, the title, composer and sheets. Use Expo Glass Effect on supported iOS devices and a neutral blur target, translucent fill and edge highlight on Android. Fall back to solid surfaces for reduced transparency. Keep reading surfaces flat. Reserve color for content such as the plugin illustration, meaningful diffs and warnings. Pair each state with text or an icon.

Use Kubai line icons, platform fonts, 16 pt body text, 18 pt side gutters, 44 pt minimum tap targets and generous system insets. Keep the last row clear of the input, including with the keyboard open. Mirror directional controls for RTL. Respect reduced motion. Check both color schemes, large text, narrow phones and long content.

## Search references

Expand a page to inspect its fixed entries. The page field determines ownership. A historical ID prefix may refer to a different area.

<details>
<summary>01 Account · 3</summary>

- [`account.export`](../ui/src/lib/settings/search.ts#L1225) · [`account.signin`](../ui/src/lib/settings/search.ts#L1223) · [`account.sync`](../ui/src/lib/settings/search.ts#L1224)

</details>

<details>
<summary>02 General · 61</summary>

- [`appearance.auto-save-enabled`](../ui/src/lib/settings/search.ts#L254) · [`appearance.confirm-file-tree-move`](../ui/src/lib/settings/search.ts#L261) · [`appearance.dock-badge`](../ui/src/lib/settings/search.ts#L105) · [`appearance.file-editor-keymap`](../ui/src/lib/settings/search.ts#L309)
- [`appearance.file-tree-side`](../ui/src/lib/settings/search-panel-sides.ts#L5) · [`appearance.layout-animations`](../ui/src/lib/settings/search.ts#L269) · [`appearance.live-browser-tabs`](../ui/src/lib/settings/search.ts#L285) · [`appearance.open-links-in-browser-panel`](../ui/src/lib/settings/search.ts#L277)
- [`appearance.open-tracker-links-on-board`](../ui/src/lib/settings/search.ts#L301) · [`appearance.panel-rail-position`](../ui/src/lib/settings/search-panel-sides.ts#L12) · [`appearance.scrollbars`](../ui/src/lib/settings/search.ts#L121) · [`appearance.session-tabs`](../ui/src/lib/settings/search.ts#L315)
- [`appearance.sidebar-edge-peek`](../ui/src/lib/settings/search-panel-sides.ts#L19) · [`appearance.terminal-close-on-exit`](../ui/src/lib/settings/search.ts#L223) · [`appearance.terminal-open-on-project-action`](../ui/src/lib/settings/search.ts#L231) · [`appearance.terminal-quick-keys`](../ui/src/lib/settings/search.ts#L323)
- [`appearance.terminal-shell`](../ui/src/lib/settings/search.ts#L215) · [`chat.dotfiles`](../ui/src/lib/settings/search.ts#L437) · [`chat.message-transport`](../ui/src/lib/settings/search.ts#L338) · [`general.app-links`](../ui/src/lib/settings/search.ts#L331)
- [`general.computer`](../ui/src/lib/settings/search.ts#L664) · [`general.desktop-server`](../ui/src/lib/settings/search-desktop-app.ts#L28) · [`general.environment-variables`](../ui/src/lib/settings/search-general-environment.ts#L13) · [`general.file-viewer-preview`](../ui/src/lib/settings/search.ts#L444)
- [`general.keep-screen-awake`](../ui/src/lib/settings/search.ts#L113) · [`general.outbound-proxy`](../ui/src/lib/settings/search-general-environment.ts#L5) · [`layout.mobile-workspace-tabs`](../ui/src/lib/settings/search.ts#L293) · [`sessions.agent-actions-tool`](../ui/src/lib/settings/search-ling-tools.ts#L70)
- [`sessions.agent-browser-logins`](../ui/src/lib/settings/search-ling-tools.ts#L38) · [`sessions.agent-control-tool`](../ui/src/lib/settings/search-ling-tools.ts#L6) · [`sessions.agent-image-model`](../ui/src/lib/settings/search-ling-tools.ts#L86) · [`sessions.agent-image-tool`](../ui/src/lib/settings/search-ling-tools.ts#L78)
- [`sessions.agent-knowledge-tool`](../ui/src/lib/settings/search-ling-tools.ts#L117) · [`sessions.agent-memory-dreaming`](../ui/src/lib/settings/search-ling-tools.ts#L133) · [`sessions.agent-memory-dreaming-model`](../ui/src/lib/settings/search-ling-tools.ts#L141) · [`sessions.agent-memory-tool`](../ui/src/lib/settings/search-ling-tools.ts#L125)
- [`sessions.agent-notify-tool`](../ui/src/lib/settings/search-ling-tools.ts#L46) · [`sessions.agent-render-tool`](../ui/src/lib/settings/search-ling-tools.ts#L93) · [`sessions.agent-schedule-tool`](../ui/src/lib/settings/search-ling-tools.ts#L14) · [`sessions.agent-secret-tool`](../ui/src/lib/settings/search-ling-tools.ts#L101)
- [`sessions.agent-terminal-tool`](../ui/src/lib/settings/search-ling-tools.ts#L62) · [`sessions.agent-usage-tool`](../ui/src/lib/settings/search-ling-tools.ts#L54) · [`sessions.agent-web-tool`](../ui/src/lib/settings/search-ling-tools.ts#L22) · [`sessions.agent-workflow-auto-approve`](../ui/src/lib/settings/search-ling-tools.ts#L157)
- [`sessions.agent-workflow-tool`](../ui/src/lib/settings/search-ling-tools.ts#L149) · [`sessions.browser-provider`](../ui/src/lib/settings/search-ling-tools.ts#L30) · [`sessions.desktop-keep-awake`](../ui/src/lib/settings/search-desktop-app.ts#L76) · [`sessions.desktop-keep-working`](../ui/src/lib/settings/search-desktop-app.ts#L36)
- [`sessions.desktop-lan-access`](../ui/src/lib/settings/search.ts#L698) · [`sessions.desktop-launch-at-login`](../ui/src/lib/settings/search-desktop-app.ts#L44) · [`sessions.desktop-linux-native-frame`](../ui/src/lib/settings/search-desktop-app.ts#L60) · [`sessions.desktop-mac-menu-bar`](../ui/src/lib/settings/search-desktop-app.ts#L52)
- [`sessions.desktop-mini-chat-global-shortcut`](../ui/src/lib/settings/search.ts#L672) · [`sessions.desktop-minimize-to-tray`](../ui/src/lib/settings/search-desktop-app.ts#L68) · [`sessions.desktop-quake-mode`](../ui/src/lib/settings/search.ts#L680) · [`sessions.desktop-ui-password`](../ui/src/lib/settings/search.ts#L690)
- [`sessions.lead-auto-compact`](../ui/src/lib/settings/search-ling-tools.ts#L165) · [`sessions.opencode-binary`](../ui/src/lib/settings/search.ts#L706) · [`sessions.opencode-restart`](../ui/src/lib/settings/search.ts#L713) · [`sessions.opencode-shared-service`](../ui/src/lib/settings/search-ling-tools.ts#L109)
- [`sessions.opencode-update-notifications`](../ui/src/lib/settings/search.ts#L720)

</details>

<details>
<summary>03 Appearance · 28</summary>

- [`appearance.activity-composer`](../ui/src/lib/settings/search.ts#L180) · [`appearance.activity-orb`](../ui/src/lib/settings/search.ts#L174) · [`appearance.activity-sidebar`](../ui/src/lib/settings/search.ts#L168) · [`appearance.animated-activity-indicators`](../ui/src/lib/settings/search.ts#L161)
- [`appearance.app-icon`](../ui/src/lib/settings/search-desktop-app.ts#L14) · [`appearance.chat-font-size`](../ui/src/lib/settings/search.ts#L194) · [`appearance.chat-line-height`](../ui/src/lib/settings/search-appearance.ts#L11) · [`appearance.color-mode`](../ui/src/lib/settings/search.ts#L76)
- [`appearance.dark-theme`](../ui/src/lib/settings/search.ts#L90) · [`appearance.editor-font-size`](../ui/src/lib/settings/search.ts#L239) · [`appearance.import-theme`](../ui/src/lib/settings/search.ts#L97) · [`appearance.input-bar-offset`](../ui/src/lib/settings/search.ts#L246)
- [`appearance.interface-font-size`](../ui/src/lib/settings/search.ts#L187) · [`appearance.interface-font-weight`](../ui/src/lib/settings/search.ts#L201) · [`appearance.language`](../ui/src/lib/settings/search.ts#L57) · [`appearance.light-theme`](../ui/src/lib/settings/search.ts#L83)
- [`appearance.mobile-keyboard-mode`](../ui/src/lib/settings/search.ts#L153) · [`appearance.pwa-install-name`](../ui/src/lib/settings/search.ts#L137) · [`appearance.pwa-orientation`](../ui/src/lib/settings/search.ts#L145) · [`appearance.scrollbars-vscode`](../ui/src/lib/settings/search.ts#L129)
- [`appearance.spacing-density`](../ui/src/lib/settings/search-appearance.ts#L5) · [`appearance.terminal-font-size`](../ui/src/lib/settings/search.ts#L209) · [`appearance.time-format`](../ui/src/lib/settings/search.ts#L64) · [`appearance.week-start`](../ui/src/lib/settings/search.ts#L70)
- [`appearance.window`](../ui/src/lib/settings/search-desktop-app.ts#L8) · [`appearance.window-transparency`](../ui/src/lib/settings/search-desktop-app.ts#L21) · [`sessions.desktop-window-controls-position`](../ui/src/lib/settings/search.ts#L649) · [`sessions.desktop-window-controls-style`](../ui/src/lib/settings/search.ts#L657)

</details>

<details>
<summary>04 Chat · 47</summary>

- [`chat.attachment-save-mode`](../ui/src/lib/settings/search-chat-sending.ts#L39) · [`chat.changed-files`](../ui/src/lib/settings/search-chat-activity.ts#L32) · [`chat.code-block-line-wrap`](../ui/src/lib/settings/search.ts#L389) · [`chat.collapsible-user-messages`](../ui/src/lib/settings/search.ts#L370)
- [`chat.composer`](../ui/src/lib/settings/search-chat-sending.ts#L12) · [`chat.copy-plain-text`](../ui/src/lib/settings/search.ts#L402) · [`chat.diff-layout`](../ui/src/lib/settings/search.ts#L462) · [`chat.document-attach`](../ui/src/lib/settings/search-chat-sending.ts#L32)
- [`chat.draft-starters-visible`](../ui/src/lib/settings/search.ts#L423) · [`chat.enter-to-send`](../ui/src/lib/settings/search-chat-sending.ts#L46) · [`chat.expand-all-steps`](../ui/src/lib/settings/search-chat-activity.ts#L25) · [`chat.follow-up-behavior`](../ui/src/lib/settings/search.ts#L469)
- [`chat.image-export`](../ui/src/lib/settings/search-chat-images.ts#L6) · [`chat.inline-assistant-actions`](../ui/src/lib/settings/search.ts#L416) · [`chat.input-history-limit`](../ui/src/lib/settings/search.ts#L490) · [`chat.input-history-scope`](../ui/src/lib/settings/search.ts#L483)
- [`chat.keep-earlier-replies`](../ui/src/lib/settings/search-chat-activity.ts#L11) · [`chat.keep-model-on-agent-switch`](../ui/src/lib/settings/search-chat-sending.ts#L5) · [`chat.keep-step-notes`](../ui/src/lib/settings/search-chat-activity.ts#L18) · [`chat.large-text-paste`](../ui/src/lib/settings/search-chat-sending.ts#L25)
- [`chat.mermaid-rendering`](../ui/src/lib/settings/search.ts#L456) · [`chat.message-appearance`](../ui/src/lib/settings/search.ts#L383) · [`chat.message-search`](../ui/src/lib/settings/search.ts#L497) · [`chat.message-search-enabled`](../ui/src/lib/settings/search.ts#L504)
- [`chat.mobile-return-key-sends`](../ui/src/lib/settings/search-chat-sending.ts#L54) · [`chat.prompt-navigator`](../ui/src/lib/settings/search.ts#L364) · [`chat.questions-placement`](../ui/src/lib/settings/search.ts#L476) · [`chat.reasoning`](../ui/src/lib/settings/search.ts#L352)
- [`chat.reasoning-traces`](../ui/src/lib/settings/search.ts#L346) · [`chat.selection-quick-replies`](../ui/src/lib/settings/search.ts#L409) · [`chat.session-assistance`](../ui/src/lib/settings/search-chat-assistance.ts#L12) · [`chat.session-goal`](../ui/src/lib/settings/search-session-limits.ts#L5)
- [`chat.session-goal-audit-timeout`](../ui/src/lib/settings/search-session-limits.ts#L26) · [`chat.session-goal-budget`](../ui/src/lib/settings/search-session-limits.ts#L33) · [`chat.session-goal-checker`](../ui/src/lib/settings/search-session-limits.ts#L12) · [`chat.session-goal-max-turns`](../ui/src/lib/settings/search-session-limits.ts#L19)
- [`chat.session-recap`](../ui/src/lib/settings/search-chat-assistance.ts#L5) · [`chat.session-review-offer`](../ui/src/lib/settings/search-chat-assistance.ts#L25) · [`chat.session-suggestion`](../ui/src/lib/settings/search-chat-assistance.ts#L18) · [`chat.snippet-picker`](../ui/src/lib/settings/search-chat-sending.ts#L62)
- [`chat.spellcheck`](../ui/src/lib/settings/search-chat-sending.ts#L18) · [`chat.sticky-user-header`](../ui/src/lib/settings/search.ts#L358) · [`chat.subagent-read-only-banner`](../ui/src/lib/settings/search.ts#L429) · [`chat.table-cell-wrap`](../ui/src/lib/settings/search.ts#L395)
- [`chat.tool-file-icons`](../ui/src/lib/settings/search-chat-activity.ts#L5) · [`chat.user-message-rendering`](../ui/src/lib/settings/search.ts#L450) · [`chat.width`](../ui/src/lib/settings/search.ts#L376)

</details>

<details>
<summary>05 Notifications · 9</summary>

- [`notifications.delivery`](../ui/src/lib/settings/search-notifications.ts#L5) · [`notifications.desktop-active`](../ui/src/lib/settings/search-notifications.ts#L11) · [`notifications.events`](../ui/src/lib/settings/search-notifications.ts#L19) · [`notifications.extensions`](../ui/src/lib/settings/search-notifications.ts#L54)
- [`notifications.pullRequests`](../ui/src/lib/settings/search-notifications.ts#L31) · [`notifications.push`](../ui/src/lib/settings/search-notifications.ts#L62) · [`notifications.subagentErrors`](../ui/src/lib/settings/search-notifications.ts#L25) · [`notifications.waitingOnYou`](../ui/src/lib/settings/search-notifications.ts#L47)
- [`notifications.workDone`](../ui/src/lib/settings/search-notifications.ts#L39)

</details>

<details>
<summary>06 Sessions · 30</summary>

- [`sessions.auto-cleanup`](../ui/src/lib/settings/search.ts#L599) · [`sessions.background-compaction`](../ui/src/lib/settings/search.ts#L555) · [`sessions.chats-default-agent`](../ui/src/lib/settings/search-session-defaults.ts#L41) · [`sessions.chats-default-model`](../ui/src/lib/settings/search-session-defaults.ts#L34)
- [`sessions.compaction-auto`](../ui/src/lib/settings/search.ts#L534) · [`sessions.compaction-buffer`](../ui/src/lib/settings/search.ts#L541) · [`sessions.compaction-keep`](../ui/src/lib/settings/search.ts#L548) · [`sessions.cost-alerts`](../ui/src/lib/settings/search-session-limits.ts#L43)
- [`sessions.default-agent`](../ui/src/lib/settings/search-session-defaults.ts#L20) · [`sessions.default-model`](../ui/src/lib/settings/search-session-defaults.ts#L6) · [`sessions.deletion-dialog`](../ui/src/lib/settings/search.ts#L521) · [`sessions.fallback-model`](../ui/src/lib/settings/search-session-defaults.ts#L12)
- [`sessions.import`](../ui/src/lib/settings/search.ts#L513) · [`sessions.merged-worktree-cleanup`](../ui/src/lib/settings/search.ts#L614) · [`sessions.permission-default`](../ui/src/lib/settings/search.ts#L562) · [`sessions.retention-action`](../ui/src/lib/settings/search.ts#L642)
- [`sessions.retention-include-in-work`](../ui/src/lib/settings/search.ts#L628) · [`sessions.retention-only-archived`](../ui/src/lib/settings/search.ts#L622) · [`sessions.retention-period`](../ui/src/lib/settings/search.ts#L636) · [`sessions.show-chats`](../ui/src/lib/settings/search-sidebar-sessions.ts#L5)
- [`sessions.show-subagents`](../ui/src/lib/settings/search-sidebar-sessions.ts#L12) · [`sessions.small-model`](../ui/src/lib/settings/search.ts#L585) · [`sessions.title-model`](../ui/src/lib/settings/search-session-defaults.ts#L26) · [`sessions.walkthrough-model`](../ui/src/lib/settings/search.ts#L592)
- [`sessions.warming`](../ui/src/lib/settings/search.ts#L527) · [`sessions.work`](../ui/src/lib/settings/search.ts#L571) · [`sessions.work-auto-done`](../ui/src/lib/settings/search-sidebar-sessions.ts#L19) · [`sessions.work-done-hint`](../ui/src/lib/settings/search-sidebar-sessions.ts#L26)
- [`sessions.work-enabled`](../ui/src/lib/settings/search.ts#L578) · [`sessions.worktree-archive-on-done`](../ui/src/lib/settings/search.ts#L606)

</details>

<details>
<summary>07 Routing · 5</summary>

- [`routing.add-category`](../ui/src/lib/settings/search.ts#L785) · [`routing.enabled`](../ui/src/lib/settings/search.ts#L761) · [`routing.fallback-model`](../ui/src/lib/settings/search.ts#L777) · [`routing.preserve-cache`](../ui/src/lib/settings/search.ts#L769)
- [`routing.token`](../ui/src/lib/settings/search.ts#L753)

</details>

<details>
<summary>08 Shortcuts · 1</summary>

- [`shortcuts.keyboard-shortcuts`](../ui/src/lib/settings/search.ts#L1161)

</details>

<details>
<summary>09 Voice · 14</summary>

- [`voice.auto-read-aloud`](../ui/src/lib/settings/search-voice.ts#L24) · [`voice.conversation`](../ui/src/lib/settings/search-voice.ts#L6) · [`voice.dictation-auto-send`](../ui/src/lib/settings/search-voice.ts#L37) · [`voice.input`](../ui/src/lib/settings/search-voice.ts#L5)
- [`voice.languages`](../ui/src/lib/settings/search-voice.ts#L9) · [`voice.opencode-speech-model`](../ui/src/lib/settings/search-voice.ts#L55) · [`voice.opencode-transcription-model`](../ui/src/lib/settings/search-voice.ts#L65) · [`voice.playback`](../ui/src/lib/settings/search-voice.ts#L18)
- [`voice.preferences`](../ui/src/lib/settings/search-voice.ts#L7) · [`voice.speech-recognition`](../ui/src/lib/settings/search-voice.ts#L31) · [`voice.stt-endpoint-path`](../ui/src/lib/settings/search-voice.ts#L75) · [`voice.stt-prompt`](../ui/src/lib/settings/search-voice.ts#L86)
- [`voice.tts-endpoint-path`](../ui/src/lib/settings/search-voice.ts#L44) · [`voice.tts-provider`](../ui/src/lib/settings/search-voice.ts#L16)

</details>

<details>
<summary>10 Integrations · 6</summary>

- [`integrations.browse`](../ui/src/lib/settings/search.ts#L1229) · [`integrations.extensions`](../ui/src/lib/settings/search.ts#L1245) · [`integrations.extensions.excalidraw`](../ui/src/lib/settings/search.ts#L1253) · [`integrations.extensions.resource-monitor`](../ui/src/lib/settings/search.ts#L1261)
- [`integrations.first-party`](../ui/src/lib/settings/search.ts#L1237) · [`integrations.guests`](../ui/src/lib/settings/search.ts#L1269)

</details>

<details>
<summary>11 Extensions · 4</summary>

- [`extensions.add`](../ui/src/lib/settings/search.ts#L1277) · [`extensions.browse`](../ui/src/lib/settings/search.ts#L1285) · [`extensions.gitIdentity`](../ui/src/lib/settings/search.ts#L1293) · [`extensions.updates.check`](../ui/src/lib/settings/search.ts#L1301)

</details>

<details>
<summary>12 Usage · 2</summary>

- [`usage.model-quotas`](../ui/src/lib/settings/search.ts#L825) · [`usage.work-status-panel`](../ui/src/lib/settings/search.ts#L818)

</details>

<details>
<summary>14 Projects · 15</summary>

- [`projects.actions`](../ui/src/lib/settings/search.ts#L863) · [`projects.close`](../ui/src/lib/settings/search.ts#L856) · [`projects.default-agent`](../ui/src/lib/settings/search.ts#L837) · [`projects.default-model`](../ui/src/lib/settings/search.ts#L843)
- [`projects.environment`](../ui/src/lib/settings/search.ts#L901) · [`projects.icon`](../ui/src/lib/settings/search.ts#L850) · [`projects.name`](../ui/src/lib/settings/search.ts#L831) · [`projects.notes-todos.repository`](../ui/src/lib/settings/search-project-data.ts#L5)
- [`projects.shared`](../ui/src/lib/settings/search.ts#L910) · [`projects.shared.plansDir`](../ui/src/lib/settings/search.ts#L917) · [`projects.worktree`](../ui/src/lib/settings/search.ts#L870) · [`projects.worktree.create`](../ui/src/lib/settings/search.ts#L876)
- [`projects.worktree.setup.replace`](../ui/src/lib/settings/search.ts#L889) · [`projects.worktree.setup.wait`](../ui/src/lib/settings/search.ts#L883) · [`projects.worktree.teardown`](../ui/src/lib/settings/search.ts#L895)

</details>

<details>
<summary>15 Computers and devices · 10</summary>

- [`machines.account-hubs`](../ui/src/lib/settings/search-remote-machines.ts#L59) · [`machines.add`](../ui/src/lib/settings/search-remote-machines.ts#L35) · [`machines.auto-local`](../ui/src/lib/settings/search-remote-machines.ts#L43) · [`machines.connect-computer`](../ui/src/lib/settings/search-remote-machines.ts#L13)
- [`machines.connect-phone`](../ui/src/lib/settings/search-remote-machines.ts#L20) · [`machines.list`](../ui/src/lib/settings/search-remote-machines.ts#L27) · [`machines.local-slots`](../ui/src/lib/settings/search-remote-machines.ts#L51) · [`machines.preview-domain`](../ui/src/lib/settings/search-remote-machines.ts#L67)
- [`machines.projects-folder`](../ui/src/lib/settings/search-remote-machines.ts#L74) · [`remote-instances.client-auth`](../ui/src/lib/settings/search-remote-machines.ts#L5)

</details>

<details>
<summary>16 External tunnel · 6</summary>

- [`tunnel.managed-local-config`](../ui/src/lib/settings/search.ts#L1208) · [`tunnel.managed-remote`](../ui/src/lib/settings/search.ts#L1201) · [`tunnel.provider`](../ui/src/lib/settings/search.ts#L1178) · [`tunnel.start`](../ui/src/lib/settings/search.ts#L1216)
- [`tunnel.ttl`](../ui/src/lib/settings/search.ts#L1193) · [`tunnel.type`](../ui/src/lib/settings/search.ts#L1186)

</details>

<details>
<summary>17 Git · 4</summary>

- [`git.changes-view`](../ui/src/lib/settings/search.ts#L800) · [`git.gitignored-files`](../ui/src/lib/settings/search.ts#L812) · [`git.gitmoji`](../ui/src/lib/settings/search.ts#L806) · [`git.identities`](../ui/src/lib/settings/search.ts#L793)

</details>

<details>
<summary>18 Isolated spaces · 3</summary>

- [`general.isolated-spaces`](../ui/src/lib/settings/search.ts#L729) · [`general.isolated-spaces-idle-stop`](../ui/src/lib/settings/search.ts#L737) · [`general.isolated-spaces-machine`](../ui/src/lib/settings/search.ts#L745)

</details>

<details>
<summary>19 Providers and models · 8</summary>

- [`providers.auth`](../ui/src/lib/settings/search.ts#L1099) · [`providers.classification`](../ui/src/lib/settings/search-classification.ts#L5) · [`providers.classification.format`](../ui/src/lib/settings/search-classification.ts#L20) · [`providers.classification.geminiModel`](../ui/src/lib/settings/search-classification.ts#L13)
- [`providers.connect`](../ui/src/lib/settings/search.ts#L1085) · [`providers.custom`](../ui/src/lib/settings/search.ts#L1092) · [`providers.logo`](../ui/src/lib/settings/search.ts#L1105) · [`providers.models`](../ui/src/lib/settings/search.ts#L1112)

</details>

<details>
<summary>20 Web search · 2</summary>

- [`web-search.provider`](../ui/src/lib/settings/search.ts#L1118) · [`web-search.providers`](../ui/src/lib/settings/search.ts#L1125)

</details>

<details>
<summary>21 Agents · 10</summary>

- [`agents.color`](../ui/src/lib/settings/search.ts#L958) · [`agents.create`](../ui/src/lib/settings/search.ts#L939) · [`agents.mode`](../ui/src/lib/settings/search.ts#L951) · [`agents.model`](../ui/src/lib/settings/search.ts#L965)
- [`agents.name`](../ui/src/lib/settings/search.ts#L945) · [`agents.permissions`](../ui/src/lib/settings/search.ts#L999) · [`agents.steps`](../ui/src/lib/settings/search.ts#L992) · [`agents.system-prompt`](../ui/src/lib/settings/search.ts#L986)
- [`agents.temperature`](../ui/src/lib/settings/search.ts#L972) · [`agents.top-p`](../ui/src/lib/settings/search.ts#L979)

</details>

<details>
<summary>22 Behavior · 2</summary>

- [`behavior.response-style`](../ui/src/lib/settings/search.ts#L932) · [`behavior.system-prompt`](../ui/src/lib/settings/search.ts#L925)

</details>

<details>
<summary>23 Commands · 7</summary>

- [`commands.agent`](../ui/src/lib/settings/search.ts#L1017) · [`commands.create`](../ui/src/lib/settings/search.ts#L1005) · [`commands.model`](../ui/src/lib/settings/search.ts#L1023) · [`commands.name`](../ui/src/lib/settings/search.ts#L1011)
- [`commands.subagent`](../ui/src/lib/settings/search.ts#L1035) · [`commands.template`](../ui/src/lib/settings/search.ts#L1042) · [`commands.variant`](../ui/src/lib/settings/search.ts#L1029)

</details>

<details>
<summary>24 MCP · 7</summary>

- [`mcp.advanced`](../ui/src/lib/settings/search-mcp.ts#L29) · [`mcp.apps`](../ui/src/lib/settings/search-mcp.ts#L42) · [`mcp.command`](../ui/src/lib/settings/search-mcp.ts#L17) · [`mcp.create`](../ui/src/lib/settings/search-mcp.ts#L5)
- [`mcp.environment`](../ui/src/lib/settings/search-mcp.ts#L23) · [`mcp.server`](../ui/src/lib/settings/search-mcp.ts#L11) · [`mcp.switchRuntimeOnly`](../ui/src/lib/settings/search-mcp.ts#L35)

</details>

<details>
<summary>25 Runtime plugins · 4</summary>

- [`plugins.content`](../ui/src/lib/settings/search.ts#L1067) · [`plugins.create`](../ui/src/lib/settings/search.ts#L1049) · [`plugins.options`](../ui/src/lib/settings/search.ts#L1061) · [`plugins.spec`](../ui/src/lib/settings/search.ts#L1055)

</details>

<details>
<summary>26 Magic prompts · 4</summary>

- [`magic-prompts.instructions`](../ui/src/lib/settings/search.ts#L1147) · [`magic-prompts.reset-overrides`](../ui/src/lib/settings/search.ts#L1154) · [`magic-prompts.scope`](../ui/src/lib/settings/search.ts#L1133) · [`magic-prompts.visible-prompt`](../ui/src/lib/settings/search.ts#L1140)

</details>

<details>
<summary>27 Snippets · 2</summary>

- [`snippets.content`](../ui/src/lib/settings/search.ts#L1079) · [`snippets.create`](../ui/src/lib/settings/search.ts#L1073)

</details>

<details>
<summary>28 Installed skills · 5</summary>

- [`skills.basic-information`](../ui/src/lib/settings/search-skills.ts#L19) · [`skills.create`](../ui/src/lib/settings/search-skills.ts#L13) · [`skills.instructions`](../ui/src/lib/settings/search-skills.ts#L25) · [`skills.mcp`](../ui/src/lib/settings/search-skills.ts#L5)
- [`skills.supporting-files`](../ui/src/lib/settings/search-skills.ts#L31)

</details>

<details>
<summary>29 Skill catalog · 3</summary>

- [`skills.catalog.add-catalog`](../ui/src/lib/settings/search-skills.ts#L49) · [`skills.catalog.search`](../ui/src/lib/settings/search-skills.ts#L43) · [`skills.catalog.source`](../ui/src/lib/settings/search-skills.ts#L37)

</details>
