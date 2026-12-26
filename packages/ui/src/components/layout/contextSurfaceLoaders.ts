export const loadGitView = () => import('@/components/views/GitView').then((m) => ({ default: m.GitView }));
export const loadWalkthroughView = () => import('@/components/views/walkthrough/WalkthroughView').then((m) => ({ default: m.WalkthroughView }));
export const loadDiffView = () => import('@/components/views/DiffView').then((m) => ({ default: m.DiffView }));
export const loadFilesView = () => import('@/components/views/FilesView').then((m) => ({ default: m.FilesView }));
export const loadGuestPanelContent = () => import('./GuestPanelContent').then((module) => ({ default: module.GuestPanelContent }));
