---
description: "Model selection for the Web GUI: the /model popup and the composer model seat over one per-session provider-grouped directory; for users and maintainers of model routing."
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-model-selection

English | [中文](README.zh.md)

Desktop and Web interactions follow the [product analytics policy](../product-analytics/README.md).

## Summary

The composer and `/model` use the same session catalog. The composer also lets users adjust reasoning effort. Changes apply to the next request. Local continuable subagents can change their own selection independently.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

DeepSeek account and API-key routes appear as separate provider groups, each exposing the same configured model catalog.

When the saved model is missing or no model is selected, “Select model” opens the `/model` search panel. The panel handles loading, empty results and retries.

Mount this plugin alongside `ui-conversation` and the commands package. Click the current model to open the Kokonut UI picker. Use the model list to switch routes and the slider to adjust effort. The picker supports dragging and arrow keys. Escape closes it.

Right-click the picker or press Shift+F10 while it has focus to access plugin settings and `/model` search. Opening search this way keeps the composer draft intact.

### Model and effort

Use `/model` to search by model name, ID or description. Navigate with the arrow keys and press Enter to select.

Clear the query to restore the full list grouped by provider.

DeepSeek Account and DeepSeek API appear first, followed by other providers in catalog order. The picker includes model descriptions and provider names. The Chinese UI translates standard effort levels and keeps custom labels. DeepSeek routes omit `off` unless it is the default or current selection.

Switching models from either entry uses the target model’s default effort. Selecting the current model keeps its effort. When a provider specifies no default, Default sends no explicit effort.

### Model label extensions

The options menu presents the current model through `conversation.input.model.label` with `placement: 'trigger'`. It supplies the provider ID and display name, model catalog entry and selection state.

Contributions render non-interactive inline content. The fallback shows the model icon, name and optional localized badge. The picker receives model or provider artwork through the Kokonut UI `icon` prop.

Import this package's `/client` declarations type-only, then register through `ctx.slots.inject('conversation.input.model.label', () => ctx.slots.register({ name: 'conversation.input.model.label' }, ModelLabel))`. Derive `ModelLabel` props from `PropsRuntime<'conversation.input.model.label'>`; use provider IDs to choose Tailwind classes and retain `model.name` as the text. Registration follows the declaration and contributing plugin lifetimes.

### Unroutable sessions

Catalog availability does not block sending with a saved selection; request execution reports missing credentials or unavailable models. Refreshes and refresh failures retain the last displayed selection and groups. A Host reset clears that display. Sign-out hides the account provider from the picker while preserving the saved provider/model ID and reasoning effort. Signing in restores the catalog name when that model is available again. Existing session logs remain unchanged.

### Selection failures

When another writer owns the Session, model-selection failures tell the user to quit other running DSH instances and retry.

The session-scoped `conversation.input.model.options` list adds controls after the search action. Use `DropdownMenuItem` for arrow key navigation. Tab closes the menu. Entries call `openPane({ key, title })` to show content registered in the session-scoped keyed `conversation.input.model.pane` slot; the invoking button's `data-model-menu-pane` must match the key. Root and detail entries receive `locked`, `reportFailure(message)`, and `dismiss()`: the lock includes model or effort saves, failures use the menu owner's toast, and dismissal focuses its trigger synchronously before another overlay opens. Contributing plugins own settings and confirmation logic. The menu exposes a detail pane as a group named by `title`; the pane places its own initial focus, and focus otherwise stays on the menu surface. Escape returns focus to the invoking row; Tab closes a detail pane without activating its switch.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

The composer passes the catalog, controlled selection and change handler directly to `AiModelSelector`. Long model lists scroll inside the picker. Plugin settings use its context menu.

<details>
<summary>Implementation internals — click to expand</summary>

`ModelSelect` and `/model` share [provider ordering](src/client/provider-order.ts) and [selection rules](src/client/directory.ts). The [popupSelect API](../ui-commands/README.md#use-this-package) handles grouped [text search](../../util/text-search/README.md).

Two entries over ONE per-session directory owned by `ModelDirectoryResolver` (`ctx.modelDirectories`): the `/model` popupSelect contribution (registered through `ctx.commandUi`) and the composer's named `conversation.input.model` seat both load the session's available directory through `models.catalog` and submit through the same `ModelDirectory` instance, so a switch made in either entry is what the other shows next. Directory loads and selections share a generation counter so an older response never overwrites a newer one. The directory publishes the latest submitted selection as `pending` until it settles or a connection reset invalidates it; a connection reset drops every resident projection and repulls the Host-restored selection before display. Directories are per-session, resolved lazily, and disposed with the session scope; ordinary Sessions call `session.selectModel`, while local continuable subagents call `subagents.selectModelByUser` with the child Session id and read the child’s own `modelSelection` projection. Every resident directory refetches directly on forwarded `llm/adapters-updated`, `llm/models-updated`, `settings/document-updated`, and credential update events.

Both entries subscribe to `modelSelection` updates on the Session control stream. A cold child's choice is recorded through a briefly restored child Agent, so every open Client receives it without another projection request. Disposal or reconnection invalidates pending selections.

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

Read these pages when the model surface is not enough. They move from the browser surfaces to the command popup shell and the selection contract.

- [ui-commands](../ui-commands/README.md) — the popupSelect shell the `/model` contribution registers into.
- [ui-conversation](../ui-conversation/README.md) — declares the composer's `conversation.input.model` seat.
- [dsh-agent-default-model](../../core/agent-default-model/README.md) — the default-model service for sessions that never choose.
- [Client package map](../README.md) — adjacent browser UI packages.

-----

<a id="model-experience"></a>
## Model Experience

Indirectly, through the model choice both entries submit: the Host snapshots the complete `ModelSelection` at the next prompt-assembly boundary and owns the model-visible effect, while a running step keeps its assembled selection.

#### KV Cache effect

Switching the route can reduce or invalidate provider-side cache reuse for subsequent requests; the prompt prefix itself is untouched.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

These limits define the current model surface. They are current package constraints, not a general model-router comparison or a task backlog.

- **Selection requires an existing conversation** — ordinary Sessions and local continuable children support it; one-shot, unknown-mode, and external subagents remain read-only. A child choice requires access to a resumable local child Session.
- **Directory names are presentation-only** — selection and persistence use provider/model/effort ids; a provider whose catalog or exact-model metadata lookup fails lists as an unselectable failure row until reload.
- **Effort choices** follow the model’s advertised levels. The slider stays hidden for models without adjustable effort.
- **Catalog badges** appear in `/model` and in the options menu for the current model.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
