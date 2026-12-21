# ling brand assets

Run `bun run brand:generate` at the repository root. The generator writes SVG, PNG, ICO, Android vectors, the iOS icon document, the UI logo paths and the icon sprite. On macOS it also compiles both desktop icon sets with Xcode's `actool`. Run `bun run brand:generate --check` to check the generated text files. Raster output depends on the local libvips build.

## Sources

- `geometry.mjs` defines the three folds on a 32-unit grid. The standard tile uses the fold-indigo palette. Canary uses fold-coral. The desktop appearance picker keeps its separate icon choices.
- `generate.mjs` writes the two inline logos between the `brand:flat-logo` markers, the generated UI art and the monochrome tray frames. The tray leaves room for the unread dot. The generator uses the native splash image dimensions and the Control Center symbol's existing guides.
- `raster.mjs` renders the artwork and assembles the Windows icon sizes. The macOS icon includes a transparent margin for the Dock.
- `LingLogo.tsx` draws the theme-aware mark. Loading states highlight one fold at a time and respect reduced motion. The empty window frame uses the theme background until the UI loads.
