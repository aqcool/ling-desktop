import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

/** @param {import("@ling-dev/plugin-api").ExtensionContext} ctx */
export function activate(ctx) {
  const path = join(ctx.extension.dataPath, "format");
  const read = {
    async run() {
      const { city } = await ctx.configuration.read();
      try {
        return { city, hour12: (await readFile(path, "utf8")) === "12" };
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
        return { city, hour12: false };
      }
    },
  };
  const uri = "clock://local/display";
  const clocks = new Set();
  ctx.views.register("clock", {
    entry: "clock.html",
    onDidOpen(view) {
      clocks.add(view);
      const locale = ctx.env.onDidChange(() => view.notify(uri));
      view.onDidClose(() => {
        locale.dispose();
        clocks.delete(view);
      });
    },
    resources: {
      [uri]: {
        mimeType: "application/json",
        async read() {
          const { locale } = await ctx.env.get();
          return JSON.stringify({ ...(await read.run()), locale });
        },
      },
    },
  });
  ctx.views.register("preferences", {
    entry: "settings.html",
    tools: {
      read,
      save: {
        inputSchema: {
          type: "object",
          properties: { hour12: { type: "boolean" } },
          required: ["hour12"],
        },
        async run({ hour12 }) {
          if (typeof hour12 !== "boolean") throw new Error("Invalid time format");
          await writeFile(path, hour12 ? "12" : "24");
          for (const view of clocks) view.notify(uri);
          return { hour12 };
        },
      },
    },
  });
}
