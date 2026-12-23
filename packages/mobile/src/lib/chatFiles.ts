import { getDocumentAsync } from 'expo-document-picker';
import { launchImageLibraryAsync } from 'expo-image-picker';
import * as Clipboard from 'expo-clipboard';
import { File } from 'expo-file-system';
import { textUploadUri } from '../../../ui/src/lib/opencode/native-host';
import type { ChatLine, HostFile, PromptAttachment } from '../../../ui/src/lib/opencode/native-host';

export const uploadLimit = 20 * 1024 * 1024;
export async function pickFiles(images: boolean) {
  const picked = images
    ? await launchImageLibraryAsync({ allowsMultipleSelection: true, mediaTypes: ['images'] })
    : await getDocumentAsync({ multiple: true, copyToCacheDirectory: true });
  if (picked.canceled) return [];
  const attachments: PromptAttachment[] = [];
  let size = 0;
  for (const asset of picked.assets) {
    const file = new File(asset.uri);
    size += file.size;
    if (size > uploadLimit) throw new Error('Attachment size exceeded');
    const name = ('name' in asset ? asset.name : asset.fileName) || file.name;
    const mime = asset.mimeType || file.type || 'application/octet-stream';
    attachments.push({ type: 'upload', name, uri: 'data:' + mime + ';base64,' + (await file.base64()) });
  }
  return attachments;
}

export async function readPaste() {
  const [plain, html] = await Promise.all([
    Clipboard.getStringAsync(),
    Clipboard.getStringAsync({ preferredFormat: Clipboard.StringFormat.HTML }).catch(() => ''),
  ]);
  const image = (await Clipboard.hasImageAsync()) ? await Clipboard.getImageAsync({ format: 'png' }) : null;
  const parts: PromptAttachment[] = [];
  if (image) {
    if (image.data.length > (uploadLimit * 4) / 3 + 32) throw new Error('Attachment size exceeded');
    parts.push({ type: 'upload', uri: image.data, name: 'clipboard.png' });
  }
  if (!plain && !html && !image) throw new Error('Empty clipboard');
  return { plain, html, parts };
}

export function textFile(text: string): PromptAttachment {
  const bytes = new TextEncoder().encode(text);
  if (bytes.length > uploadLimit) throw new Error('Attachment size exceeded');
  return { type: 'upload', name: 'message.txt', uri: textUploadUri(text) };
}

export function fileUri(file: HostFile) {
  if (file.data) return 'data:' + file.mime + ';base64,' + file.data;
  if (file.uri?.startsWith('data:')) return file.uri;
}

export function restoreParts(line: ChatLine, directory: string) {
  const result: PromptAttachment[] = [];
  for (const file of line.attachments ?? []) {
    const uri = fileUri(file);
    if (uri) result.push({ type: 'upload', name: file.name || file.mime, uri });
    else {
      if (!file.source?.uri?.startsWith('file:///')) return;
      const target = new URL(file.source.uri);
      const path = decodeURIComponent(target.pathname);
      const folder = directory.replaceAll('\\', '/').replace(/\/$/, '') + '/';
      const base = folder.startsWith('/') ? folder : '/' + folder;
      if (target.host || !path.startsWith(base) || path.split('/').includes('..')) return;
      result.push({ type: 'file', path: path.slice(base.length) });
    }
  }
  for (const agent of line.agents ?? []) result.push({ type: 'agent', name: agent.name });
  for (const skill of line.skills ?? []) result.push({ type: 'skill', id: skill.id, name: skill.name });
  return result;
}
