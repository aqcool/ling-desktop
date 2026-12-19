/**
 * WorkspaceBrowser Tailwind utility spacing contract:
 * row fills share the shell's trailing inset, the stable scrollbar counts
 * inside it, and flat, grouped, and search views keep their intended rhythm.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const browserSource = readFileSync(fileURLToPath(new URL('../src/client/rows/WorkspaceBrowser.tsx', import.meta.url)), 'utf8')
const rowsSource = readFileSync(fileURLToPath(new URL('../src/client/rows/Rows.tsx', import.meta.url)), 'utf8')

describe('WorkspaceBrowser Tailwind styling contract', () => {
  it('hides touch timestamps without hiding pending-interaction labels', () => {
    expect(rowsSource).toContain("primaryStatus.trailingLabel === undefined && '[@media(hover:none)]:hidden'")
    expect(rowsSource).toContain('[@media(hover:none)]:order-[-1]')
  })

  it('scrolls the expanded list area as the section\'s own scroller while rows keep natural height', () => {
    expect(browserSource).toContain('overflow-visible pb-4')
    expect(browserSource).toContain('overflow-x-hidden overflow-y-auto [scrollbar-gutter:stable]')
    expect(browserSource).toContain('mr-[calc(2px-var(--dsh-sidebar-inline-padding))]')
    expect(browserSource).toContain('pr-[calc(var(--dsh-sidebar-inline-padding)-var(--dsh-scrollbar-width)-2px)]')
    expect(browserSource).toContain('[@container_scroll-state(scrollable:bottom)]:overflow-y-hidden')
  })

  it('keeps the expanded section at most one viewport tall, and exactly that tall while searching', () => {
    expect(browserSource).toContain('max-h-[100cqh]')
    expect(browserSource).toContain("wide && searchExpanded && 'h-[100cqh]'")
    expect(browserSource).toContain('[--workspace-toolbar-height:36px]')
    expect(browserSource).toContain('[--workspace-toolbar-gap:0px]')
  })

  it('keeps 2px between rows and 4px between workspace groups', () => {
    expect(browserSource).toContain('[&>*+*]:mt-0.5')
    expect(browserSource).toContain("[&>[role='treeitem']+[role='treeitem']]:mt-0.5")
    expect(browserSource).toContain('[&+*]:mt-1 [&>*+*]:mt-0.5')
  })

  it('draws drag targets as a leading chevron joined to the insertion line', () => {
    expect(browserSource).toContain('55deg')
    expect(browserSource).toContain('125deg')
    expect(rowsSource).toContain('55deg')
    expect(rowsSource).toContain('125deg')
  })

  it('shares action spacing, inset backgrounds, and icon button sizing', () => {
    expect(rowsSource).toContain('bg-clip-padding')
    expect(rowsSource).toContain('border-x-[length:var(--dsh-sidebar-paint-inset)]')
    expect(rowsSource).toContain('size-6 flex-none -m-1')
    expect(rowsSource).toContain('focus-visible:outline-offset-[-2px]')
    expect(rowsSource).toContain('[@media(hover:hover)]:group-hover:text-clip')
  })

  it('enables header spacing transitions only for search gestures in wide layout', () => {
    expect(browserSource).toContain('wide && searchSpacingMotionEnabled && SECTION_HEADER_MOTION_CLASS')
    expect(browserSource).toContain('motion-reduce:transition-none')
  })

  it('sizes the registered header actions and rail controls', () => {
    expect(browserSource).toContain('max-w-[calc(var(--workspace-header-action-count)*32px-4px)]')
    expect(browserSource).toContain('has-[[data-slot-item]:not(:empty)]:flex')
    expect(browserSource).toContain('size-9')
  })
})
