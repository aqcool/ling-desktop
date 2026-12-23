# Computer control

In the local desktop app, open Settings → General → Computer control, or use
the + menu in the composer. Turn it on before sending the prompt. While
enabled, local chats can view and control apps without further prompts from
Ling. The model receives window content and screenshots. Input defaults to
the background, but the agent can bring a window to the foreground.
Turning the switch off stops all sessions.

On macOS grant Accessibility to **Ling Computer Use** and Screen Recording
to **Ling**. In development the helper runs outside the app bundle and
needs both permissions.
Drag the Ling icon from the guide into the System Settings list if the app
is missing. Turn on the switch. The guide checks each permission, opens the
remaining pane and closes when both are granted. The helper has its own bundle identifier,
`com.aqcool.ling.computer-use`. The development build needs Xcode command
line tools to compile it. Release builds stage the helper before signing.

On Windows use the interactive desktop. A process running at a lower
integrity level may be unable to control an elevated window.

On Linux use a glibc desktop with X11 or Wayland. AT-SPI needs a session bus.
Cua's native Wayland backend is experimental. On Sway install `wtype` for
keyboard input and start Ling in the compositor session. Other compositors
may require a desktop portal and interactive consent. Availability of a
window, background input and capture depends on the compositor and app.

The preview starts when the agent binds a window in the current turn.
Listing apps or windows, launching an app and waiting do not start a preview.
Each additional window bound in that turn joins the stack. Click an
exposed window to bring its preview forward. Only the front preview
refreshes. Hover or focus the stack for more windows and controls. Switching
previews leaves the agent's input bound to its own window. Hide leaves work
running. Reopen the preview from settings. Take over stops the selected
session and asks the OS to bring the previewed window forward. Stop ends
control without focusing it.

## Runtime

When enabled, the local composer binds the session and prompt IDs in the
main process. The preload flag only skips unnecessary calls. Main checks
the current setting and the local sender on every request.
The managed OpenCode plugin registers `ling_computer` for direct and Code Mode
calls. The server resolves the session directory and latest user prompt itself.
It sends typed requests through the desktop service connection, or directly
to the embedded host. HMR uses an authenticated local pipe. The renderer
cannot submit driver actions. Standalone servers, external OpenCode plugins,
remote hosts and isolated spaces have no computer control bridge.

The main process saves only the computer control switch. Each turn has
a separate driver session and a serial queue. The host reserves a process
for one session at a time. It checks window identity before input and never
retries uncertain actions. Stop, cancellation, idle, a new prompt, screen
lock, disconnect and quit invalidate control. A turn expires after 30 minutes.
The worker loads the embedded SDK on demand. Window frames for the floating
preview stay local. Binding shares the first capture with the preview.
Switching targets discards late frames. Only explicit tool results go to the model.

A driver timeout cancels that request. A lost worker connection ends all
sessions. If input was partial, refused or appeared to have no effect,
inspect the window before continuing. A batch stops at that step.

## Build and verification

Run `bun run --cwd packages/computer-use test` for binding, cancellation,
grant and input isolation tests. The Electron after-pack hook stages the SDK
for the target OS and architecture from SHA-512-verified archives in the
lockfile. The application content check verifies the driver and helper
binaries before signing. To stage assets independently use
`node packages/computer-use/scripts/prepare.mjs DESTINATION PLATFORM ARCH`.
Supported platform names are darwin, linux and win32. Architectures are
arm64 and x64. macOS staging requires a Mac.
