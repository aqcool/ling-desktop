# Ling Mobile

Expo SDK 58 and React Native 0.88 development build for iOS and Android. The native client opens the latest phone conversation or an empty composer. [Design and settings inventory](design.md) maps mobile settings to their desktop sources.

## Run

Use Node 24.14 or later and the Bun version in the root package manifest. Run these commands at the repository root.

```sh
bun install --frozen-lockfile
bun run mobile:web
```

For a device build run `bun run mobile:ios` on macOS with Xcode and CocoaPods, or `bun run mobile:android` with Android SDK 37, an available device and a JDK. Set `ANDROID_HOME` to the SDK directory. Use `bun run mobile:start` to reconnect a development build to Metro. This project targets a development client.

Native prebuild downloads the full [NodeMobile 24.22.1-0 prerelease](https://github.com/fogtape/nodejs-mobile/releases/tag/v24.22.1-0), verifies the platform archive against the pinned SHA-256 and bundles OpenCode with Bun. Install `unzip` and, for Android, the NDK and CMake. Rebuild the development client after engine or native changes. Metro only refreshes the React Native UI.

## Native notifications and dictation

Rebuild the native client to include these capabilities.

- iOS needs a provisioning profile with Push Notifications for `com.aqcool.ling.mobile`. Prebuild defaults to sandbox for development and production when `LING_BUILD` is set. Set `LING_APNS_ENV` to `sandbox` or `production` to match the signing profile, including when re-signing an unsigned build.
- For Android, set `LING_GOOGLE_SERVICES_FILE` to an absolute path outside the checkout pointing to the app's Firebase `google-services.json` before prebuild. Use the same Firebase project as the push relay. The Android release workflow accepts the file as the base64-encoded `ANDROID_GOOGLE_SERVICES_BASE64` secret. Without it the client can still run, with FCM unavailable.
- Pair a computer with internet delivery enabled and turn on background push in Notifications. The computer sends events through its [push service](../web/server/lib/notifications/APNS.md). The generic alert can include the session name. Message content is omitted. The phone's own embedded agent does not send remote notifications. Disconnect online to remove the subscription. After a restart or an offline disconnect, revoke the old phone pairing on that computer if removal is unconfirmed.
- Tap the microphone to dictate into the current draft. Voice settings control the language and optional automatic send. System recognition can use a network service. Ling does not forward audio to the paired computer.

## Use a live host

- **Phone** starts OpenCode inside the app. The workspace and session database live in private app storage. Choose an available chat model. A hosted model still needs internet access and may send content to its provider. For providers accepting a single API key, open the session menu, then Settings, Providers and Add API Key. The OS presents a secure input for the selected integration. Other authentication flows are unavailable here. Local shell commands and access outside the workspace are disabled by default.
- **Computer** pairs through the host selector at the top of the session menu. Create a phone QR code on the computer. Select the relay option for access away from home. On the phone, scan the code or paste the copied link. Check the computer and destination before tapping to connect. Scanning requires a native build with camera access. Use paste on a simulator.
- The phone supports encrypted WSS relay pairing and direct HTTPS with a trusted certificate. Literal HTTP loopback is for local development. Cleartext LAN, public tunnel sessions, custom pairing headers and account grants are unavailable. Pairing credentials stay in memory. Disconnecting forgets the local connection. Revoke the client on the computer to invalidate its token.
- Open the session menu to search loaded conversations, browse projects, rename, archive or restore a conversation and inspect current activity. Usage shows the returned session totals. New conversations start as drafts. The first send creates the server session.
- Open the title for details or the folder for the current workspace. Text previews are limited to 512 KiB. The composer can include one workspace file or skill, choose a model, agent and available variant, send text or stop a run. Approve or reject requests inside the conversation.
- Open Settings from the session footer. Change the interface language, text size, line height, conversation width, input behavior, focused alerts and device speech preferences on the phone. Speech uses system voices. Alerts follow the open conversation while the app is active.
- Under the selected host, choose defaults for new conversations and manage providers, agents, commands, skills, snippets, MCP servers, behavior and context settings. Local defaults survive a restart. Defaults selected for a connected directory last for that connection. The composer can insert a saved snippet into the draft.
- A paired computer also exposes its global preferences, project environment, integrations, routing, extensions, plugin management, skill catalog, prompt overrides, Git preferences, quotas, isolated spaces and connection details. Writes here affect the paired computer. Computer account, connected device and tunnel views report status only.
- Overview lists conversations with pending requests. Switch hosts through the session list. Each connection owns its drafts. After an interruption, refresh to check the history and queue before retrying. The phone does not transfer conversations between hosts.

## Try the sample

Open the web preview. The sample starts in the lake conversation. Open the web root with `?intro=1` to preview first use. Start a phone conversation or simulate pairing a computer. The demo does not use the camera.

1. Switch the lake card between morning and sunset. Copy or inspect the route, then approve saving it. Changing the saved route requires confirmation. Ask for a checklist to open the packing list.
2. Type a draft. Open the top menu and switch to the computer. Return to the phone to recover the draft.
3. Tap the model name to change the current conversation. Open settings from the sessions footer to change host defaults, interactive cards or the phone’s appearance.
4. Tap the title to view session details. On the handoff page, disconnect the destination, reconnect and confirm. Both hosts keep a copy of the sent history.
5. Choose MacBook Pro and open Overview. Resolve the sample write request in the original conversation. The Atlas workspace shows the change only after approval.
6. In Scheduled tasks, select 溪山周刊. Choose an existing conversation or create one per run. Review the schedule, simulate a run and open the result.
7. Search settings for a model, skill, extension or app preference. Model defaults apply to new conversations. A temporary selection in the composer belongs to that conversation. The local engine switch leaves computer sessions available.
8. On the computer, open Atlas to compare results, inspect Lead tasks or create a sample environment. A workspace shows the proposed change before it is applied. The terminal and workflow reports use fixed sample data.

The demo resets on reload. Its messages, devices, files, handoffs, schedules, settings and usage are simulated. It never contacts a provider or requests credentials. The app keeps the previous application identifier and has no migration for older installations. Use a test device or profile and keep this build out of production.

The workspace keeps unsaved notes by project and host until reload. A queued message can return to the composer once its draft and attachment are clear.

## Checks

```sh
bun run --cwd packages/mobile test
bun run type-check:mobile
bun run lint:mobile
bun run mobile:build
bun run --cwd packages/mobile build:web
```

The native export produces Hermes bundles and a separate DOM bundle under `packages/mobile/dist`. To compile without launching a device use `bun run mobile:build:android:debug` or `bun run mobile:build:ios:simulator`. Android writes the debug APK to `packages/mobile/android/app/build/outputs/apk/debug/`. Metro serves its JavaScript during development.
