import { attachmentBasename } from "../lib/attachmentIdentity"
import { getAttachmentInputModality, isPathNoteDataUrl, PATH_NOTE_MEDIA_TYPE, savedFileNoteText, type AttachmentInputModality } from "./attachment-files"

export type FilePart = { mime: string; url: string; filename: string }

export class AttachmentPathSaveError extends Error {
  readonly filenames: string[]

  readonly toastKey: "chat.chatInput.toast.imageCopySaveFailed" | "chat.chatInput.toast.textModelImageSaveFailed"

  constructor(filenames: string[], saveAll: boolean) {
    super(`Could not save ${filenames.join(", ")} for the agent to open`)
    this.name = "AttachmentPathSaveError"
    this.filenames = filenames
    this.toastKey = saveAll ? "chat.chatInput.toast.imageCopySaveFailed" : "chat.chatInput.toast.textModelImageSaveFailed"
  }
}

const IMAGE_EXTENSION = /\.(png|jpe?g|gif|webp|bmp|avif|heic|heif|tiff?)$/i
const AUDIO_EXTENSION = /\.(aac|flac|m4a|mp3|ogg|opus|wav|wma)$/i
const VIDEO_EXTENSION = /\.(avi|m4v|mkv|mov|mp4|mpeg|mpg|webm)$/i
const BINARY_EXTENSION = /\.(7z|bin|docx?|epub|gz|odp|ods|odt|pptx?|rar|tar|xls[xm]?|zip)$/i

const inputModality = (file: FilePart): AttachmentInputModality | undefined => {
  if (file.url.startsWith("file:")) {
    if (IMAGE_EXTENSION.test(file.filename)) return "image"
    if (/\.pdf$/i.test(file.filename)) return "pdf"
    if (AUDIO_EXTENSION.test(file.filename)) return "audio"
    if (VIDEO_EXTENSION.test(file.filename)) return "video"
    if (BINARY_EXTENSION.test(file.filename)) return undefined
  }
  return getAttachmentInputModality(file.mime)
}

const DELIVERABLE_MEDIA_MIME = new Set(["image/png", "image/jpeg", "image/gif", "image/webp", "application/pdf"])
const DELIVERABLE_MEDIA_EXTENSION = /\.(png|jpe?g|gif|webp|pdf)$/i

const isDeliverableMedia = (file: FilePart): boolean => (
  file.url.startsWith("file:")
    ? DELIVERABLE_MEDIA_EXTENSION.test(file.filename)
    : DELIVERABLE_MEDIA_MIME.has(file.mime.split(";", 1)[0].trim().toLowerCase())
)

const isUnreadableBinary = (file: FilePart): boolean => (
  file.url.startsWith("data:") || (file.url.startsWith("file:") && BINARY_EXTENSION.test(file.filename))
)

type Delivery = "file" | "path" | "file-and-path"

type SavedCopy = { path: string; text: string }

const deliveryOf = (file: FilePart, supported: Set<string> | null, saveAll: boolean): Delivery => {
  if (isPathNoteDataUrl(file.url)) return "file"
  const modality = inputModality(file)
  if (!modality) return isUnreadableBinary(file) ? "path" : "file"
  const listed = supported !== null && supported.has(modality)
  if ((modality === "audio" || modality === "video") && listed) return "file-and-path"
  if (modality !== "text" && !isDeliverableMedia(file)) return "path"
  if (supported !== null && !listed) return "path"
  return saveAll && file.url.startsWith("data:") ? "file-and-path" : "file"
}

export const decodeDataUrl = (url: string): Uint8Array | null => {
  const comma = url.indexOf(",")
  if (!url.startsWith("data:") || comma < 0) return null
  const payload = url.slice(comma + 1)
  try {
    if (!url.slice(0, comma).toLowerCase().endsWith(";base64")) return new TextEncoder().encode(decodeURIComponent(payload))
    return Uint8Array.from(atob(payload), (char) => char.charCodeAt(0))
  } catch {
    return null
  }
}

export const fileUrlPath = (url: string): string | null => {
  if (!url.startsWith("file:")) return null
  try {
    const path = decodeURIComponent(new URL(url).pathname)
    return /^\/[A-Za-z]:\//.test(path) ? path.slice(1) : path
  } catch {
    return null
  }
}

const UNREADABLE_DETAIL = "The model cannot read this attachment directly. Open the file with your tools if you need it."
const SAVED_COPY_DETAIL = "The same file is attached to this message."

export const noteDataUrl = (text: string): string => (
  `data:${PATH_NOTE_MEDIA_TYPE};base64,${btoa(Array.from(new TextEncoder().encode(text), (byte) => String.fromCharCode(byte)).join(""))}`
)

export const deliverAttachments = async <T extends FilePart>(
  files: T[], supported: Set<string> | null, saveAllAttachmentsAsFiles: boolean,
  save: (file:T) => Promise<string | null>,
): Promise<Array<{ parts: T[]; copy?: SavedCopy }>> => {
  const noted = new Set(files.filter((file) => isPathNoteDataUrl(file.url)).map((file) => attachmentBasename(file.filename)))
  const deliveries = files.map((file) => {
    const delivery = deliveryOf(file, supported, saveAllAttachmentsAsFiles)
    return delivery === "file-and-path" && noted.has(attachmentBasename(file.filename)) ? "file" : delivery
  })
  const paths = await Promise.all(files.map((file, index) => (
    deliveries[index] === "file" ? Promise.resolve(undefined) : save(file)
  )))
  const failed = files.flatMap((file, index) => (
    deliveries[index] !== "file" && paths[index] === null ? [attachmentBasename(file.filename)] : []
  ))
  if (failed.length > 0) throw new AttachmentPathSaveError(failed, saveAllAttachmentsAsFiles)
  return files.map((file, index) => {
    const path = paths[index]
    if (!path) return { parts: [file] }
    const name = attachmentBasename(file.filename)
    if (deliveries[index] === "path") {
      return { parts: [{ ...file, mime: "text/plain", url: noteDataUrl(savedFileNoteText(name, path, UNREADABLE_DETAIL)) }] }
    }
    const copy = { path, text: savedFileNoteText(name, path, SAVED_COPY_DETAIL) }
    return { parts: [file, { ...file, mime: "text/plain", url: noteDataUrl(copy.text) }], copy }
  })
}
