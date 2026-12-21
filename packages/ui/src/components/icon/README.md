# Icon System

ling renders Kubai Line outlines through one shared SVG sprite. Brand marks, avatars and file type icons keep their own artwork.

## Usage

```tsx
import { Icon } from "@/components/icon/Icon";

<Icon name="arrow-down-s" className="h-4 w-4" />
<Icon name="loader-4" className="size-4 animate-spin" />
```

## Icon names and motion

Keep the existing kebab-case names used by the app, native chat and extension manifests.
To add a control, map its name to a Kubai Line name in `scripts/icons/kubai.mjs` and run
`bun run icons:generate`. Use the outline variant for both static and animated icons.
Register product artwork in `scripts/icons/brands.mjs`, application marks in
`scripts/icons/open-in-apps.mjs` and lead faces in `scripts/icons/lead-bots.mjs`.

`iconMarkup.ts` uses a 2-unit stroke, emphasizes selected states with a 3-unit stroke and gives every SVG mask a unique ID.
`iconMotion.ts` animates a local copy on pointer hover, visible keyboard focus or touch.
The shared symbol stays still. For custom controls use `data-kubai-trigger` on the
interactive host or `data-kubai-still` to opt out. Disabled controls and users who
prefer reduced motion keep the static sprite.

## Sizing

The `Icon` component does not have a `size` prop. Use Tailwind classes instead:

```tsx
<Icon name="arrow-down-s" className="h-4 w-4" />   {/* 16px */}
<Icon name="arrow-down-s" className="size-5" />      {/* 20px */}
<Icon name="arrow-down-s" className="h-6 w-6" />     {/* 24px */}
```

## Type Safety

```tsx
import type { IconName } from "@/components/icon/icons";

const icon: IconName = "arrow-down-s"; // type-checked
```

## Architecture

- `sprite.ts` — Generated imports and symbol data, regenerated with `bun run icons:generate`
- `Icon.tsx` — The `<Icon>` component, injects sprite on first mount
- `icons.ts` — TypeScript type `IconName`

The sprite is injected as a hidden `<svg id="ling-icon-sprite">` element containing `<symbol>` elements. Each `<Icon>` renders `<svg><use href="#oc-{name}"/></svg>`.
