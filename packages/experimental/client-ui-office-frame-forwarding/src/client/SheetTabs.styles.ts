/** Tailwind utilities for SheetTabs. */
const styles = {
  navigation: `flex items-center [flex:0_0_40px] min-w-0 px-2 py-0 [border-top:1px_solid_var(--input)]
    [background:var(--background)]`,
  scroller: 'flex-1 min-w-0 h-10 overflow-x-auto overflow-y-hidden',
  tabAnchor: 'inline-flex flex-none',
  name: 'min-w-0 overflow-hidden text-ellipsis whitespace-nowrap',
  menu: 'inline-flex flex-none ml-1',
  listButton: '[button&]:w-7.5 [button&]:h-7.5 [button&]:p-0',
}

export default styles
