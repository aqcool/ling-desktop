/**
 * The docked split tree: nested flex runs sized by each split's fractions, with a
 * draggable divider between neighbours. A live divider drag renders from the
 * preview fractions instead of the recorded ones — the gesture only settles one
 * intent when it ends.
 */
import type { ReactNode } from 'react'
import clsx from 'clsx'
import type { LayoutState, NodeId, SplitId } from '../contract/types.ts'
import { getNode } from '../engine/tree.ts'
import type { PaneCallbacks } from './render.ts'
import { TabPanel } from './TabPanel.tsx'
import css from './dockkit.styles.ts'

/** Fractions a live divider drag is previewing for one split. */
export interface SizePreview {
  readonly splitId: SplitId
  readonly sizes: readonly number[]
}

/** One subtree of the docked layout. */
export interface PaneTreeProps {
  readonly state: LayoutState
  readonly nodeId: NodeId
  readonly callbacks: PaneCallbacks
  readonly preview: SizePreview | undefined
}

/** Render a split or pane node and everything under it. */
export function PaneTree({ state, nodeId, callbacks, preview }: PaneTreeProps): ReactNode {
  const node = getNode(state, nodeId)
  if (node.kind === 'pane') return <TabPanel state={state} pane={node} callbacks={callbacks} />
  const sizes = preview !== undefined && preview.splitId === node.id ? preview.sizes : node.sizes
  return (
    <div
      className={clsx(css.split, node.axis === 'row' ? css.splitRow : css.splitColumn)}
      data-dockkit-split={node.id}
    >
      {node.children.map((childId, index) => (
        <div
          key={childId}
          className={css.splitCell}
          data-dockkit-cell={`${node.id}:${index}`}
          style={{ flexGrow: sizes[index], order: index * 2 }}
        >
          <PaneTree state={state} nodeId={childId} callbacks={callbacks} preview={preview} />
        </div>
      ))}
      {/* Native no-drag boxes must follow both neighbouring panes in DOM order. */}
      {node.children.slice(1).map((childId, index) => (
        <div
          key={childId}
          className={css.divider}
          data-dockkit-divider={`${node.id}:${index}`}
          data-window-drag-exclude
          style={{ order: index * 2 + 1 }}
          onPointerDown={(event) => { callbacks.onDividerPressed(node.id, index, event) }}
        />
      ))}
    </div>
  )
}
