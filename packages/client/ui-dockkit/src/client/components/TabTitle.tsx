/** Title content shared by strip chips and floating-panel headers. */
import type { ReactNode } from 'react'
import css from './dockkit.styles.ts'

/** The title occupies the space beside the tab controls. */
export function TabTitle({ children }: { readonly children: ReactNode }): ReactNode {
  return <span className={css.tabTitle} data-dockkit-tab-title>{children}</span>
}
