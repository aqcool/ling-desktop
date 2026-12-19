// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { DESKTOP_IPC } from '../src/ipc.ts'
import { markDocumentPlatform, syncWindowFullscreen } from '../src/preload-platform.ts'

const on = vi.hoisted(() => vi.fn())
vi.mock('electron', () => ({ ipcRenderer: { on } }))

afterEach(() => {
  delete document.documentElement.dataset.fullscreen
  delete document.documentElement.dataset.platform
  delete document.documentElement.dataset.windowCorners
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  on.mockClear()
})

it.each([
  ['darwin', '15.7', 'small'],
  ['darwin', '', 'small'],
  ['darwin', '26.0', 'large'],
  ['win32', '10.0.19045', 'square'],
  ['win32', '10.0.22000', 'small'],
  ['win32', '', 'small'],
  ['linux', '6.1', undefined],
] as const)('marks the native corner size on %s %s', (platform, version, expected) => {
  vi.stubGlobal('process', { ...process, platform, getSystemVersion: () => version })
  markDocumentPlatform()
  expect(document.documentElement.dataset.platform).toBe(platform)
  expect(document.documentElement.dataset.windowCorners).toBe(expected)
})

it.each(['darwin', 'win32', 'linux'] as const)('mirrors the sent fullscreen state onto html[data-fullscreen] on %s', (platform) => {
  vi.spyOn(process, 'platform', 'get').mockReturnValue(platform)
  syncWindowFullscreen()
  expect(on).toHaveBeenCalledExactlyOnceWith(DESKTOP_IPC.windowFullscreen, expect.any(Function))
  const handler = on.mock.calls[0]?.[1] as (event: unknown, fullscreen: boolean) => void
  handler({}, true)
  expect(document.documentElement.dataset.fullscreen).toBe('true')
  handler({}, false)
  expect(document.documentElement.dataset.fullscreen).toBeUndefined()
  // A repeated windowed report stays a no-op rather than toggling the flag.
  handler({}, false)
  expect(document.documentElement.dataset.fullscreen).toBeUndefined()
})
