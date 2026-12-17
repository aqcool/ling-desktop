import { z } from "zod";
import type { ExtensionManifest } from "./manifest.js";
import type { ManifestSlots } from "./manifestSlots.js";
const name = z
  .string()
  .regex(/^[a-zA-Z0-9_@][a-zA-Z0-9_@./-]{0,127}$/)
  .refine((k) => !Object.hasOwn(Object.prototype, k) && k !== "prototype");
const key = name.refine((k) => !k.includes("/") && !k.includes("."));
const field = z
  .strictObject({
    key,
    label: z.string().trim().min(1).max(120),
    description: z.string().max(500).optional(),
    type: z.enum(["text", "secret", "number", "boolean", "select", "file", "directory"]),
    required: z.boolean().optional(),
    min: z.number().optional(),
    max: z.number().optional(),
    options: z
      .array(z.string().min(1))
      .min(1)
      .max(100)
      .refine((items) => new Set(items).size === items.length)
      .optional(),
  })
  .refine(
    (f) =>
      (f.type === "select") === !!f.options &&
      ((f.min === undefined && f.max === undefined) ||
        (f.type === "number" && (f.min === undefined || f.max === undefined || f.min <= f.max))),
  );
export const packageOptionsSchema = z.strictObject({
  desktop: z.strictObject({ extension: z.unknown(), slots: z.unknown().optional() }).optional(),
  settings: z
    .array(field)
    .max(100)
    .refine((fields) => new Set(fields.map((f) => f.key)).size === fields.length)
    .optional(),
  requires: z
    .strictObject({
      commands: z
        .array(z.string().regex(/^[\w+-][\w.+-]{0,99}$/))
        .max(32)
        .optional(),
      plugins: z.record(name, z.string().regex(/^\^?\d+\.\d+\.\d+$/)).optional(),
    })
    .optional(),
  mcpServers: z
    .record(
      key,
      z.union([
        z.strictObject({
          command: z.string().trim().min(1).max(1024),
          args: z.array(z.string().max(4096)).max(64).optional(),
        }),
        z.strictObject({
          url: z
            .string()
            .url()
            .refine((s) => {
              try {
                const u = new URL(s);
                return (
                  ["http:", "https:"].includes(u.protocol) &&
                  !u.username &&
                  !u.password &&
                  !u.search &&
                  !u.hash
                );
              } catch {
                return false;
              }
            }),
        }),
      ]),
    )
    .optional(),
});
export type DesktopPackageOptions = z.infer<typeof packageOptionsSchema> & {
  desktop?: { extension: ExtensionManifest; slots?: ManifestSlots };
};
export type PackageField = z.infer<typeof field>;
export const packageInfoSchema = z.object({
  source: z.string().min(1),
  settings: z.array(field).optional(),
  problem: z.enum(["invalid", "incompatible", "dependencies", "changed"]).optional(),
  hasEntry: z.boolean().optional(),
  slots: z.array(z.string()).optional(),
  dependencies: z.array(z.object({ name: z.string(), ok: z.boolean() })).optional(),
  servers: z
    .array(
      z.object({
        name: z.string(),
        preview: z.string(),
        conflict: z.boolean(),
        registered: z.boolean(),
      }),
    )
    .optional(),
});
export const packageIdSchema = z.string().regex(/^pi-[a-f0-9]{64}$/);
export const packageRefSchema = z.strictObject({
  pluginId: packageIdSchema,
  fingerprint: z.string().regex(/^[a-f0-9]{64}$/),
});
export type PackageRef = z.infer<typeof packageRefSchema>;
const value = z.union([z.string().max(32768), z.number(), z.boolean()]);
export const packageValuesSchema = z.record(key, value);
export type PackageValues = z.infer<typeof packageValuesSchema>;
export interface PackageSettings {
  revision: string;
  values: PackageValues;
  secrets: string[];
}
export const packageSaveSchema = packageRefSchema.extend({
  revision: z.string(),
  values: z.record(key, value.nullable()),
});
export type PackageSave = z.infer<typeof packageSaveSchema>;
