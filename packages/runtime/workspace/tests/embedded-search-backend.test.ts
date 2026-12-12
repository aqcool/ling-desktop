import { describe, expect, it } from "vitest";
import { resolveDefaultEmbeddedSearchBackend } from "../src/app/embedded-search-backend.js";

describe("resolveDefaultEmbeddedSearchBackend", () => {
  it("uses bundled bfs, ugrep, and ripgrep paths by default", () => {
    expect(
      resolveDefaultEmbeddedSearchBackend({
        env: {
          LING_BFS_BINARY: "/opt/ling/tools/bfs/bfs",
          LING_RG_BINARY: "/opt/ling/tools/ripgrep/rg",
          LING_UGREP_BINARY: "/opt/ling/tools/ugrep/ugrep",
        },
      }),
    ).toEqual({
      kind: "native-binaries",
      findCommand: "/opt/ling/tools/bfs/bfs",
      grepCommand: "/opt/ling/tools/ugrep/ugrep",
      rgCommand: "/opt/ling/tools/ripgrep/rg",
    });
  });

  it("falls back to bfs, ugrep, and rg command names when bundled paths are unavailable", () => {
    expect(resolveDefaultEmbeddedSearchBackend({ env: {} })).toEqual({
      kind: "native-binaries",
      findCommand: "bfs",
      grepCommand: "ugrep",
      rgCommand: "rg",
    });
  });

  it("preserves the explicit internal CLI compatibility override", () => {
    expect(
      resolveDefaultEmbeddedSearchBackend({
        env: { LING_EMBEDDED_SEARCH_COMMAND: "/tmp/ling-test" },
      }),
    ).toEqual({
      kind: "internal-cli",
      command: "/tmp/ling-test",
      args: ["__internal-search"],
    });
  });
});
