---
kind: upgrade-guide
description: "Client plugins and custom Web compositions must use the new ui-components package name."
---

# Shared UI package renamed to `ui-components`

English | [中文](guide.zh.md)

## Change

The shared UI package is now `@deepseek-ai/dsh-client-ui-components`. The browser module table no longer registers `@deepseek-ai/dsh-client-ui-primitives`. The bundled desktop and Web clients already use the new name.

## Migration

1. In external plugins, rename the dependency in `package.json` and update imports, module declarations and build externals. Use `import { UiButton } from '@deepseek-ai/dsh-client-ui-components/client'` for client code.
2. If you maintain a custom `cordis.yml` or `cordis.patch.yml`, change the shared UI entry and any references to its ID from `ui-primitives` to `ui-components`. Set its `name` to `@deepseek-ai/dsh-client-ui-components`.
3. Install dependencies, rebuild the plugin and restart the client. Open a view that uses a shared control and check that the browser reports no missing module.
