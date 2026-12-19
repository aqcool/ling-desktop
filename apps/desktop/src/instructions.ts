/** Local user instructions shared with the Agent's global instruction loader. */
import { lstat, mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { withFileLock, writeFileAtomic } from '@deepseek-ai/dsh-atomic-write'
import type { DesktopInstructionsBridge } from '@deepseek-ai/dsh-client-ui-settings-general/types'

// Match the default global chain budget. Existing larger files can still be shortened in the editor.
const maxBytes = 64 * 1024

/**
 * @param home - Resolved Harness home, never a renderer-supplied path.
 * @returns Access to the one local instruction file.
 */
export function desktopInstructions(home: string): DesktopInstructionsBridge {
  const path = join(home, 'AGENTS.md')
  async function read() {
    try {
      const file = await lstat(path)
      // Atomic replacement would silently detach a linked configuration.
      if (!file.isFile() || file.nlink !== 1 || file.size > 1024 * 1024) throw new Error('Unsupported instruction file')
      const content = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await readFile(path))
      return { content, maxBytes }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { content: '', maxBytes }
      throw error
    }
  }
  return {
    read,
    async save(baseline, draft) {
      if (typeof baseline !== 'string' || typeof draft !== 'string' || Buffer.byteLength(draft) > maxBytes) {
        throw new Error('Invalid user instructions')
      }
      await mkdir(home, { recursive: true, mode: 0o700 })
      return withFileLock(path, async () => {
        if ((await read()).content !== baseline) return 'conflict'
        await writeFileAtomic(path, draft, { mode: 0o600 })
        return 'saved'
      })
    },
  }
}
