import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { resolveDiffBase } from "../architecture/git-base.mjs";
import { resolveScope } from "../engineering-tests/scope.mjs";

test("新增发布标签与架构检查均以 origin/master 为基线", async (t) => {
  const cwd = await mkdtemp(join(tmpdir(), "ling-release-base-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const git = async (...args) =>
    (
      await promisify(execFile)(
        "git",
        [
          "-c",
          "user.name=fixture",
          "-c",
          "user.email=test@example.org",
          "-c",
          "commit.gpgsign=false",
          ...args,
        ],
        { cwd },
      )
    ).stdout.trim();
  await git("init", "-b", "master");
  await git("commit", "--allow-empty", "-m", "base");
  const base = await git("rev-parse", "HEAD");
  await git("update-ref", "refs/remotes/origin/master", base);
  await git("commit", "--allow-empty", "-m", "release");
  const head = await git("rev-parse", "HEAD");
  const env = {
    PATH: process.env.PATH,
    LING_PRE_PUSH_STDIN: `refs/tags/v1 ${head} refs/tags/v1 ${"0".repeat(40)}`,
  };
  assert.equal((await resolveDiffBase(cwd, { env })).base, base);
  assert.deepEqual((await resolveScope(cwd, { scope: "push" }, env)).bases, [base]);
});
