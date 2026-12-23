import { attachmentBasename, attachmentWireName } from "@/lib/attachmentIdentity"
import { opencodeClient } from "@/lib/opencode/client"
import type { AttachedFile } from "@/stores/types/sessionTypes"
import { useConfigStore } from "@/stores/useConfigStore"
import { useUIStore } from "@/stores/useUIStore"
import { savedCopyNoteId } from "./attachment-files"
import { decodeDataUrl, fileUrlPath, noteDataUrl, deliverAttachments, type FilePart } from "./attachment-delivery"
export { AttachmentPathSaveError } from "./attachment-delivery"

const savedPath = async (
  file: FilePart,
  directory: string | null | undefined,
  isCurrentRuntime: () => boolean,
): Promise<string | null> => {
  const onDisk = fileUrlPath(file.url)
  if (onDisk) return onDisk
  const bytes = decodeDataUrl(file.url)
  if (!bytes) return null
  const results = await opencodeClient.writeOpenCodeTempFiles(
    directory,
    [{ filename: attachmentBasename(file.filename), bytes }],
    { isCurrentRuntime },
  ).catch((error: unknown) => {
    if (!isCurrentRuntime()) throw error
    return []
  })
  const [result] = results
  return result && "path" in result ? result.path : null
}

const partsForModel = async <T extends FilePart>(
  model: { providerID: string; modelID: string },
  files: T[],
  directory: string | null | undefined,
  isCurrentRuntime: () => boolean,
) => {
  const input = useConfigStore.getState().getModelMetadata(model.providerID, model.modelID)?.modalities?.input
  const supported = input ? new Set(input.map((modality) => modality.toLowerCase())) : null
  const saveAllAttachmentsAsFiles = useUIStore.getState().attachmentSaveMode === "all"
  return deliverAttachments(files, supported, saveAllAttachmentsAsFiles, file => savedPath(file, directory, isCurrentRuntime))
}

export const filesForModel = async <T extends FilePart>(
  model: { providerID: string; modelID: string },
  files: T[],
  directory: string | null | undefined,
  isCurrentRuntime: () => boolean,
): Promise<T[]> => {
  const converted = await partsForModel(model, files, directory, isCurrentRuntime)
  return converted.flatMap(({ parts }) => parts)
}

export const attachedFilesForModel = async (
  model: { providerID: string; modelID: string },
  files: AttachedFile[],
  directory: string | null | undefined,
  isCurrentRuntime: () => boolean,
): Promise<AttachedFile[]> => {
  const parts = files.map((file) => ({ mime: file.mimeType, url: file.dataUrl, filename: attachmentWireName(file) }))
  const converted = await partsForModel(model, parts, directory, isCurrentRuntime)
  return files.flatMap((file, index): AttachedFile[] => {
    const { parts: [sent], copy } = converted[index]
    if (sent !== parts[index]) {
      return [{ ...file, mimeType: sent.mime, dataUrl: sent.url, original: { mimeType: file.mimeType, dataUrl: file.dataUrl } }]
    }
    if (!copy) return [file]
    const note = new File([copy.text], file.filename, { type: "text/plain" })
    return [file, {
      id: savedCopyNoteId(file.id),
      file: note,
      dataUrl: noteDataUrl(copy.text),
      mimeType: "text/plain",
      filename: file.filename,
      size: note.size,
      source: "local",
      agentPath: copy.path,
      serverPath: copy.path,
    }]
  })
}
