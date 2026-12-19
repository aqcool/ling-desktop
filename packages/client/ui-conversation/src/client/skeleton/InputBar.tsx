/** The default composer body: the 'conversation.composer.bar' slot entry.
 * Machine state arrives through the standard provide channel
 * (useInput + inputActions); the keyboard/DOM command face and stop arrive
 * through this entry's own inject, whose hooks compartment binds
 * useNotices/useLexicon; layout-phase inputs (variant and placeholder) ride
 * the owner props. Session facts
 * (running/removed/promptError) are self-selected via useSession.
 *
 * The text surface is the shell-owned Lexical editor bound here through
 * ComposerContentEditable; chips render as decorator portals, and the
 * keymap registers submit/menu/paste gestures on the editor command layer.
 * The no-session state renders the SAME div inert as the Workspace-picker
 * trigger instead of a parallel tree.
 */

import { TooltipContent, TooltipTrigger, UiTooltip, InputGroupButton, UiInput, Spinner } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, KeyboardEvent, MouseEvent, PointerEvent } from 'react'
import clsx from 'clsx'
import {
  InputGroup, InputGroupAddon, Attachment, AttachmentMedia, AttachmentTitle, AttachmentAction, ArrowUpIcon, SquareIcon, AtSignIcon,
  focusWithoutRing, IconPlusOutlineMedium, IconTriangleRightFillRegular,
  IconWarningOutlineRegular, IconCloseOutlineRegular, ReferenceIconRegular,
  Toast,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
// Type-only: the `useMobile` standard prop merge.
import type {} from '@deepseek-ai/dsh-client-ui-responsive/client'
// Type-only: the `plan` projection key merge (the TodoDock posture — the
// composer reads a host-computed value; the domain owns the key).
import type {} from '@deepseek-ai/dsh-plan-mode/client'
// Type-only: the `goal` projection key merge (hint disambiguation).
import type {} from '@deepseek-ai/dsh-goal/client'
// The `imageLimits` projection key merge (intake pre-check) arrives with the
// wire types: apiproxy's sessions contract declares it, and client-runtime's
// api-remotes import already places it in every client program.
import type { Translate } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ComposerBarProps, inputBarChildren } from '../contract/slots.ts'
import { REMOVE_CHIP_COMMAND } from '../input/editor/chip-node.tsx'
import { $composerLayout } from '../input/editor/projection.ts'
import { DraftEditor } from '../input/editor/DraftEditor.tsx'
import {
  focusDraftEditor, installDraftFilePicker, installDraftKeyboardDismissal, installDraftKeymap, installDraftWheel,
  keepDraftFocus, revealDraftSelection,
} from '../input/editor/view-binding.ts'
import { resolveSubmitMode } from '../input/submission-policy.ts'
import { attachmentErrorText, imageSizeText } from '../image-labels.ts'
import { IMAGE_MEDIA_TYPES, isImageMediaType } from '../service.ts'
import { ContextMeter } from './ContextMeter.tsx'

const ROOT_CLASS = 'flex flex-col items-center px-[var(--dsh-composer-side-clearance)] pt-0 pb-2'
const HERO_ROOT_CLASS = 'flex flex-col items-center px-[var(--dsh-composer-side-clearance)] py-0'
const DOCK_CLASS = 'hidden min-h-5.5 max-w-full items-center justify-center gap-3 pt-1 has-[[data-slot-item]:not(:empty)]:flex'
const NOTICE_CLASS = 'mb-1.5 w-full max-w-[var(--dsh-composer-card-max-width)] rounded-md bg-accent px-2 py-1 text-xs leading-4.5 text-muted-foreground'
const CARD_WORKSPACE_TRIGGER_CLASS = 'cursor-pointer  [&_:disabled]:pointer-events-none after:pointer-events-none after:absolute after:inset-0 after:box-border after:[border-radius:inherit] after:border after:border-dashed after:border-current after:text-border after:transition-colors after:duration-100 after:ease-out after:content-[""] [@media(hover:hover)]:hover:after:text-primary'
const OVERLAY_ANCHOR_CLASS = 'absolute inset-x-0 top-0 h-0'
const ROW_CLASS = '@container flex-wrap justify-end'
const TOOLS_CLASS = 'gap-0.5 mr-auto flex min-w-0 items-center [&[hidden]]:hidden'
const MODES_CLASS = 'gap-0.5 flex min-w-0 items-center'
const TRAILING_CLASS = 'gap-0.5 flex min-w-0 max-w-full flex-none items-center'
const STANDARD_CONTROLS_CLASS = 'gap-0.5 flex min-w-0 items-center [&[hidden]]:hidden'

