# External services used by ling

This inventory covers OpenChamber services referenced by the desktop app, its web server and shared clients. It follows the source code and default configuration. It does not measure live traffic, check service availability or describe how remote operators retain data. Existing pairings, accounts, extensions and workflows can change what happens at startup.

**Turning off account sign-in or remote access alone does not stop all upstream requests.** Sharing, workflow webhooks, push delivery and Linear authorization have separate triggers. A remote server makes its own requests using its own configuration. Every contacted service can observe the connecting IP address and request timing.

## What can run in the background

### Remote access and paired machines

The host defaults to `wss://relay.openchamber.dev/ws`. A fresh installation without relay demand has no persistent host connection. Creating a pairing link with relay access can enable it. On startup and during reconciliation, a pending relay pairing, an active relay client or account wake can restore it. A paired machine may also connect through a saved route. Pairing records without an explicit relay URL can use the default.

The relay receives routing IDs, public keys, signed messages and encrypted tunnel traffic. It can observe sizes and timing. Use direct connections and remove relay demand to stop hosting. `LING_RELAY_HOST=off` suppresses passive hosting only. An explicit pairing can still start it. To use a compatible relay, pin its WebSocket URL with machine policy `relayUrl` or, when policy permits, `LING_RELAY_URL`. An invalid value can fall back to the default outside enterprise mode. Check existing client routes separately.

[Host lifecycle](../packages/web/server/lib/relay/service.ts) · [Demand and startup](../packages/web/server/runtime.ts) · [Machine pairing](../packages/web/server/lib/nodes/pairing-link.ts) · [Client pairing](../packages/ui/src/lib/connectionPayload.ts)

### Shared pages

Creating a link, checking outstanding shares, collecting replies and closing a share use the HTTP base derived from the relay URL, normally `https://relay.openchamber.dev/p`. This works independently of the host connection. The relay receives encrypted page content, share IDs, expiry and authorization metadata, status queries and encrypted replies. The link key is in the URL fragment. Opening an incoming link can also contact `https://share.openchamber.dev`. That origin is accepted for incoming links outside enterprise mode, even with a custom relay.

Avoid creating or opening shares and close outstanding shares to stop their polling. New link shares follow the relay pin. Enterprise mode restricts link handling to the pinned relay and disables it without a pin. Account-addressed pages use the separate account relay below.

[Relay requests](../packages/web/server/lib/share-pages/relay-client.ts) · [Accepted links](../packages/web/server/lib/share-pages/received-link.ts) · [Page lifecycle](../packages/web/server/lib/share-pages/DOCUMENTATION.md)

### Workflow webhooks

With stored hooks and an allowed relay, the server syncs at startup, on changes and approximately once a minute against the same relay under `/h/`. It sends signed requests with the server ID, public key, hook IDs, acceptance flags and delivery acknowledgements. **The relay receives the sender's original HTTP event before encrypting it for the host.**

A paused hook can still appear in sync requests. A sender using the direct `/api/hooks/<id>` route bypasses the mailbox for that delivery. This does not disable sync. To avoid upstream polling, use a compatible pinned relay, disallow relay access by policy or keep no stored hooks. No separate mailbox switch was found in the polling path.

[Polling](../packages/web/server/lib/workflows/webhooks/runtime.ts) · [Request fields](../packages/web/server/lib/workflows/webhooks/relay-client.ts) · [Delivery paths](../packages/web/server/lib/workflows/DOCUMENTATION.md)

### iOS notifications

With registered devices, sending or clearing notifications normally uses `https://api.openchamber.dev/v1/push/send` or `/clear`. The relay receives device tokens, environment, signed sender information and notification metadata such as title, badge, tags and routing data. For devices with a push key the body is blanked and encrypted content is attached. A device without a push key can receive a plaintext body through the relay.

Remove unneeded push registrations, set `LING_PUSH_RELAY_URL` to a compatible service or use `LING_PUSH_RELAY_DISABLED=true`. Direct delivery then needs Apple credentials in `LING_APNS_*` and still contacts Apple. These options govern the device relay path. Account delivery and browser Web Push have separate routes.

[APNs dispatch and clearing](../packages/web/server/lib/notifications/apns-runtime.ts)

### Accounts, synchronization and account pages

The server sets `ACCOUNTS_LAUNCHED=false`. Without a valid `LING_ACCOUNT_API_URL` it has no default account API. When configured, sign-in exchanges device codes and credentials. Signed-in instances can send heartbeats, device and instance metadata, wake and connection grants, public key material and encrypted sync objects. Account pages exchange authenticated inbox requests, encrypted content and signed replies. The production API `https://api.openchamber.dev` maps to `https://relay.openchamber.dev` for account pages.

