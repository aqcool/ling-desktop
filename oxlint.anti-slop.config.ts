import { defineConfig } from "oxlint";

// This config runs the rules that have a backlog: the vendored anti-slop plugin
// and Ling's own ratcheted rules, through `bun run deslop` and the
// ratchet in `bun run check:changed`. The general-purpose lint is
// `oxlint.config.ts`, run by `bun run lint`.
export default defineConfig({
  categories: {
    correctness: "off",
  },
  ignorePatterns: [
    "**/node_modules/**",
    "**/dist/**",
    "**/build/**",
    "**/out/**",
    "**/.next/**",
    "**/ios/**",
    "**/android/**",
    ".agents/**",
    ".claude/**",
    ".conductor/**",
    ".opencode/**",
    ".ling/**",
    ".tmp/**",
    // Bundles built from the TypeScript sources beside them; the sources are linted.
    "packages/sdk/examples/**/*.js",
    "patches/**",
    "bun-patches/**",
    "tools/oxlint/**",
  ],
  jsPlugins: [
    { name: "anti-slop", specifier: "./tools/oxlint/anti-slop/index.ts" },
    { name: "ling", specifier: "./tools/oxlint/ling/index.ts" },
  ],
  rules: {
    "anti-slop/no-chained-type-assertions": "error",
    "anti-slop/no-conditional-empty-object-spread": "error",
    "anti-slop/no-known-value-widening": "error",
    "anti-slop/no-module-mocking": "error",
    "anti-slop/no-object-parameters": "error",
    "anti-slop/no-reflect-apply": "error",
    "anti-slop/no-reflect-get": "error",
    "anti-slop/no-runtime-typeof": "error",
    "anti-slop/no-shape-in-symbol-names": "error",
    "anti-slop/no-unknown-parameters": "error",
    "anti-slop/no-unknown-returns": "error",
    "anti-slop/no-unknown-type-aliases": "error",
    "anti-slop/no-unsafe-dictionary-type": "error",
    "anti-slop/no-widen-then-assert": "error",
    "anti-slop/require-safety-comment-for-type-assertion": "error",
    "ling/no-app-imports-in-opencode": "error",
    "ling/no-comments": "error",
    "ling/no-effects-in-components": "error",
    "ling/no-module-mocks-in-tests": "error",
    "ling/no-raw-fetch": "error",
    "ling/no-real-waits-in-tests": "error",
    "ling/no-source-text-in-tests": "error",
    "ling/no-timers": "error",
    "ling/no-wire-client-imports": "error",
  },
  overrides: [{
    files: ["packages/web/server/**/*.ts", "packages/web/bin/**/*.ts"],
    rules: {
      "anti-slop/no-runtime-typeof": ["error", { allowInTypeGuards: true, allowInParsers: ["(?:^|/)packages/web/server/lib/shared/[^/]+\\.ts$"] }],
      "anti-slop/no-unknown-parameters": ["error", { allowInTypeGuards: true, allowInParsers: ["(?:^|/)packages/web/server/lib/shared/[^/]+\\.ts$"] }],
      "anti-slop/no-unsafe-dictionary-type": ["error", { allowInTypeGuards: true }],
    },
  }],
});
