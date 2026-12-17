import { readSafeLocalStorage, writeSafeLocalStorage } from "@/lib/browserEnvironment.js";

const key = "ling-pi-default-permission";
export const defaultPermissionOptions = ["build", "guarded", "yolo"] as const;
type DefaultPermission = (typeof defaultPermissionOptions)[number];
export function readPiDefaultPermission(): DefaultPermission {
  const value = readSafeLocalStorage(key);
  return defaultPermissionOptions.find((option) => option === value) ?? "guarded";
}
export function savePiDefaultPermission(value: DefaultPermission) {
  writeSafeLocalStorage(key, value);
  return readPiDefaultPermission();
}
