import type { ImportZCodeSessionInput } from "./contract.js";
import { importZCodeSession } from "./import-session.js";

export function examplePiSessionMigration(input: ImportZCodeSessionInput) {
  return importZCodeSession(input);
}
