import React from 'react';
import { createPortal } from 'react-dom';
import { useZoneHostsStore } from '../zoneHosts';

import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { ActionToolbar } from '@/components/ui/action-toolbar';
import { Icon } from "@/components/icon/Icon";
import { useUIStore } from '@/stores/useUIStore';
import { useI18n } from '@/lib/i18n';
import { setFilesViewShowGitignored } from '@/lib/filesViewShowGitignored';
import type { FileTreeDialogData, FileTreeDialogType } from './useFileTreeDialogs';

export const FileTreeToolbar: React.FC<{
  hasOpenFile: boolean;
  root: string;
  currentDirectory: string;
  canCreateFile: boolean;
  canCreateFolder: boolean;
  canUpload: boolean;
  isUploading: boolean;
  showGitignored: boolean;
  onOpenDialog: (type: FileTreeDialogType, data: FileTreeDialogData) => void;
  onPickFiles: (directory: string) => void;
  onRefresh: () => void;
  onCollapseAll: () => void;
}> = ({
  hasOpenFile,
  root,
  currentDirectory,
  canCreateFile,
  canCreateFolder,
  canUpload,
  isUploading,
  showGitignored,
  onOpenDialog: handleOpenDialog,
  onPickFiles: pickFiles,
  onRefresh,
  onCollapseAll,
}) => {
  const { t } = useI18n();
  const treeVisible = useUIStore((state) => state.contextEditorTreeVisible);
  const toggleTree = useUIStore((state) => state.toggleContextEditorTree);
  const editorVisible = useUIStore((state) => state.contextEditorVisible) || !treeVisible;
  const toggleEditor = useUIStore((state) => state.toggleContextEditor);
  const treeSide = useUIStore((state) => state.fileTreeSide);
  const host = useZoneHostsStore((state) => state.treeActions);
  const toolbar = (
    <ActionToolbar
      className="shrink-0 gap-0.5"
      groups={[[
        hasOpenFile && {
          id: 'toggle-file-editor',
          label: t(editorVisible ? 'contextTooltips.panel.hideFileEditor' : 'contextTooltips.panel.showFileEditor'),
          icon: treeSide === 'left' ? 'layout-right' : 'layout-left',
          onSelect: toggleEditor,
        },
        (canCreateFile || canCreateFolder || canUpload) && {
          id: 'add',
          label: t('sidebarFilesTree.actions.addMenuTitle'),
          icon: isUploading ? 'loader-4' : 'add',
          iconClassName: isUploading ? 'animate-spin' : undefined,
          menu: (
            <>
              {canCreateFile ? (
                <DropdownMenuItem onClick={() => handleOpenDialog('createFile', { path: currentDirectory, type: 'directory' })}>
                  <Icon name="file-add" className="me-2 h-4 w-4" /> {t('sidebarFilesTree.menu.newFile')}
                </DropdownMenuItem>
              ) : null}
              {canCreateFolder ? (
                <DropdownMenuItem onClick={() => handleOpenDialog('createFolder', { path: currentDirectory, type: 'directory' })}>
                  <Icon name="folder-add" className="me-2 h-4 w-4" /> {t('sidebarFilesTree.menu.newFolder')}
                </DropdownMenuItem>
              ) : null}
              {canUpload ? (
                <DropdownMenuItem disabled={!root || isUploading} onClick={() => pickFiles(root)}>
                  <Icon name="upload-2" className="me-2 h-4 w-4" /> {t('sidebarFilesTree.menu.uploadFiles')}
                </DropdownMenuItem>
              ) : null}
            </>
          ),
        },
        {
          id: 'toggle-file-tree',
          label: t(treeVisible ? 'contextTooltips.panel.hideFileTree' : 'contextTooltips.panel.showFileTree'),
          icon: 'node-tree',
          onSelect: toggleTree,
        },
      ]]}
      menuOnly={[
        {
          id: 'gitignored',
          label: t('filesView.tree.actions.showGitignored'),
          icon: 'file-forbid',
          pressed: showGitignored,
          onSelect: () => setFilesViewShowGitignored(!showGitignored),
        },
        {
          id: 'refresh',
          label: t('sidebarFilesTree.actions.refreshTitle'),
          icon: 'refresh',
          onSelect: onRefresh,
        },
        {
          id: 'collapse-all',
          label: t('sidebarFilesTree.actions.collapseAllTitle'),
          icon: 'collapse-vertical',
          onSelect: onCollapseAll,
        },
      ]}
    />
  );
  return host && !treeVisible ? createPortal(toolbar, host) : toolbar;
};