const EDITOR_SCROLL_CLASS = 'w-full max-h-[var(--dsh-composer-text-max-height)] overflow-y-auto [&::-webkit-scrollbar-track]:mt-2'
const EDITOR_INPUT_BASE_CLASS = 'peer box-border min-h-16 px-3 pt-3 pb-1 text-[length:var(--dsh-content-font-size,15px)] leading-relaxed [@media(pointer:coarse)]:text-base whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-foreground outline-none aria-[haspopup=menu]:cursor-pointer data-[composer-chip-selected]:caret-transparent [&_p]:m-0 [&_p:last-child]:after:text-muted-foreground [&_p:last-child]:after:content-[var(--dsh-composer-hint)] data-[composer-composing]:[&_p:last-child]:after:content-none'
const COMPOSER_EDITOR_CLASSES = {
  scroll: EDITOR_SCROLL_CLASS,
  grow: 'relative grid grid-cols-[minmax(0,1fr)]',
  input: `${EDITOR_INPUT_BASE_CLASS} [grid-area:1/1]`,
  inputDisabled: 'cursor-not-allowed text-muted-foreground',
  placeholder: 'pointer-events-none [grid-area:1/1] self-start px-3 pt-3 pb-1 select-none line-clamp-2 text-muted-foreground peer-data-[composer-composing]:invisible [@media(pointer:coarse)]:text-base',
}

export type InputBarProps = ComposerBarProps<keyof typeof inputBarChildren>

function stopWorkspacePointerDown(event: PointerEvent<HTMLDivElement>): void {
  event.stopPropagation()
}

