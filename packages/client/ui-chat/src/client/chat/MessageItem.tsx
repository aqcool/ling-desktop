import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { PendingSubmission } from '@deepseek-ai/dsh-api-session-controller/client'
import type { InjectFace, PropsRenderFactories, PropsRenderSlots } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { UserTextFacts } from '@deepseek-ai/dsh-client-ui-conversation/client'
import {
  DisclosureRow, IconBranchOutlineRegular, IconWarningOutlineRegular, IconWifiOffOutlineRegular, IconWifiOutlineRegular,
  InspectButton, JsonBlock, Separator, StateDot,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type {
  ChatNodeOwnerProps, ChatNodeViewProps, ChatViewSlotProps, UserContentAttachment, UserContentData, UserContentInput,
} from '../contract/slots.ts'
import type { ModelRetryNode, TurnErrorNode, UserMessageNode } from '../contract/snapshot.ts'
import { CommandStatusRow } from './CommandStatusRow.tsx'
import { CompactionItem, type CompactionRowInjected } from './CompactionItem.tsx'
import { ContextInjectionRow } from './ContextInjectionRow.tsx'
import { MessageIconActions } from './MessageIconActions.tsx'

const USER_ROW_CLASS = 'flex flex-col items-end gap-1.5'
const RETRY_ROW_CLASS = 'h-auto min-h-6 items-start'
const RETRY_TITLE_CLASS = 'min-w-0 flex-[0_1_auto] whitespace-normal [overflow-wrap:anywhere]'
const RETRY_SEPARATOR_CLASS = 'mx-2 size-0.5 flex-none self-center rounded-xs bg-muted-foreground'
const RETRY_PROGRESS_CLASS = 'min-w-0 [overflow-wrap:anywhere] leading-normal'
const RETRY_DETAILS_CLASS = 'mt-0.5 grid gap-0.5 pl-5.5 text-[length:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))] leading-normal [overflow-wrap:anywhere] text-muted-foreground'
const TURN_ERROR_ROW_CLASS = 'grid grid-cols-[10px_minmax(0,1fr)_auto] items-start gap-2 py-0.5 text-[length:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))] leading-normal'
const INHERITED_HISTORY_ROW_CLASS = 'flex items-center gap-3 pt-0.5 pb-5'
const INHERITED_HISTORY_CAPTION_CLASS = 'flex min-w-0 flex-[0_1_auto] items-center gap-1.5 text-muted-foreground'
const INHERITED_HISTORY_ICON_CLASS = 'size-3.5 flex-none'
const INHERITED_HISTORY_LABEL_CLASS = 'min-w-0 flex-[0_1_auto] truncate text-[length:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))] leading-normal'

const EMPTY_TEXT_FACTS: Readonly<Partial<UserTextFacts>> = {}

type UserImage = Extract<UserMessageNode['content'][number], { type: 'image' }>
type UserFile = Extract<UserMessageNode['content'][number], { type: 'file' }>
function contentParts(content: readonly unknown[]): {
  text: string
  attachments: UserContentAttachment[]
  rest: unknown[]
} {
  const texts: string[] = []
  const attachments: UserContentAttachment[] = []
  const rest: unknown[] = []
  for (const block of content) {
    const b = block as { type?: string; text?: string; attachment?: unknown }
    if (b.type === 'text' && typeof b.text === 'string') texts.push(b.text)
    else if (b.type === 'image' && b.attachment !== undefined) {
      attachments.push({ type: 'image', image: { attachment: (b as UserImage).attachment } })
    }
    else if (b.type === 'file' && b.attachment !== undefined) {
      attachments.push({ type: 'file', file: (b as UserFile).attachment })
    }
    else rest.push(block)
  }
  return { text: texts.join(''), attachments, rest }
}

function retrySeconds(milliseconds: number): number {
  return Math.max(1, Math.ceil(milliseconds / 1_000))
}

interface RetryCountdown {
  deadline: number
  seconds: number
}

function failureMessage(
  message: string,
  code: unknown,
  t: ChatViewSlotProps['t'],
): string {
  if (code === 'ACCOUNT_SIGNED_OUT') return t('message.failure.accountSignedOut')
  if (code === 'INTERRUPTED') return t('message.failure.interrupted')
  if (code === 'ACCOUNT_SIGN_IN_REQUIRED') return t('message.failure.accountSignInRequired')
  if (code === 'QUOTA' || code === 'ACCOUNT_QUOTA') return t('message.failure.quota')
  return code === 'AUTH' ? t('message.failure.auth') : message
}

/** The retry glyph: an empty model answer is a warning; other failures read as connection trouble. */
function retryIcon(node: ModelRetryNode, failed: boolean): ReactNode {
  if (node.failure.code === 'EMPTY_RESPONSE') return <IconWarningOutlineRegular />
  return failed ? <IconWifiOffOutlineRegular /> : <IconWifiOutlineRegular />
}

function ModelRetryItem({ node, active, inFlight, failed, grouped, inspect, t }: {
  node: ModelRetryNode
  /** The retry is waiting out its delay; the countdown runs. */
  active: boolean
  /** The retried request is in flight; the row still reads as retrying, without a countdown. */
  inFlight: boolean
  failed: boolean
  /** Whether the row sits beside step-group headers and uses their type size. */
  grouped: boolean
  inspect: (() => void) | undefined
  t: ChatViewSlotProps['t']
}) {
  const [open, setOpen] = useState(false)
  const toggle = useCallback(() => { setOpen(value => !value) }, [])
  // Anchor the host-scheduled delay to this browser's first render of the
  // retry node. Host event time and Date.now() may belong to different clocks.
  const deadline = useMemo(() => Date.now() + node.delayMs, [node.delayMs, node.seq])
  const scheduledSeconds = retrySeconds(node.delayMs)
  const maximum = node.mode === 'normal' ? node.maxRetries : '∞'
  const [countdown, setCountdown] = useState<RetryCountdown>(() => ({
    deadline,
    seconds: retrySeconds(deadline - Date.now()),
  }))
  const remainingSeconds = countdown.deadline === deadline
    ? countdown.seconds
    : retrySeconds(deadline - Date.now())

  useEffect(() => {
    if (!active) return
    const updateCountdown = (): number => {
      const next = retrySeconds(deadline - Date.now())
      setCountdown(current => (
        current.deadline === deadline && current.seconds === next
          ? current
          : { deadline, seconds: next }
      ))
      return next
    }
    if (updateCountdown() === 1) return
    const timer = window.setInterval(() => {
      if (updateCountdown() === 1) window.clearInterval(timer)
    }, 250)
    return () => { window.clearInterval(timer) }
  }, [active, deadline])

  // The row keeps one retrying state from the delay through the in-flight request, so the label and
  // shimmer do not flip to the settled text for the frames between two attempts.
  const retrying = active || inFlight
  const label = retrying
    ? t('message.retry.active')
    : node.retryState === 'cancelled'
      ? t('message.retry.cancelled')
      : node.retryState === 'started'
        ? t('message.retry.started')
        : t('message.retry.scheduled')
  const seconds = active ? remainingSeconds : scheduledSeconds

  const status = t('message.retry.status', { label, retry: node.retry, maximum, seconds })
  const title = t('message.retry.title', { label, retry: node.retry, maximum })
  const remaining = t('message.retry.countdown', { seconds })
  const retrySize = grouped ? 'text-[length:var(--dsh-content-font-size,var(--text-sm))]' : 'text-[length:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))]'
  return (
    <div data-retry-row data-inspect-scope
      data-active={retrying || undefined} data-failed={failed || undefined}>
      <span className="sr-only" role="status" aria-atomic="true">{status}</span>
      <DisclosureRow icon={retryIcon(node, failed)} title={title}
        rowClassName={RETRY_ROW_CLASS} leadingClassName="mt-1" titleClassName={`${RETRY_TITLE_CLASS} ${retrySize}`}
        running={retrying} open={open} expandable expandOnRowClick keepContentWhenOpen onToggle={toggle}
        collapsedContent={<>
          <span className={RETRY_SEPARATOR_CLASS} data-shimmer-decoration aria-hidden />
          <span className={`${RETRY_PROGRESS_CLASS} ${retrySize}`}>{remaining}</span>
        </>}>
        <div className={RETRY_DETAILS_CLASS}>
          <div>
            <span className="text-muted-foreground">{t('message.retry.delay')}</span>
            {t('duration.milliseconds', { milliseconds: Math.round(node.delayMs) })}
          </div>
          <div>
            <span className="text-muted-foreground">{t('message.retry.failure')}</span>
            {failureMessage(node.failure.message, node.failure.code, t)}
          </div>
        </div>
        {inspect !== undefined && <InspectButton label={t('message.retry.inspect')} onClick={inspect} />}
      </DisclosureRow>
    </div>
  )
}

/** Persistent, turn-positioned feedback for a terminal failure. */
function TurnErrorItem({ node, t }: {
  node: TurnErrorNode
  t: ChatViewSlotProps['t']
}) {
  return (
    <div className={TURN_ERROR_ROW_CLASS} role="status">
      <StateDot state="error" className="mt-[5px]" />
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <span className="mr-1.5 font-semibold text-destructive">{node.code === 'ACCOUNT_SIGNED_OUT' || node.code === 'INTERRUPTED' ? t('message.taskStopped') : t('message.turnError')}</span>
        <span className="text-muted-foreground">{failureMessage(node.message, node.code, t)}</span>
      </div>
      {node.code !== undefined && node.code !== 'INTERRUPTED' && <code className="text-[length:var(--dsh-code-font-size,var(--text-xs))] leading-normal font-mono font-normal text-muted-foreground">{node.code}</code>}
    </div>
  )
}

/** Persistent, turn-positioned notice for a turn ended at the output-token cap. */
function TurnMaxTokensItem({ t }: {
  t: ChatViewSlotProps['t']
}) {
  return (
    <div className={TURN_ERROR_ROW_CLASS} role="status">
      <StateDot state="warning" className="mt-[5px]" />
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <span className="mr-1.5 font-semibold text-amber-500">{t('message.maxTokens')}</span>
        <span className="text-muted-foreground">{t('message.maxTokens.hint')}</span>
      </div>
    </div>
  )
}

/**
 * A row the message-source seat decorates. A durable Chat node satisfies it;
 * pending and local-echo rows pass a source-less stand-in.
 */
interface DecoratedRow {
  readonly kind: 'user' | 'steering'
  readonly data: { readonly source: unknown }
}

/** Pending and local-echo rows carry no durable source for the seat to elect. */
const UNDECORATED_ROW: DecoratedRow = { kind: 'user', data: { source: null } }

/** Occupant used by rows that do not own the message-source seat. */
const NO_MESSAGE_SOURCE: PropsRenderSlots<'conversation.chat.user.before'>['renderSlotChain'] = () => null

/** Right-aligned bubble shared by user and steering rows. */
function UserStyleBubble({
  node, renderSlotChain, content, loadImage, renderFactorySlot, actions,
  pending = false, echo = false, batchStart = false,
  referenceLabels, skillNames, previewAttachments, facts: inputFacts = EMPTY_TEXT_FACTS, interactive = false,
}: {
  content: readonly unknown[]
  renderFactorySlot: PropsRenderFactories['renderFactorySlot']
  /** Optional IconActions (or similar) below the bubble; receives the joined text. */
  actions?: (text: string) => ReactNode
  /** Row whose durable source the message-source seat elects above this bubble. */
  node: DecoratedRow
  /** Seat renderer; rows that do not own the seat pass {@link NO_MESSAGE_SOURCE}. */
  renderSlotChain: PropsRenderSlots<'conversation.chat.user.before'>['renderSlotChain']
  /** Whether this is the Host-authoritative pre-admission steering projection. */
  pending?: boolean
  /** Whether this is a local submission echo (invisible marker; the echo renders exactly like its durable replacement). */
  echo?: boolean
  /** Whether this admitted steering row starts its claim's batch and keeps the Turn tail slot above it. */
  batchStart?: boolean
  /** Exact session mention labels associated by the adjacent recall node. */
  referenceLabels?: readonly string[]
  /** Skill names the step's `skill-invocation` injections loaded for this message. */
  skillNames?: readonly string[]
  /** Local submission-echo attachments replacing the content-derived attachment sequence. */
  previewAttachments?: readonly UserContentAttachment[]
  /** Inputs used by text transforms, separate from row and rendering props. */
  facts?: Readonly<Partial<UserTextFacts>>
} & Pick<ChatNodeOwnerProps, 'loadImage'> & Pick<UserContentInput, 'interactive'>): ReactNode {
  const parts = useMemo(() => contentParts(content), [content])
  const prepared = useMemo<UserContentData>(() => ({
    text: parts.text,
    attachments: previewAttachments ?? parts.attachments,
    extraBlocks: parts.rest,
    ...(referenceLabels === undefined ? {} : { referenceLabels }),
  }), [parts, previewAttachments, referenceLabels])
  const facts = useMemo<Readonly<Partial<UserTextFacts>>>(() => ({
    ...inputFacts,
    ...(referenceLabels === undefined ? {} : { sessionLabels: referenceLabels }),
    ...(skillNames === undefined ? {} : { skillNames }),
  }), [inputFacts, referenceLabels, skillNames])
  return (
    <div
      className={USER_ROW_CLASS}
      data-pending-steering={pending || undefined}
      data-submission-echo={echo || undefined}
      data-chat-steering-batch={batchStart ? 'start' : undefined}
    >
      {renderSlotChain('conversation.chat.user.before', { source: node.data.source, kind: node.kind }, { fallback: null })}
      {renderFactorySlot('conversation.chat.user.content', {
        content: prepared,
        loadImage,
        facts,
        interactive,
      })}
      {actions?.(prepared.text)}
    </div>
  )
}

/**
 * Render one Host-authoritative pending steering item with the same visual
 * language as its eventual durable transcript node.
 * @param props - pending content, authorized image loader, and Factory/locale seats.
 * @returns the pending steering bubble.
 */
export function PendingSteeringBubble({ content, loadImage, renderFactorySlot, t }: {
  content: readonly unknown[]
  renderFactorySlot: PropsRenderFactories['renderFactorySlot']
  t: ChatViewSlotProps['t']
} & Pick<ChatNodeOwnerProps, 'loadImage'>): ReactNode {
  const renderActions = useCallback((text: string) => (
    <MessageIconActions
      text={text}
      clock="start"
      t={t}
    />
  ), [t])
  return (
    <UserStyleBubble
      node={UNDECORATED_ROW}
      renderSlotChain={NO_MESSAGE_SOURCE}
      content={content}
      renderFactorySlot={renderFactorySlot}
      loadImage={loadImage}
      pending
      actions={renderActions}
    />
  )
}

/**
 * Render one local transcript or steering submission echo with the same
 * visual language and surface marker as the Host occurrence that replaces
 * it: draft text plus object-URL previews, visible from the submit click
 * until the durable `user/message` or steering occurrence renders.
 * @param props - the pending submission, authorized image loader, and render seats.
 * @returns the echoed user bubble.
 */
export function PendingSubmissionBubble({ submission, loadImage, renderFactorySlot, t }: {
  submission: PendingSubmission
  renderFactorySlot: PropsRenderFactories['renderFactorySlot']
  t: ChatViewSlotProps['t']
} & Pick<ChatNodeOwnerProps, 'loadImage'>): ReactNode {
  const content = useMemo(
    () => (submission.text === '' ? [] : [{ type: 'text', text: submission.text }]),
    [submission.text],
  )
  const previewAttachments = useMemo<readonly UserContentAttachment[]>(
    () => submission.attachments.map(attachment => attachment.type === 'image'
      ? {
        type: 'image',
        image: {
          preview: {
            url: attachment.value.previewUrl,
            ...(attachment.value.name === undefined ? {} : { name: attachment.value.name }),
            ...(attachment.value.width === undefined ? {} : { width: attachment.value.width }),
            ...(attachment.value.height === undefined ? {} : { height: attachment.value.height }),
          },
        },
      }
      : { type: 'file', file: attachment.value }),
    [submission.attachments],
  )
  const renderActions = useCallback((text: string) => (
    <MessageIconActions
      text={text}
      time={submission.time}
      clock="start"
      t={t}
    />
  ), [submission.time, t])
  return (
    <UserStyleBubble
      node={UNDECORATED_ROW}
      renderSlotChain={NO_MESSAGE_SOURCE}
      content={content}
      previewAttachments={previewAttachments}
      renderFactorySlot={renderFactorySlot}
      loadImage={loadImage}
      pending={submission.placement === 'steering'}
      echo
      actions={renderActions}
    />
  )
}

/**
 * Official user and admitted-steering keyed Chat renderer.
 *
 * Renders the durable-message chain seat directly above the bubble. The seat is
 * declared by the `user` registration alone, so a steering row renders the same
 * bubble without asking for it.
 */
export const UserMessageNodeView = memo(function UserMessageNodeView({
  node, renderFactorySlot, loadImage, renderSlotChain, renderSlot, t,
}: ChatNodeViewProps<'user' | 'steering'> & {
  /** Bound by the `user` keyed registration, the only entry that declares the seat. */
  renderSlotChain: PropsRenderSlots<'conversation.chat.user.before'>['renderSlotChain']
  /** Bound by the `user` keyed registration, the only entry that declares the action list. */
  renderSlot: PropsRenderSlots<'conversation.chat.user-actions'>['renderSlot']
}) {
  const data = node.data
  // A steering row shares the renderer without the action list; a synthetic projection names no durable message.
  const userActions = node.kind === 'user' && data.messageId !== undefined
    ? renderSlot('conversation.chat.user-actions', { messageId: data.messageId })
    : null
  const renderActions = useCallback((text: string) => (
    <MessageIconActions
      text={text}
      time={data.time}
      clock="start"
      extraActions={userActions}
      t={t}
    />
  ), [data.time, t, userActions])
  return (
    <UserStyleBubble
      node={node}
      renderSlotChain={renderSlotChain}
      content={data.content}
      interactive
      renderFactorySlot={renderFactorySlot}
      loadImage={loadImage}
      batchStart={node.kind === 'steering' && node.data.batchStart === true}
      {...data.referenceLabels === undefined ? {} : { referenceLabels: data.referenceLabels }}
      {...data.skillNames === undefined ? {} : { skillNames: data.skillNames }}
      actions={renderActions}
    />
  )
})

/** Injected-context keyed Chat renderer. */
export const ContextMessageNodeView = memo(function ContextMessageNodeView({ node, t }: ChatNodeViewProps<'context'>) {
  const data = node.data
  return (
    <ContextInjectionRow
      content={data.content}
      source={data.source}
      producer={data.producer}
      form={data.form}
      t={t}
    />
  )
})

/** Automatic compaction keyed Chat renderer. */
export const CompactionNodeView = memo(function CompactionNodeView({
  node, openCompaction, useCompactionPreview, t,
}: ChatNodeViewProps<'compaction'> & InjectFace<CompactionRowInjected>) {
  const available = useCompactionPreview(value => value)
  const data = node.data
  if (data.kind === 'compaction-progress') {
    const title = t('message.compaction.commandTitle')
    if (data.status === 'running') return <CommandStatusRow title={title} state="running" summary={t('message.compaction.running')} body={null} t={t} />
    const error = data.status === 'interrupted' ? t('message.taskStopped') : data.error
    return <CommandStatusRow title={title} state={error === undefined ? 'ok' : 'error'} summary={error ?? t('command.done')}
      body={error?.includes('\n') ? error : null} t={t} />
  }
  return <CompactionItem node={data} openCompaction={available ? openCompaction : undefined} t={t} />
})

/**
 * Divider between a forked Session's inherited history and its own messages. A rewind child draws none: it
 * takes its source's place, so the inherited history is this conversation's own.
 */
export const InheritedHistoryNodeView = memo(function InheritedHistoryNodeView({ sessionId, useSessions, t }: ChatNodeViewProps<'inherited-history'>) {
  const origin = useSessions(s => s.byId[sessionId]?.origin)
  if (origin === 'rewind') return null
  return (
    <div className={INHERITED_HISTORY_ROW_CLASS} role="separator" aria-label={t('message.inheritedHistory')}>
      <Separator className="min-w-4 flex-1" aria-hidden />
      <span className={INHERITED_HISTORY_CAPTION_CLASS} aria-hidden>
        <IconBranchOutlineRegular className={INHERITED_HISTORY_ICON_CLASS} />
        <span className={INHERITED_HISTORY_LABEL_CLASS}>{t('message.inheritedHistory')}</span>
      </span>
      <Separator className="min-w-4 flex-1" aria-hidden />
    </div>
  )
})

/** Correlated retry-chain keyed Chat renderer. */
export const RetryNodeView = memo(function RetryNodeView({ node, inspectRequest, stepRunsGrouped, t }: ChatNodeViewProps<'model-retry'>) {
  const { current, failed, inFlight } = node.data
  const inspect = useMemo(() => inspectRequest === undefined
    ? undefined
    : () => { inspectRequest(current.turn, current.step) }, [inspectRequest, current.turn, current.step])
  return <ModelRetryItem node={current} active={current.retryState === 'scheduled'} inFlight={inFlight} failed={failed} grouped={stepRunsGrouped === true} inspect={inspect} t={t} />
})

/** Terminal turn-error keyed Chat renderer. */
export const TurnErrorNodeView = memo(function TurnErrorNodeView({ node, t }: ChatNodeViewProps<'turn-error'>) {
  return <TurnErrorItem node={node.data} t={t} />
})

/** Max-tokens turn-end notice keyed Chat renderer. */
export const TurnMaxTokensNodeView = memo(function TurnMaxTokensNodeView({ t }: ChatNodeViewProps<'turn-max-tokens'>) {
  return <TurnMaxTokensItem t={t} />
})

/** Explicit unknown-surface keyed Chat renderer. */
export const UnknownNodeView = memo(function UnknownNodeView({ node, t }: ChatNodeViewProps<'unknown'>) {
  const data = node.data
  const truncatedLabel = useCallback((total: number) => t('json.truncated', { total }), [t])
  return (
    <div className="py-0.5">
      <JsonBlock
        label={t('message.unknownSurface', { type: data.type })}
        payload={data.data}
        truncatedLabel={truncatedLabel}
      />
    </div>
  )
})
