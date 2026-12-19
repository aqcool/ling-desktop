/** Placement shared by compact cards and full-width previews. */
export function hoverPlacement(compact: boolean, side: 'start' | 'end', gap = 8) {
  const direction = side === 'start' ? 'left' : 'right'
  return { side: compact ? direction : 'bottom', sideOffset: gap, align: 'start' } as const
}