export const InputBar = memo(function InputBar({
  useSession, useInput, inputActions, keyboard, addFiles, removeAttachment, resolveDraftAttachments,
  retryFileUpload, registerFileIntake,
  toggleCommandMenu, stop, retry, t,
  renderSlot, renderSlotChain, useBusyEnter, useFileUploads, useNotices, useLexicon, useMenuLauncher, useStopShortcut,
  useAccess, useMobile,
  useProjection, sessionId, variant, occurrence, disabled: inert = false, blocked,
  workspacePickerOpen = false, onRequestWorkspace,
  placeholder, accessory, heroPreset,
}: InputBarProps) {
  const input = useInput(s => s)
  const notice = useNotices(s => s)
  const busyEnter = useBusyEnter(s => s)
  const stopKeys = useStopShortcut(keys => keys)
  const mobile = useMobile()
  // A page whose access snapshot excludes prompting, stopping, or uploading to this Session is offered
  // no Send, no Stop, or no file intake rather than a disabled control. `useAccess` is undefined only
  // without a Session, where the bar is an inert placeholder with no keyboard, stop, or file intake.
  const promptDenied = useAccess('session/prompt') === false
  const cancelDenied = useAccess('session/cancel') === false
  const uploadDenied = useAccess('fileUploads/upload') === false
  const stopAction = cancelDenied ? undefined : stop
  void useLexicon // hook seat stays bound by the inject compartment; text-ref decoration rides the shell's editor transforms
  const commandMenuOpen = useMenuLauncher(source => source === 'command')
  const [activity, setActivity] = useState(false)
  useEffect(() => { setActivity(false) }, [sessionId])
  const promptError = useSession(s => s.promptError) ?? null
  const running = useSession(s => s.running) ?? false
  const retryableFailure = useProjection('conversationContinuation') ?? undefined
  const pendingHumanInput = useProjection('inbox', inbox =>
    inbox?.['next-step'].some(message =>
      typeof message === 'object' && message !== null && 'source' in message
      && typeof message.source === 'object' && message.source !== null && 'kind' in message.source
      && message.source.kind === 'user') ?? false)
  const historyOpen = useSession(s => s.openState === 'open') ?? false
  const submissionPending = useSession(s => s.pendingSubmissions.length > 0) ?? false
  const subagent = useSession(s => s.subagent) ?? null
  const removed = useSession(s => s.removed) ?? false
  // Plan mode swaps the composer placeholder (the projection is the folded
  // host value; owner-prop placeholders — hero, session-unavailable — win).
  const planActive = useProjection('plan', plan => plan !== undefined && (plan.pending ? !plan.active : plan.active))
  // Absent (undefined: no frame yet) and cleared (null) both mean no goal.
  const hasGoal = useProjection('goal', goal => goal != null)
  // Session-maybe: the machine faces are absent together while no session is
  // current; the bar renders the same DOM inert instead of a parallel tree.
  const live = input !== undefined && keyboard !== undefined && inputActions !== undefined
  const draft = input?.draft ?? ''
  const editor = keyboard?.editor ?? null
  const attachments = useMemo(
    () => input === undefined || resolveDraftAttachments === undefined ? [] : resolveDraftAttachments(input.attachmentIds),
    [resolveDraftAttachments, input?.attachmentIds],
  )
  const empty = draft.trim() === '' && attachments.length === 0
  const uploads = useFileUploads(snapshot => snapshot)
  // Send waits for every picked file and every uploading image: uploading and
  // failed drafts both hold the gate (a failed upload is retried or removed,
  // never silently dropped). An image draft without an upload sends inline.
  const uploadsPending = attachments.some(attachment => attachment.kind === 'file'
    ? uploads[attachment.id]?.status !== 'ready'
    : uploads[attachment.id] !== undefined && uploads[attachment.id]?.status !== 'ready')
  // Transient error banner (machine notices, image-intake rejections, and
  // prompt failures): the seq keys the Toast so an identical repeated message
  // restarts the hold-then-fade cycle instead of reusing the faded one.
  const [toast, setToast] = useState<{ seq: number; text: string } | null>(null)
  const toastSeq = useRef(0)
  const showToast = useCallback((text: string) => {
    toastSeq.current += 1
    setToast({ seq: toastSeq.current, text })
  }, [])
  const dismissToast = useCallback(() => { setToast(null) }, [])
  // The deployment's image-intake limits (absent while no attachment service
  // is composed — the pre-check below then defers entirely to the host).
  const imageLimits = useProjection('imageLimits')
  // Enter while uploads hold the send explains the first failed draft; a Host refusal names its reason.
  const failedUpload = attachments.map(attachment => uploads[attachment.id]).find(upload => upload?.status === 'error')
  const uploadsHeldText = failedUpload?.status !== 'error'
    ? t('file.stillUploading')
    : failedUpload.reason === undefined ? t('file.uploadFailed') : attachmentErrorText(t, failedUpload.reason, imageLimits)
  // Prompt failures are ordinary failures (no create/attach transaction exists
  // anymore): the toast announces promptError, the draft stays in the machine,
  // and the user resubmits. A remount over a session whose machine still holds
  // an unresolved promptError deliberately re-announces it once — the failure
  // is still pending, and a transient banner is its only surface. Attachment
  // rejections show product copy keyed by the wire reason — whichever domain
  // refused them. Writer contention has localized recovery guidance; other
  // failures retain the diagnostic message and code.
  useEffect(() => {
    if (promptError === null) return
    const { error } = promptError
    if (error.code === 'session/writer-held') {
      showToast(t('error.sessionInUse'))
      return
    }
    showToast(error.code === 'session/attachment-invalid' || error.code === 'subagent/attachment-invalid'
      ? attachmentErrorText(t, error.details.reason, imageLimits)
      : `${error.message} (${error.code})`)
  }, [promptError, showToast, t, imageLimits])
  useEffect(() => {
    if (notice?.level === 'error') showToast(notice.text)
  }, [notice, showToast])
  const cardRef = useRef<HTMLDivElement | null>(null)
  const scrollRef = useRef<HTMLDivElement | null>(null)

  const continuable = subagent?.address.mode === 'continuable'
  const disabled = removed || inert || !live || blocked !== undefined
  const locked = disabled
  // The model seat is the ONE control a block leaves live: every block this
  // contract has is cleared by choosing a model, so locking it too would leave
  // the composer asking for the only thing it prevents. The other reasons to
  // be disabled do lock it — there is no session to choose a model for.
  const modelSeatLocked = removed || inert || !live
  const machineBusy = input?.phase === 'adjudicating' || input?.phase === 'submitting' || input?.phase === 'sending'
  // The message waits for the Host to accept it; Send shows progress instead of the arrow.
  const sending = input?.phase === 'sending'
  // The no-workspace surface remains the resident DOM node but acts as the
  // existing picker trigger. Message controls stay locked until a Session
  // exists; the trigger itself is read-only rather than disabled so pointer
  // and keyboard users can reach the recovery action.
  const workspaceTrigger = inert && !removed && onRequestWorkspace !== undefined
  const editorDisabled = removed || (locked && !workspaceTrigger)
  const editable = live && !locked && !machineBusy
  const steeringAvailable = subagent === null || subagent.address.mode === 'continuable'
  const canSteerQueue = !locked && !machineBusy && !commandMenuOpen && empty && running && steeringAvailable
    && input.queue.length > 0

  useEffect(() => {
    if (input === undefined || inputActions === undefined) return
    if (attachments.length !== input.attachmentIds.length) {
      inputActions.pruneAttachments(attachments.map(attachment => attachment.id))
    }
  }, [attachments, input?.attachmentIds, inputActions])

  // Scroll the draft scrollport the minimum that brings the selection focus
  // into view — the browser's own behavior for typing, performed for the
  // paths where it does not act (programmatic focus with preventScroll, and
  // session switches that land the caret off screen). The live DOM selection
  // is the ruler; no mirror layer exists to consult.
  const revealSelection = useCallback((): void => {
    revealDraftSelection(scrollRef)
  }, [])

  // Automatic desktop focus restores and reveals the draft selection without
  // scrolling the conversation.
  useEffect(() => {
    if (locked || editor === null) return
    if (mobile) return
    focusDraftEditor(editor, revealSelection)
  }, [locked, sessionId, editor, mobile])

  // A read-only phase can move focus to the body. Restore the composer's
  // keyboard position without reopening the mobile keyboard or taking focus
  // from a control the user selected meanwhile.
  const busyPhaseSeen = useRef(false)
  useEffect(() => {
    if (machineBusy) {
      busyPhaseSeen.current = true
      return
    }
    if (!busyPhaseSeen.current) return
    busyPhaseSeen.current = false
    if (locked || editor === null) return
    if (document.activeElement !== null && document.activeElement !== document.body) return
    if (mobile) {
      if (cardRef.current !== null) focusWithoutRing(cardRef.current, { preventScroll: true })
    } else {
      focusDraftEditor(editor, revealSelection)
    }
  }, [machineBusy])

  // A persisted draft arrives AFTER the unlock effect: DefaultConversationViews
  // adopts it in its own mount effect, and a parent's mount effect runs after
  // its children's. Reveal when the draft becomes non-empty so a restored long
  // draft does not stay at its head with the caret at its end. This effect does
  // not focus: send-clear, failed-send restore, and first-character transitions
  // must not steal focus from another control the user moved to.
  useEffect(() => {
    if (locked || draft === '') return
    revealSelection()
  }, [draft !== ''])

  // Wheel chaining on the draft scrollport, one lifetime (it is never
  // unmounted — the inert state renders the same element disabled). While the
  // capped box can still move in this direction, keep the native scroll; only
  // at its own edge forward the delta to the active conversation scrollport, so
  // a short draft never traps the gesture and a long draft stays scrollable.
  // Hero mounts have no host and keep native wheel scrolling.
  useEffect(() => {
    return installDraftWheel(scrollRef)
  }, [])

  // Intake pre-check: an addition that would break a projected image limit is
  // refused as a whole batch, announced immediately, and never enters the
  // rail. Only the image subset is limit-checked: generic files carry no
  // client-side size or count limit and upload as soon as they are picked.
  // The host enforces the same image limits at submit for callers that bypass
  // this composer.
  const intakeFiles = useCallback((files: readonly File[], directories?: ReadonlySet<File>): void => {
    if (uploadDenied || locked || machineBusy || (subagent !== null && !continuable)
      || addFiles === undefined || files.length === 0) return
    const rejected = ((): string | null => {
      // Child prompts support images, but not generic file receipts or the
      // Desktop path-reference fallback. Refuse mixed batches before intake.
      if (continuable && files.some(file => directories?.has(file) || !isImageMediaType(file.type))) {
        return t('image.unsupportedType')
      }
      if (imageLimits !== undefined) {
        const mediaTypes = imageLimits.mediaTypes as readonly string[]
        const images = files.filter(file => mediaTypes.includes(file.type))
        const imageAttachments = attachments.filter(attachment => attachment.kind === 'image')
        if (imageAttachments.length + images.length > imageLimits.maxImagesPerMessage) {
          return t('image.tooMany', { count: imageLimits.maxImagesPerMessage })
        }
        if (images.some(file => file.size > imageLimits.maxImageBytes)) {
          return t('image.fileTooLarge', { size: imageSizeText(imageLimits.maxImageBytes) })
        }
        const total = imageAttachments.reduce((sum, attachment) => sum + attachment.file.size, 0)
          + images.reduce((sum, file) => sum + file.size, 0)
        if (total > imageLimits.maxMessageImageBytes) {
          return t('image.totalTooLarge', { size: imageSizeText(imageLimits.maxMessageImageBytes) })
        }
      }
      return addFiles(files, directories)
    })()
    if (rejected !== null) showToast(rejected)
  }, [uploadDenied, locked, machineBusy, subagent, continuable, addFiles, attachments, imageLimits, showToast, t])

  const canAcceptDrop = !uploadDenied && (subagent === null || continuable) && !locked && !machineBusy && addFiles !== undefined

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const onPickFiles = (e: ChangeEvent<HTMLInputElement>): void => {
    const picked = e.target.files === null ? [] : [...e.target.files]
    // Reset so picking the same file again re-fires the change event.
    e.target.value = ''
    if (picked.length > 0) intakeFiles(picked)
  }

  // The keymap handlers read live bar state through this ref so the editor
  // registration survives re-renders without re-arming per keystroke.
  const gate = useRef({
    locked, machineBusy, canSteerQueue, running, steeringAvailable, busyEnter,
    intakeFiles, uploadsPending, uploadsHeldText, showToast, canAcceptDrop,
  })
  gate.current = {
    locked, machineBusy, canSteerQueue, running, steeringAvailable, busyEnter,
    intakeFiles, uploadsPending, uploadsHeldText, showToast, canAcceptDrop,
  }

  useEffect(() => {
    if (keyboard === undefined) return
    return installDraftFilePicker(keyboard, gate, fileInputRef)
  }, [keyboard])

  useEffect(() => {
    if (editor === null || keyboard === undefined) return
    return installDraftKeymap(editor, keyboard, gate)
  }, [editor, keyboard])

  useEffect(() => {
    if (editor === null) return
    return installDraftKeyboardDismissal(editor, cardRef)
  }, [editor])

  // A document paste outside an editable control addresses at most one
  // mounted composer; the shared route elects it from focus and the main
  // occurrence.
  useEffect(() => registerFileIntake({
    // The card is an unconditional descendant attached before this effect.
    card: cardRef.current as HTMLDivElement,
    occurrence,
    accepts: () => gate.current.canAcceptDrop,
    add: (files, directories) => { gate.current.intakeFiles(files, directories) },
  }), [registerFileIntake, occurrence])

  // Button presses steal focus from the editor; suppress at mousedown so
  // typing continues seamlessly. Lexical's focus() carries preventScroll and
  // restores the previous selection, so no reveal is needed: the caret has
  // not moved, and the next keystroke gets the browser's native one.
  const keepFocus = (e: MouseEvent<HTMLButtonElement>): void => {
    keepDraftFocus(e, editor)
  }

  const onCardMouseDown = useCallback((e: MouseEvent<HTMLDivElement>): void => {
    if (!editable || editor === null || e.button !== 0 || e.defaultPrevented) return
    const target = e.target as Element
    if (!e.currentTarget.contains(target)) return
    // Only an element outside the composer overlays moves the caret; a text target has no `closest` and keeps the browser default.
    if ((target as Partial<Element>).closest?.('[data-composer-overlay]') !== null) return
    if (scrollRef.current?.contains(target)) return
    const control = target.closest('button, a, input, select, textarea, [role="button"], [contenteditable], [tabindex]')
    if (control !== null && control !== e.currentTarget && e.currentTarget.contains(control)) return
    e.preventDefault()
    // Lexical's stored selection can lag behind native caret moves, so calling
    // editor.focus() on a focused editor can restore an older caret.
    if (document.activeElement !== editor.getRootElement()) focusDraftEditor(editor, revealSelection)
  }, [editable, editor, revealSelection])

  const onToggleCommandMenu = (): void => {
    if (keyboard === undefined) return
    // The menu is a combobox over the editor, so the keyboard has to be there
    // before the launcher opens it: activating the button from the keyboard
    // leaves focus on the button, and restoring it afterwards would re-track an
    // empty draft and close the menu again.
    if (editor !== null) focusDraftEditor(editor, revealSelection)
    toggleCommandMenu?.(keyboard.caretSpan())
  }

  // The no-session Workspace trigger: the resident editable div acts as the
  // picker trigger for keyboard users (no editor is bound in this state).
  const onWorkspaceKeyDown = useCallback((e: KeyboardEvent<HTMLDivElement>): void => {
    if (!workspaceTrigger) return
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onRequestWorkspace()
    }
  }, [onRequestWorkspace, workspaceTrigger])

  // A running composer keeps Stop while its draft is empty or the owner blocks
  // input; an actionable draft gets the busy Send action, delivered through
  // the same mode plain Enter resolves to. Continuable children use the same
  // seat as ordinary Sessions. The label names the delivery mode only when the
  // click would deliver a plain message right now — an enabled button (no
  // pending upload) over a non-empty draft that is neither a claimed command
  // nor a `/` line headed for adjudication — so it never describes a delivery
  // the click cannot or does not perform; every other state keeps plain Send.
  const primaryStops = running && steeringAvailable && !sending && (empty || blocked !== undefined)
  const primaryRetries = !running && subagent === null && empty && retryableFailure !== undefined
    && !pendingHumanInput && historyOpen && !submissionPending && !disabled && input.queue.length === 0
    && input.phase === 'plain' && retry !== undefined
  // Disabled native buttons may omit mouseleave; their tooltip must close from state.
  const primaryDisabled = primaryStops ? stopAction === undefined
    : (!primaryRetries && empty) || disabled || machineBusy || uploadsPending
  const interruptible = running && steeringAvailable && sending
  const primarySubmitMode = resolveSubmitMode(busyEnter, running, 'enter', steeringAvailable)
  const plainMessageDraft = !empty && input?.phase === 'plain' && !draft.trimStart().startsWith('/')
  const primaryLabel = primaryStops
    ? t('input.stop')
    : sending
      ? t('input.sending')
      : primaryRetries
        ? t('input.continue')
        : running && steeringAvailable && !disabled && !uploadsPending && plainMessageDraft
          ? t(primarySubmitMode === 'steer' ? 'input.send.steer' : 'input.send.queue')
          : t('input.send')
  const onPrimary = (): void => {
    if (primaryStops) {
      stopAction?.()
      return
    }
    if (primaryRetries) {
      retry(retryableFailure)
      return
    }
    if (keyboard === undefined) return // absent machine: the button is disabled
    /* v8 ignore next -- defensive: the primary button is disabled for empty, disabled, and pending-upload states. */
    if (!empty && !disabled && !machineBusy && !uploadsPending) keyboard.submit(primarySubmitMode, 'click')
  }

  // Claim ghost hint: rendered by CSS as generated content after the last
  // paragraph while the claim's args are blank (a hint implies a single-line
  // token draft). The translated per-command hint wins over the claim's own.
  const claimActive = (input?.phase === 'claimed' || input?.phase === 'submitting')
    && input.claim !== undefined && draft.startsWith(input.claim.token)
  const rawHint = claimActive && input.claim.hint !== undefined
    && draft.slice(input.claim.token.length).trim() === ''
    ? input.claim.hint
    : null
  const hint = ((): string | null => {
    if (rawHint === null) return null
    const commandName = input?.claim?.name ?? ''
    const hintKey = `hint.${commandName === 'goal' && hasGoal ? 'goal.active' : commandName}`
    // Dynamic lookup by claimed command name: unknown commands miss the
    // dictionary and keep the machine's own hint, so the call is wide.
    const translated = (t as Translate)(hintKey)
    return translated !== hintKey ? translated : rawHint
  })()

  const placeholderText = placeholder ?? (disabled
    ? t('placeholder.unavailable')
  // The steer hint deliberately outranks the plan placeholder:
  // while it shows, the whole-queue gesture is genuinely available
  // (the gate never consults plan mode), so the actionable hint wins.
    : canSteerQueue
      ? t('placeholder.steerQueue')
      : planActive ? t('placeholder.plan') : t('placeholder.default'))

  const openMentions = (): void => {
    if (!editable || editor === null) return
    if (document.activeElement !== editor.getRootElement()) focusDraftEditor(editor, revealSelection)
    const span = inputActions.captureInsertion()
    // Spans count each chip once, regardless of its clipboard text length.
    const before = editor.getEditorState().read(() => $composerLayout().detectText.charAt(span.start - 1))
    inputActions.insertText(before === '' || /\s$/.test(before) ? '@' : ' @', span)
  }

  const mentionHandlers = { onMouseDown: keepFocus, onClick: openMentions }
  const commandsHandlers = {
    onMouseDown: keepFocus,
    onClick: onToggleCommandMenu,
  } satisfies React.ComponentProps<typeof InputGroupButton>
  const stopHandlers = { onMouseDown: keepFocus }
  const buttonHandlers = {
    onMouseDown: keepFocus,
    onClick: onPrimary,
  } satisfies React.ComponentProps<typeof InputGroupButton>
  const inputHandlers = { onChange: onPickFiles }
  return (
    <div className={variant === 'hero' ? HERO_ROOT_CLASS : ROOT_CLASS}>
      {toast !== null && (
        <Toast
          key={toast.seq}
          text={toast.text}
          icon={<IconWarningOutlineRegular />}
          anchor={cardRef.current}
          onDone={dismissToast}
        />
      )}
      {notice?.level === 'info' && (
        <div className={NOTICE_CLASS} role="status">
          {notice.text}
        </div>
      )}
      {/* Trigger clicks land on the card, not the editor: the toolbar row's
          disabled controls swallow clicks otherwise (the CSS state disarms
          their pointer events), so the WHOLE capsule is the pick target.
          pointerdown stops here so the Menu's outside-close cannot race the
          click's reopen (close-then-open flickers the chip's open echo). */}
      <div data-slot="ai-composer-tray" className="w-full max-w-[var(--dsh-composer-card-max-width)]">
        {accessory !== undefined && (
          <div data-slot="ai-composer-tray-header" className="flex min-w-0 flex-wrap items-center px-1.5 pb-1 text-sm text-muted-foreground">
            {accessory}
          </div>
        )}
        <InputGroup
          ref={cardRef}
          tabIndex={-1}
          className={clsx('bg-background', workspaceTrigger && CARD_WORKSPACE_TRIGGER_CLASS)}
          data-composer-card
          data-ling-composer={running ? '' : undefined}
          onClick={workspaceTrigger ? onRequestWorkspace : undefined}
          onPointerDown={workspaceTrigger ? stopWorkspacePointerDown : undefined}
          onMouseDown={onCardMouseDown}
        >
          {input !== undefined && input.occurrences.length > 0 && (
            <InputGroupAddon align="block-start" className="min-w-0 overflow-x-auto" onClick={undefined}>
              {input.occurrences.map((ref) => {
                const removeHandlers = {
                  onMouseDown: keepFocus,
                  onClick: () => {
                    if (!editable || editor === null || keyboard.snapshot.draftRev !== input.draftRev) return
                    const key = editor.getEditorState().read(() => $composerLayout().segments
                      .find(segment => segment.kind === 'chip' && segment.clipboardStart === ref.offset)?.node?.getKey())
                    if (key !== undefined) editor.dispatchCommand(REMOVE_CHIP_COMMAND, key)
                  },
                }
                return (
                  <Attachment key={ref.occurrenceId} size="xs" className="min-w-0 flex-nowrap">
                    <AttachmentMedia>
                      {ref.appearance ? <ReferenceIconRegular kind={ref.appearance} size={14} /> : '@'}
                    </AttachmentMedia>
                    <AttachmentTitle className="max-w-36" title={ref.label}>{ref.label}</AttachmentTitle>
                    <AttachmentAction type="button" disabled={!editable}
                      aria-label={t('input.reference.remove', { name: ref.label })}
                      {...removeHandlers}>
                      <IconCloseOutlineRegular size={12} />
                    </AttachmentAction>
                  </Attachment>
                )
              })}
            </InputGroupAddon>
          )}
          {renderSlot('conversation.input.attachments', {
            attachments,
            canAcceptDrop,
            onAddFiles: intakeFiles,
            onRemoveAttachment: (id) => { removeAttachment?.(id) },
            uploads,
            onRetryFile: (id) => { retryFileUpload?.(id) },
            uploadFailureText: reason => attachmentErrorText(t, reason, imageLimits),
            dropLimits: imageLimits === undefined ? undefined : {
              count: imageLimits.maxImagesPerMessage,
              size: imageSizeText(imageLimits.maxImageBytes),
            },
          })}
          {sessionId !== undefined && (
            <div className={OVERLAY_ANCHOR_CLASS} data-composer-overlay>{renderSlot('conversation.input.overlay', {})}</div>
          )}
          {/* One scrollport, one text surface: the contenteditable grows with
              its content and .scroll — capped at 14 lines in CSS — is the only
              thing that scrolls. Chips are decorator portals inside the same
              surface, so wrapping, caret geometry, and scrolling are the
              browser's own. */}
          <DraftEditor
            classNames={COMPOSER_EDITOR_CLASSES}
            editor={editor}
            scrollRef={scrollRef}
            editable={editable}
            editorDisabled={editorDisabled}
            phase={input?.phase ?? 'inert'}
            placeholderText={placeholderText}
            placeholderSessionId={editable && !canSteerQueue ? sessionId : undefined}
            renderSlotChain={renderSlotChain}
            ariaLabel={workspaceTrigger ? t('hero.chooseWorkspace') : placeholderText}
            workspaceTrigger={workspaceTrigger}
            workspacePickerOpen={workspacePickerOpen}
            onWorkspaceKeyDown={onWorkspaceKeyDown}
            hint={hint}
            showPlaceholder={draft === '' && attachments.length === 0 && !claimActive}
          />
          <InputGroupAddon align="block-end" className={ROW_CLASS} onClick={undefined}>
            <div className={TOOLS_CLASS} hidden={activity}>
              <UiTooltip delayMs={500}>
                <TooltipTrigger asChild>
                  <InputGroupButton variant="outline" size="icon-sm"
                    type="button"
                    className="rounded-full"
                    aria-label={t('input.commands')}
                    aria-haspopup="listbox"
                    aria-expanded={commandMenuOpen}
                    disabled={locked || toggleCommandMenu === undefined}
                    {...commandsHandlers}
                  >
                    <IconPlusOutlineMedium size={16} />
                  </InputGroupButton>
                </TooltipTrigger>
                <TooltipContent side="top" portal>{t('input.commands')}</TooltipContent>
              </UiTooltip>
              <UiTooltip delayMs={500}>
                <TooltipTrigger asChild>
                  <InputGroupButton variant="ghost" size="icon-sm" type="button"
                    aria-label={t('shortcut.mention')} disabled={!editable} {...mentionHandlers}>
                    <AtSignIcon />
                  </InputGroupButton>
                </TooltipTrigger>
                <TooltipContent side="top" portal>{t('shortcut.mention')}</TooltipContent>
              </UiTooltip>
              <UiInput
                ref={fileInputRef}
                type="file"
                multiple
                accept={continuable ? IMAGE_MEDIA_TYPES.join(',') : undefined}
                disabled={!canAcceptDrop}
                hidden
                {...inputHandlers}
              />
              <div className={clsx(MODES_CLASS, variant === 'hero' && '[&_[data-slot="conversation.input.permission"]_button]:font-normal')}>
                {heroPreset}
                {sessionId === undefined ? null : renderSlot('conversation.input.permission', { locked })}
                {sessionId === undefined ? null : renderSlot('conversation.input.plan', { locked })}
              </div>
              <div className="hidden shrink-0 items-center gap-3 @max-[560px]:gap-2 has-[[data-slot-item]:not(:empty)]:flex has-[[data-composer-stat]]:flex has-[[data-composer-stat]]:gap-1">
                {input === undefined || sessionId === undefined
                  ? null
                  : renderSlot('conversation.input.left', {})}
                {!activity && <ContextMeter useProjection={useProjection} t={t} />}
              </div>
            </div>
            <div className={clsx(TRAILING_CLASS, activity && 'flex-1')}>
              <div className={STANDARD_CONTROLS_CLASS} hidden={activity}>
                {input === undefined || sessionId === undefined
                  ? null
                  : renderSlot('conversation.input.right', {})}
                {sessionId === undefined ? null : renderSlot('conversation.input.model', { locked: modelSeatLocked })}
              </div>
              {input === undefined || sessionId === undefined ? null : <div className={activity ? 'flex min-w-0 flex-1 items-center empty:hidden' : 'flex flex-none items-center empty:hidden'}>
                {renderSlot('conversation.input.activity', { locked, onActiveChange: setActivity })}
              </div>}
              {interruptible && !cancelDenied && (
                <UiTooltip delayMs={500} disabled={stopAction === undefined}>
                  <TooltipTrigger asChild>
                    <InputGroupButton variant="ghost" size="icon-sm"
                      type="button"
                      className="rounded-full"
                      aria-label={t('input.stop')}
                      disabled={stopAction === undefined}
                      {...stopHandlers}
                      onClick={stopAction}
                    >
                      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden>
                        <rect x="3" y="3" width="10" height="10" rx="3" fill="currentColor" />
                      </svg>
                    </InputGroupButton>
                  </TooltipTrigger>
                  <TooltipContent side="top" portal shortcutKeys={stopKeys}>{t('input.stop')}</TooltipContent>
                </UiTooltip>
              )}
              {(primaryStops ? cancelDenied : promptDenied) ? null : (
                <UiTooltip delayMs={500} disabled={primaryDisabled}>
                  <TooltipTrigger asChild>
                    <InputGroupButton variant="default" size="icon-sm"
                      type="button"
                      className="rounded-full"
                      aria-label={primaryLabel}
                      aria-busy={sending}
                      data-sending={sending ? '' : undefined}
                      disabled={primaryDisabled}
                      {...buttonHandlers}
                    >
                      {sending ? <Spinner aria-hidden="true" aria-label={undefined} />
                        : primaryRetries ? <IconTriangleRightFillRegular size={16} />
                          : primaryStops ? <SquareIcon fill="currentColor" /> : <ArrowUpIcon />}
                    </InputGroupButton>
                  </TooltipTrigger>
                  <TooltipContent side="top" portal shortcutKeys={primaryStops ? stopKeys : undefined}>{primaryStops ? t('input.stop') : primaryLabel}</TooltipContent>
                </UiTooltip>
              )}
            </div>
          </InputGroupAddon>
        </InputGroup>
      </div>
      <div className={DOCK_CLASS} data-composer-dock>
        {variant === 'composer' && input !== undefined && sessionId !== undefined
          ? renderSlot('conversation.composer.dock', {})
          : null}
      </div>
    </div>
  )
})
