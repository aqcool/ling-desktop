import type { SettingsSearchItem } from './search';
import { canCopyImageToClipboard } from '@/components/chat/message/imageExportTarget';

export const CHAT_IMAGE_SEARCH_ITEMS: readonly SettingsSearchItem[] = [
  {
    id: 'chat.image-export',
    page: 'chat',
    titleKey: 'settings.ling.visual.field.imageExportTarget',
    descriptionKey: 'settings.ling.visual.field.imageExportTargetInfo',
    keywords: ['image', 'png', 'save', 'copy', 'clipboard', 'screenshot', 'share'],
    isAvailable: () => canCopyImageToClipboard(),
  },
];
