import type { SettingsSearchItem } from './search';

export const PANEL_SIDES_SEARCH_ITEMS: readonly SettingsSearchItem[] = [
  {
    id: 'appearance.file-tree-side',
    page: 'general',
    titleKey: 'settings.ling.visual.field.fileTreeSide',
    keywords: ['files', 'tree', 'explorer', 'left', 'right', 'side', 'editor'],
    isAvailable: (ctx) => !ctx.isMobile && !ctx.isVSCode,
  },
  {
    id: 'appearance.panel-rail-position',
    page: 'general',
    titleKey: 'settings.ling.visual.field.panelRailPosition',
    keywords: ['panel', 'panels', 'rail', 'dock', 'bottom', 'right', 'position', 'portrait', 'layout'],
    isAvailable: (ctx) => !ctx.isMobile && !ctx.isVSCode,
  },
  {
    id: 'appearance.sidebar-edge-peek',
    page: 'general',
    titleKey: 'settings.ling.visual.field.sidebarEdgePeek',
    descriptionKey: 'settings.ling.visual.field.sidebarEdgePeekInfo',
    keywords: ['sidebar', 'edge', 'hover', 'peek', 'reveal', 'mouse', 'collapsed'],
    isAvailable: (ctx) => !ctx.isMobile && !ctx.isVSCode,
  },
];
