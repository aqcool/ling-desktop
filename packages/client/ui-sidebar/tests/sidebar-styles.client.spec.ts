import { expect, it } from 'vitest'
import styles from '../src/client/SidebarRoot.styles.ts'

it('keeps expanded and collapsed navigation spacing independent', () => {
  expect(styles.panelList.split(/\s+/)).toEqual(expect.arrayContaining([
    '[[data-windows-titlebar]_.ling-sidebar-root-collapsed_&]:hidden',
    'gap-0.5',
    'mb-2',
    '[.ling-sidebar-root-collapsed_&]:gap-3',
    '[.ling-sidebar-root-collapsed_&]:mb-3',
  ]))
  expect(styles.newSession.split(/\s+/)).toEqual(expect.arrayContaining([
    'h-8',
    'py-[5px]',
    'justify-start',
    'font-normal',
    '[.ling-sidebar-root-collapsed_:where(:scope,*)_&]:h-9',
  ]))
  expect(styles.brandIdentity.split(/\s+/)).toEqual(expect.arrayContaining(['gap-[5px]', 'h-6']))
  expect(styles.lingMark.split(/\s+/)).toEqual(expect.arrayContaining(['w-6', 'h-6']))
})

it('owns the scrolling gaps and reports scroll state without a visible expanded scrollbar', () => {
  expect(styles.scrollArea.split(/\s+/)).toEqual(expect.arrayContaining([
    '[grid-template-columns:4px_minmax(0,1fr)_calc(var(--dsh-sidebar-inline-padding)_-_2px)]',
    '[grid-template-rows:8px_max-content_2px_max-content]',
    'overflow-y-auto',
    '[.ling-sidebar-root-root:not(.ling-sidebar-root-collapsed)_&]:[container-type:scroll-state]',
    '[.ling-sidebar-root-root:not(.ling-sidebar-root-collapsed)_&]:[scrollbar-width:none]',
  ]))
  expect(styles.scrollRegion.split(/\s+/)).toEqual(expect.arrayContaining(['flex-1', 'min-h-0']))
  expect(styles.scrollFade.split(/\s+/)).toEqual(expect.arrayContaining(['h-6', 'pointer-events-none']))
})

it('retains the desktop control sizes and reduced motion overrides', () => {
  expect(styles.topStrip.split(/\s+/)).toEqual(expect.arrayContaining(['h-13']))
  expect(styles.logoRow.split(/\s+/)).toEqual(expect.arrayContaining(['h-15']))
  expect(styles.root.split(/\s+/)).toEqual(expect.arrayContaining([
    'motion-reduce:data-[sidebar-animating]:transition-none',
    'motion-reduce:data-[sidebar-animating]:animate-none',
  ]))
})

it('pins rail badges and yields trailing space to focused actions', () => {
  expect(styles.panelTrailing.split(/\s+/)).toEqual(expect.arrayContaining([
    'ml-auto',
    '[.ling-sidebar-root-collapsed_&]:absolute',
    '[.ling-sidebar-root-collapsed_&]:right-[5px]',
    '[.ling-sidebar-root-collapsed_&]:top-[5px]',
    '[@media(hover:hover)]:[.ling-sidebar-root-panel-entry-wide_&]:justify-end',
    '[@media(hover:hover)]:[.ling-sidebar-root-panel-entry-wide_&]:min-w-[31px]',
    '[@media(hover:hover)]:[.ling-sidebar-root-panel-entry:has(.ling-sidebar-root-panel-unpin):hover_&]:opacity-0',
    '[@media(hover:hover)]:[.ling-sidebar-root-panel-entry:has(.ling-sidebar-root-panel-unpin):has(:focus-visible)_&]:opacity-0',
  ]))
  expect(styles.panelUnpin.split(/\s+/)).toEqual(expect.arrayContaining([
    '[@media(hover:hover)]:opacity-0',
    '[@media(hover:hover)]:[.ling-sidebar-root-panel-entry:hover_&]:opacity-100',
    '[@media(hover:hover)]:[.ling-sidebar-root-panel-entry:has(:focus-visible)_&]:opacity-100',
  ]))
  expect(styles.panelRow.split(/\s+/)).toEqual(expect.arrayContaining([
    '[.ling-sidebar-root-panel-entry-wide_&]:pr-9.5',
    '[@media(hover:hover)]:[.ling-sidebar-root-panel-entry-wide_&]:pr-[7px]',
  ]))
})
