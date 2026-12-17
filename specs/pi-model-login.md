# Pi model sign-in

Keep the official DeepSeek account, API key, model and session flows independent. Models settings offers OAuth for the installed Pi chat providers that register it, including both OpenAI routes. Preserve custom models, anonymous gateways and explicit API-key references. No new account file or separate model runtime.

## Ownership and order

```mermaid
sequenceDiagram
  participant Page as Models editor
  participant Host as Models controller
  participant Flow as Authorization and Pi
  participant Store as Host credentials
  Page->>Host: oauthProviders (owner only)
  Page->>Host: login with provider and cancellation signal
  Host->>Flow: begin registered Pi OAuth flow
  Flow-->>Page: Private notice or one-use question via Host stream
  Page->>Host: Answer on same private stream with question ID
  Flow->>Store: Persist grant and rotate on refresh
  Store-->>Page: record-updated invalidates settings and picker
  Host-->>Page: Login completed
  Page->>Host: Save route through existing settings action
  Page->>Host: logout removes only the selected Pi grant
```

The Host limits access to registered Pi flows. Never serialize grants or provider exceptions. Bind cancellation to stream lifetime. Only HTTPS authorization links may open. The stable OpenAI installation UUID lives in the Host credential store independently of grants. Pi owns protocol and refresh. A grant is never sent to an overridden endpoint or protocol. Explicit named keys take precedence. Account status denotes local authorization, not verified subscription rights.

## Acceptance

- Codex offers browser and device-code choices. Cancel or disconnect withdraws pending questions. Late replies cannot resume an attempt. A failed re-login retains the account.
- OpenAI offers both OAuth and API Key. Its generated device ID survives another attempt. The editor explains conflicts with custom endpoints and named keys.
- Sign-in followed by Save activates the provider. Closing without saving keeps the grant for a later Save. An OAuth-only provider without a grant or explicit key is unavailable. Signing out retains settings, other providers and official DeepSeek access. DeepSeek sign-in keeps a selected Pi model if it still exists and has a grant.
- Standard API keys, native environment authentication, model overrides and official DeepSeek sign-in and sign-out keep working. No live credentials in tests.

## Google AI Ultra

Offer `google-ai-ultra` alongside the existing Pi routes when its bundled chat catalog is available. Only this route loads the public Pi ModelRuntime on demand. Use its native provider for sign-in, refresh, request authentication and streaming. Keep the ordinary Google API-key route, Vertex, DeepSeek and other providers independent. Use the installed model catalog without reading Pi user configuration, loading Pi user credentials or refreshing other providers. The runtime only supplies the provider. DSH remains the sole owner of stored grants.

```mermaid
sequenceDiagram
  participant UI as Models editor
  participant Host as DSH Pi adapter
  participant Pi as ModelRuntime Ultra provider
  participant Store as DSH credentials
  UI->>Host: Start Ultra sign-in
  Host->>Pi: Load native provider and start OAuth
  Pi-->>UI: Browser link, separate terms notice and masked redirect input via Host
  UI->>Host: Browser callback or manual redirect
  Host->>Store: Save successful grant only
  Host->>Pi: Resolve or refresh grant and stream native model
  UI->>Host: Sign out
  Host->>Store: Remove only the Ultra grant
```

Verify both links stay visible together, cancellation clears both, a failed attempt leaves existing credentials intact, and only an authorized native route can use the subscription. Test without live Google access. Pi documents its built-in Google client as approved for Pi only. Embedding the SDK does not grant another app that approval.
