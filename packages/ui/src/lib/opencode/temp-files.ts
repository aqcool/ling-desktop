export type TempFileSource = { filename: string; bytes: Uint8Array | (() => Promise<Uint8Array>) }

export type TempFileResult = { filename: string; path: string } | { filename: string; error: Error }

export async function writeTempFiles(
  root: string,
  files: readonly TempFileSource[],
  assertCurrent: () => void,
  write: (path: string, payload: Uint8Array) => Promise<string>,
  folderId?: () => string,
): Promise<TempFileResult[]> {
  const folderName = folderId?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => byte.toString(16).padStart(2, "0")).join("")
  if (!/^[a-zA-Z0-9_-]+$/.test(folderName)) throw new Error("Invalid temporary folder")
  const folder = `${root.replace(/[\\/]+$/, "")}/ling/${folderName}`
  const results: TempFileResult[] = []
  for (const { filename, bytes } of files) {
    let payload: Uint8Array
    try {
      payload = bytes instanceof Uint8Array ? bytes : await bytes()
    } catch (error) {
      results.push({ filename, error: error instanceof Error ? error : new Error(String(error)) })
      continue
    }
    assertCurrent()
    const basename = filename.replace(/\\/g, "/").split("/").pop() || "attachment"
    const portable = basename.replace(/[<>:"|?*]/g, "_")
    const safeName = portable === "." || portable === ".." ? "attachment" : portable
    try {
      results.push({ filename, path: await write(`${folder}/${safeName}`, payload) })
    } catch (error) {
      results.push({ filename, error: error instanceof Error ? error : new Error(String(error)) })
    }
  }
  return results
}
