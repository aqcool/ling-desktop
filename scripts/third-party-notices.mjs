import { collectWorkspaceMaterials } from "./third-party-npm.mjs";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

const repositoryRoot = resolve(import.meta.dirname, "..");
const noticesFileName = "THIRD-PARTY-NOTICES.md";
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");

export { collectWorkspaceMaterials };

export async function stageThirdPartyNotices(directory, root = repositoryRoot) {
  const { notices } = await collectWorkspaceMaterials(root);
  await mkdir(directory, { recursive: true });
  await writeFile(resolve(directory, noticesFileName), notices);
}

export async function readNodeNotices(version, root = repositoryRoot) {
  const bytes = await readFile(resolve(root, `scripts/license-texts/node-${version}.txt`));
  return {
    bytes,
    source: {
      version,
      source: `https://raw.githubusercontent.com/nodejs/node/v${version}/LICENSE`,
      sha256: hash(bytes),
    },
  };
}

export async function stageElectronNotices(extractedRoot, resources, version) {
  const directory = resolve(resources, "licenses/electron");
  const records = [];
  for (const name of ["LICENSE", "LICENSES.chromium.html"]) {
    let bytes;
    try {
      bytes = await readFile(resolve(extractedRoot, name));
    } catch (error) {
      if (name !== "LICENSE" || error.code !== "ENOENT") throw error;
      bytes = await readFile(resolve(extractedRoot, "LICENSE.electron.txt"));
    }
    await mkdir(directory, { recursive: true });
    await writeFile(resolve(directory, name), bytes);
    records.push({ file: name, sha256: hash(bytes) });
  }
  // 修复：取实际目标平台的解包材料，避免交叉编译误用宿主 Electron 的许可证集合。
  await writeFile(
    resolve(directory, "SOURCES.json"),
    `${JSON.stringify({ version, origin: "electron-builder target distribution", records }, null, 2)}\n`,
  );
}

export async function readNativeSearchNotices(root = repositoryRoot) {
  const directory = resolve(root, "packages/runtime/dependencies/native-search");
  const [sources, bytes] = await Promise.all([
    readFile(resolve(directory, "SOURCES.json"), "utf8"),
    readFile(resolve(directory, "THIRD-PARTY-NOTICES.txt")),
  ]);
  return { inventory: JSON.parse(sources), bytes };
}

export async function stageNativeSearchNotices(
  plan,
  root = repositoryRoot,
  { builtFromSource = false, origin } = {},
) {
  // 内网镜像与仓库归档是同一 SHA-256 的输入字节，来源标签由调用方如实记录；默认仍为仓库归档。
  const binaryOrigin = origin ?? (builtFromSource ? "source-build" : "repository-archive");
  const { inventory, bytes } = await readNativeSearchNotices(root);
  for (const artifact of plan.artifacts) {
    const directory = dirname(artifact.binaryPath);
    // 缓存命中也重写通知，避免旧二进制缓存继续缺失版权材料。
    await writeFile(resolve(directory, "THIRD-PARTY-NOTICES.txt"), bytes);
    await writeFile(
      resolve(directory, "SOURCES.json"),
      JSON.stringify(
        {
          ...inventory,
          archiveChecksumScope:
            "The archives list records repository binary inputs. Repackaged outputs containing these notices have different archive checksums; the binary below identifies this distribution.",
          binary: {
            toolId: artifact.toolId,
            version: artifact.version,
            sha256: hash(await readFile(artifact.binaryPath)),
            origin: binaryOrigin,
            ...(!builtFromSource ? { sourceArchiveSha256: artifact.archiveSha256 } : {}),
          },
        },
        null,
        2,
      ) + "\n",
    );
  }
}
