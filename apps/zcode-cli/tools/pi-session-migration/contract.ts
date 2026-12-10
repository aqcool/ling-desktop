export interface ImportZCodeSessionInput {
  sessionId: string;
  cwd: string;
  sessionDir: string;
  dbPath?: string;
}

export interface ImportZCodeSessionResult {
  path: string;
  status: "imported" | "already-imported";
}
