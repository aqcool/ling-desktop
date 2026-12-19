# Web UI style reference

English | [中文](web-styling.zh.md)

This reference defines styling ownership and component rules for browser client packages. The current token values live in [`packages/client/ui-theme/src/styles/`](../packages/client/ui-theme/src/styles/); this document does not duplicate that generated-by-source inventory.

## Ownership

[`ui-theme`](../packages/client/ui-theme/README.md) owns the shadcn/ui Neutral default theme, Tailwind entry, and user theme preferences. [`ui-layout`](../packages/client/ui-layout/README.md) applies the active theme.

The [Tailwind CSS v4 entry](../packages/client/ui-theme/src/styles/tailwind.css) is the single application stylesheet, loaded by the Web entry before plugin activation. It maps theme tokens to semantic utilities and owns shared document and window-drag rules. Use classes such as `bg-background`, `text-foreground` and `border-border` directly in components. Keep shared colors, typography, elevation and motion in `ui-theme`.

[Package style isolation](../packages/client/ui-renderer/README.md#package-style-isolation) is opt-in: it limits the selected package's selectors, not the global theme or its dependencies’ styles. Only a package being enabled needs to adapt rules that depend on ancestors outside its slot roots.

<a id="component-rules"></a>
## Component rules

- Reuse the control before restyling one: the [ui-primitives component catalog](../packages/client/ui-primitives/README.md#component-catalog) is the only channel that crosses feature packages, and a deliberate visual difference belongs in a prop there rather than in a second copy ([reference](../packages/client/ui-primitives/README.md)).
- Use Tailwind for all application UI. Migrate the styles you change into component classes. Do not add CSS Modules or standalone feature stylesheets.
- Use shadcn/ui semantic utilities and Tailwind default colors for state indicators.
- Use semantic utilities that follow the active theme for light and dark colors. Make other light/dark differences, such as images, canvas drawing and third-party library themes, in JavaScript: a component reads the global [`useTheme`](subsystems/slots.md#framework-provided-hooks) standard prop and the apply layer reads `ctx.theme.getTheme()` and `theme/change`. Branch only on `active.colorScheme` (`'light'` or `'dark'`), never on `preference`, which may be `system`, or on the theme id. Feature plugins neither read nor write `body[data-ds-dark-theme]` or `html[data-ds-theme-source]`; [`verify-theme-attributes`](../scripts/verify-theme-attributes.ts) in the hygiene gates rejects either name in the stylesheets and scripts of `ui-*` and experimental Client plugins.
- Pair font sizes with line heights and use the theme typography variables when an existing role matches.
- Keep source text, terminal output, and diff lines unwrapped when their component contract requires column preservation; use the shared scrollbar styles rather than component-specific scrollbar selectors.
- Use Tailwind utilities for presentation. Inline React styles may pass component-local custom-property values but must not encode theme branches.
- Key a selector's rightmost compound with a class, id, attribute, or type instead of matching through `:not()`, `:empty`, or `:has()`, and keep `:has()` on the styled element; [`verify-css-selectors`](../scripts/verify-css-selectors.ts) enforces the [keyed-selector rule](defensive-patterns/client-components.md#keyed-selectors).
- A relative `url()` in a plugin stylesheet points to a file in the package's `src/client/assets/`, and the build rewrites it to the [package asset](../packages/client/AGENTS.md#dependency-declaration) URL. `data:`, `#fragment`, `/`-rooted, scheme, and empty `url('')` references stay unchanged, a relative file reference with a fragment or query fails the build, and stylesheets from dependencies are not rewritten.
- Put `:hover` selectors under `@media (hover: hover)`, independently of viewport width. Keep selected, expanded, pressed, and keyboard-focus styles outside that condition. Without hover, actions remain visible or accessible through an explicit control; pointer handlers ignore touch when opening hover-only previews. Preserve keyboard focus visibility and reduced-motion behavior.
- Use shadcn/ui component defaults and the Tailwind scale for radii, borders, and shadows.
- Menus use shadcn/ui dropdown components, and searchable lists use Command. MenuNavigation provides application-specific focus, keyboard shortcuts and data-driven rows while callers render the shadcn components directly. Preserve the default component variants and theme tokens.
- Floating panels preserve horizontal anchor alignment when neither vertical side fits. Try vertical window bounds before a fallback that also clears horizontal anchoring; every candidate keeps the window edge and frame margins. Insets computed from `anchor()` stay linear, without `max()` or `clamp()`, because Chromium applies scroll compensation after layout and a clamped value drifts from a trigger in a sticky or scrolling container. The margins come from the insets on the sides not computed from `anchor()` and from the `position-try` fallbacks.

- Dropdown and Command surfaces use the semantic shadcn/ui popover background and foreground tokens.
- Use semantic foreground colors for links and retain clear hover and keyboard focus feedback.

<a id="input-capabilities"></a>
## Input capabilities

`pointer` and `hover` describe the primary pointing device chosen by the browser; `any-hover` considers every available pointing device. None detects a physical keyboard.

- Use `(pointer: coarse)` for presentation that depends on pointing accuracy, such as touch-sized controls and text fields.
- Keep CSS hover effects under `(hover: hover)` so a touch-first layout remains usable without hover.
- JavaScript hover previews use `(any-hover: hover)` when accepting mouse entry and ignore touch entry. A secondary mouse can therefore open a preview even when the touchscreen remains the primary pointer. Enabling all CSS hover styles through `any-hover` would also enable them for touch-generated `:hover` states.

On a mixed-input device, a mouse preview can appear while the primary-pointer CSS hover style stays inactive. Keyboard focus and shortcut hints follow actual keyboard interaction independently of these capability queries; [Menu and input modality](../packages/client/ui-primitives/README.md#input-modality) define the shared behavior.

<a id="corner-radii-and-settings-cards"></a>
## Corner radii and settings cards

The [shadcn/ui radius reference](ui-radius.md) defines the radius scale, component size mapping, circle and capsule exceptions, nested hover geometry, and settings-card fills and strokes.

## Review the assembled design

Use the [UI review baseline](ui-design-review-cases.md#review-baseline) to combine these material and typography rules with radius, responsive behavior, feedback and artwork guidance across the [entire page or modal](ui-design-review-cases.md#whole-interface-review). Compare all regions and same-role elements within that unit; individually compliant components can still form doubled edges, inconsistent grouping or clipped focus indicators. This document and the theme remain the styling owners.

## Changing the system

Add or change a shared token in the owning `ui-theme` sheet, then consume its semantic alias from feature packages. Update the owning package reference when a public styling contract changes. Visual behavior follows the [testing policy](testing.md); the archived styling-system design records framework rationale.