Leave the server override unset to keep the default off. A compatible deployment can set the API and `LING_ACCOUNT_RELAY_URL` separately. The phone also reads build settings and its saved endpoint selection. Its runtime switch accepts HTTPS origins under `openchamber.dev` only. Changing the host alone does not change that restriction.

[Server defaults](../packages/web/server/lib/ling-account/endpoint.ts) · [Account requests](../packages/web/server/lib/ling-account/api-client.ts) · [Sync](../packages/web/server/lib/account-sync/DOCUMENTATION.md) · [Inbox](../packages/account-core/src/pages/relay.ts) · [Phone](../packages/ui/src/lib/account/phoneAccountSwitch.ts)

### Extensions installed from Git

The integrations catalog includes `openchamber/openchamber-excalidraw` and `aqcool/ling-resource-monitor` on GitHub. New installs use the catalog URL. Updates use the repository saved at installation. The main layout schedules update checks after 20 seconds and every four hours, subject to server caching. The Git host sees the repository, refs and any applicable Git authentication. The directory and catalog are separate from the repositories. The search provider project is also linked as a vendor resource.

Use local installations or a trusted Git origin to avoid checks against upstream repositories. Installed extensions may make their own requests. The ling app update flag does not control them.

[Catalog](../packages/ui/src/lib/integrations-catalog/registry.ts) · [Scheduling](../packages/ui/src/hooks/useGuestUpdateNotice.ts) · [Server checks](../packages/web/server/lib/guests/updates.ts)

## What needs a user action

| Action | Destination and data | Control |
| --- | --- | --- |
| [Connect Linear](../packages/web/server/lib/linear/oauth.ts) | The default broker at `https://api.openchamber.dev/v1/oauth/linear` registers the transaction, receives the authorization callback and handles polling with state and a claim secret. Token exchange and refresh go directly to Linear. | Skip connection, set `LING_LINEAR_BROKER_URL` or register an OAuth client with a distinct `LING_LINEAR_REDIRECT_URI` and matching [client settings](../packages/web/server/lib/linear/auth.ts). |
| [Install a theme from a link](../packages/web/server/lib/appearance/theme-package.ts) | The server requests the selected URL. The initial host and redirects must use HTTPS on `openchamber.dev` or a subdomain. | Use a local theme. There is no runtime switch to add another download host. |
| [Download local speech models](../packages/web/server/lib/dictation/local/model-catalog.ts) | Parakeet Ultra requests an archive from `github.com/openchamber/openchamber/releases/download/asr-models/`. The download identifies the model and sends no recording. Other models use GitHub or Hugging Face. | Skip the download or choose another model. The catalog URL is fixed. Cloud speech has separate data flows. |
| [Browse community extensions](../packages/ui/src/components/sections/extensions/ExtensionsPage.tsx) or open [walkthrough](../packages/ui/src/components/views/walkthrough/walkthroughAction.ts) and [classification](../packages/ui/src/components/sections/classification/ClassificationProvidersPage.tsx) help | A browser opens the localized directory on `openchamber.dev` or a technical page on `docs.openchamber.dev`. The browser can send cookies for that site. | Skip the link. Opening the directory does not install an extension. |
| [Open the repository or report an issue](../packages/ui/src/components/ui/AboutLinks.tsx) | The browser opens `github.com/aqcool/ling-desktop` or its Issues page. The links carry no diagnostics or session content. | A click opens GitHub. The user chooses what to submit. |

## Other network boundaries

- The regular [desktop feed](../packages/electron/updater-feed.mjs), [UI polling](../packages/ui/src/hooks/useUpdatePolling.ts) and [server package updates](../packages/web/server/lib/package-manager.ts) are disabled for ling. A connected server can run a different build. OpenCode installation, dependency downloads and extension checks have separate controls.
- The [model catalog](../packages/web/server/lib/opencode/models-metadata.ts) can fetch `models.dev/api.json`. [Provider icons](../packages/ui/src/hooks/useProviderLogo.ts) can request a provider ID from `models.dev`. Rendering some chat links can request a [favicon](../packages/ui/src/lib/url.ts) from `icons.duckduckgo.com`, revealing the linked hostname before a click.
- Configured model and speech providers, source control, trackers, tunnels, Web Push, browser pages and third-party extension code can contact additional destinations. Their traffic depends on the chosen services and may include prompts, audio, files or credentials. This inventory covers the built-in upstream connections and is not a complete network allowlist.
