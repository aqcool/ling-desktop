#!/usr/bin/env node
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const git = promisify(execFile);
if (!process.argv.includes("--no-fetch")) await git("git", ["fetch", "origin", "--prune"]);

// 单分支仓库只比较 master，领先不等于同步，缺失远端基线也不能跳过。
const { stdout } = await git("git", [
  "rev-list",
  "--left-right",
  "--count",
  "HEAD...origin/master",
]);
const [ahead, behind] = stdout.trim().split(/\s+/).map(Number);
console.log(`[freshness] 相对 origin/master 领先 ${ahead}，落后 ${behind}`);
if (behind > 0) {
  console.error("[freshness] 工作区落后，请先同步 origin/master。");
  process.exitCode = 1;
}
