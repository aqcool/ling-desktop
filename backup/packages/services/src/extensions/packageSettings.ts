import { randomUUID } from "node:crypto";
import {
  packageValuesSchema,
  type DesktopPackage,
  type PackageField,
  type PackageSave,
  type PackageSettings,
  type PackageValues,
} from "@ling/shared/extension-host";
import type { ICredentialService } from "../credential/credential.js";

type Store = Pick<ICredentialService, "save" | "load" | "delete">;
type Stored = { revision: string; values: PackageValues; types: Record<string, string> };
const key = (id: string) => "ling:plugin:" + id;

function valid(f: PackageField, v: unknown) {
  switch (f.type) {
    case "boolean":
      return typeof v === "boolean";
    case "number":
      return (
        typeof v === "number" &&
        Number.isFinite(v) &&
        v >= (f.min ?? -Infinity) &&
        v <= (f.max ?? Infinity)
      );
    case "select":
      return typeof v === "string" && f.options?.includes(v);
    default:
      return typeof v === "string" && (!f.required || v.trim().length > 0);
  }
}

export function createPackageSettings(credentials?: Store) {
  async function read(info: DesktopPackage) {
    if (!credentials) throw new Error("Credential store unavailable");
    const raw = await credentials.load(key(info.pluginId));
    const stored: Stored = raw ? JSON.parse(raw) : { revision: "", values: {}, types: {} };
    const values: PackageValues = {};
    // 升级时字段可能改名或从密钥变成普通文本，绝不能按新类型回显旧值。
    for (const f of info.settings ?? []) {
      const v = stored.values[f.key];
      if (stored.types[f.key] === f.type && v !== undefined && valid(f, v)) values[f.key] = v;
    }
    return { revision: stored.revision, values };
  }
  function mask(
    info: DesktopPackage,
    state: { revision: string; values: PackageValues },
  ): PackageSettings {
    const secrets: string[] = [];
    for (const f of info.settings ?? [])
      if (f.type === "secret" && state.values[f.key] !== undefined) {
        secrets.push(f.key);
        delete state.values[f.key];
      }
    return { ...state, secrets };
  }
  return {
    async get(info: DesktopPackage) {
      return mask(info, await read(info));
    },
    async configuration(info: DesktopPackage) {
      return (await read(info)).values;
    },
    async save(info: DesktopPackage, input: PackageSave) {
      const state = await read(info);
      if (!credentials || state.revision !== input.revision)
        throw new Error("Settings changed. Refresh and retry.");
      const fields = info.settings ?? [];
      for (const [k, v] of Object.entries(input.values)) {
        const f = fields.find((f) => f.key === k);
        if (!f) throw new Error("Unknown setting");
        if (v === null) delete state.values[k];
        else if (f.type !== "secret" || v !== "") state.values[k] = v;
      }
      for (const f of fields) {
        const v = state.values[f.key];
        if (v === undefined ? f.required : !valid(f, v))
          throw new Error("Invalid setting: " + f.key);
      }
      state.revision = randomUUID();
      await credentials.save(
        key(info.pluginId),
        JSON.stringify({
          ...state,
          values: packageValuesSchema.parse(state.values),
          types: Object.fromEntries(fields.map((f) => [f.key, f.type])),
        }),
      );
      return mask(info, state);
    },
    async clear(id: string) {
      if (!credentials) throw new Error("Credential store unavailable");
      await credentials.delete(key(id));
    },
  };
}
