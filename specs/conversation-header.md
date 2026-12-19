# Conversation header

Keep one 48px row for an open conversation, with no divider below it. The session title and preset precede the existing More actions button. Utilities and the right sidebar control remain on the right. The empty workspace keeps its existing header.

The session store owns view selection. More actions lists registered non-chat views, including Trajectory only when developer tools are enabled. Selecting a view activates the same session binding as before. A non-chat view offers a direct return to Chat. A menu opened for a different session cannot switch the current one.

Keep plugin view registrations, custom view actions, session export and other menu contributions. The conversation menu omits the Feedback item, plugin discovery and creation. Message ratings and the /feedback command remain available. The sidebar and right panel retain those actions.

Verify switching, returning, dynamic views, narrow windows, long titles, keyboard menu operation, and macOS drag regions.

## Sidebar brand

The default sidebar shows the LING app icon and handwritten wordmark. The collapsed rail uses the icon alone. Both brand slots remain replaceable. The brand shows no build or version text and has no clipboard action. Preserve window dragging on macOS and the existing New Session and expand controls.

## Sidebar settings

The footer opens Settings directly in one click for signed-in and signed-out users. Keep the gear icon, localized name, shortcut and focus return. Do not show an account popup, login or contact link here. The signed-in Account section owns confirmed sign-out. Model authorization requests, expiry notifications and onboarding remain independent of sidebar navigation.

Where Settings shows Back to workspace, omit the built-in Open configuration file and Close buttons from the header and tab order. Keep the page position, plugin actions, Escape and focus return. The compact browser layout below 768px keeps its header controls because it has no sidebar back button.

Use compact settings rows with hairline dividers. Models owns the selected provider and shows its existing editor beside the provider list, or below it in narrow windows. Switching providers preserves drafts. A refresh keeps the selection if available. Keep the account, authentication, add, delete confirmation and plugin flows intact.

Show provider marks in navigation, selection and detail headers. The detail pane uses a compact authorization area and a divided model list with model marks, context and image capability when known. Displaying the installed catalog must not write a model override. Switches for unmodified built-in models edit the existing model list draft until Apply. Keep at least one selected because an empty list restores the entire catalog. Custom rows retain explicit removal. Add provider starts with the sign-in method in the same pane. Use the Host's available account methods, including a direct Radius entry where available, and retain custom endpoints under API key. Back returns to the previous step.

## Bottom terminal

A selected session, including an empty one, exposes a terminal toggle beside the right sidebar control. The desktop shortcut is Command+J on macOS and Control+J on Windows and Linux. The existing new-terminal command still opens a separate right sidebar tab. Without a selected session, the toggle is absent and the command is blocked.

The main conversation owns the session-scoped bottom slot and header controls. The terminal plugin owns an ordered set of bottom tabs and the active tab per session. The panel resizes vertically within the center column. Sidebars and the global shell bottom slot are independent.

- Open the first shell on demand. The plus button starts and selects another shell. Label tabs with their starting directory and reuse the lowest free number for duplicate names.
- Keep every bottom tab and sidebar terminal in the controller's retained inventory, including when hidden or switching sessions. They share the existing session quota. After a reload, reopening the panel restores the order and selection of bound terminals.
- Switching tabs preserves their shells and panel height. Closing a background tab preserves the selection. Closing the active tab selects its left neighbor, or the first remaining tab. Closing the last tab hides the panel. Only the closed terminal gets a termination request.
- Keep the selected tab reachable by keyboard and scroll it into view in narrow windows. Verify independent input and output, collapse and return, resize, session changes, reload, explicit close and plugin disposal.
