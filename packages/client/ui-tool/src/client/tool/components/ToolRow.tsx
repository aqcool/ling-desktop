import { Fragment, memo, useCallback, useMemo, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import clsx from 'clsx'
import {
  AiToolCalls, UiButton,
  CodeBlock, DiffBlock, DisclosureRow, InspectButton, ReadBlock, SearchBlock,
  AiTerminal, TerminalBlock, TextShimmer, WebBlock,
  diffTotals,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ContextMenuTriggerProps } from '@deepseek-ai/dsh-client-ui-context-menu/client'
import type { PropsRenderSlots, TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { OpenFileOptions, UseDisclosure } from '@deepseek-ai/dsh-client-ui-chat/client'
import type { MessageImageLoader } from '@deepseek-ai/dsh-client-ui-conversation/client'
import { CHAT_DIFF_MAX_LINES, type DiffCardModel } from '../models/diff-card-model.ts'
import { CHAT_READ_MAX_LINES, type ReadCardModel } from '../models/read-card-model.ts'
import type { ImageCardModel } from '../models/image-card-model.ts'
import { CHAT_SEARCH_MAX_LINES, type SearchCardModel } from '../models/search-card-model.ts'
import {
  localizeTerminalCardModel, terminalBlockLabels, terminalExitLabel, type TerminalCardModel,
} from '../models/terminal-card-model.ts'
import {
  codeToolbarLabels, diffBlockLabels, readBlockLabels, searchBlockLabels, webBlockLabels,
} from '../models/primitive-labels.ts'
import type { AskQuestionCardModel } from '../models/ask-question-card-model.ts'
import {
  FILE_TARGET_MOVE, FILE_TARGET_SEPARATOR, formatToolBody, type ToolRowFileTarget, type ToolRowState, type ToolRowVariant,
} from '../models/tool-call-model.ts'
import type { WebCardModelProps } from '../models/web-card-model.ts'
import { AskQuestionCard } from './AskQuestionCard.tsx'
import { ToolDetails, type ToolDetailsModel } from './ToolDetails.tsx'
import { ExitCodeBadge } from './ExitCodeBadge.tsx'

export const TOOL_ROW_ROOT_CLASS = 'flex flex-col'
export const TOOL_ROW_LEADING_CLASS = 'shrink-0'
export const TOOL_ROW_SEP_CLASS = 'mx-2 size-0.5 flex-none rounded-xs bg-muted-foreground'
export const TOOL_ROW_SUMMARY_CLASS = 'min-w-0 flex-1 truncate text-[length:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))] leading-normal'
export const TOOL_ROW_ERROR_SUMMARY_CLASS = 'text-destructive'
export const TOOL_ROW_STOPPED_SUMMARY_CLASS = 'text-amber-500'
export const TOOL_ROW_VISUALLY_HIDDEN_CLASS = 'sr-only'
export const TOOL_ROW_BODY_WRAP_CLASS = 'flex flex-col'
export const TOOL_ROW_IO_CARD_CLASS = 'my-1 ml-1 grid grid-cols-[max-content_minmax(0,1fr)] gap-x-3.5 rounded-lg border border-solid border-border bg-muted text-[length:var(--dsh-code-font-size,var(--text-xs))] leading-normal font-mono font-normal'
export const TOOL_ROW_IO_SECTION_CLASS = 'col-span-full grid max-h-[150px] grid-cols-subgrid items-baseline overflow-y-auto px-4 py-3 [&::-webkit-scrollbar-thumb]:rounded-sm [&::-webkit-scrollbar-thumb]:border-2 [&::-webkit-scrollbar-thumb]:border-solid [&::-webkit-scrollbar-thumb]:border-transparent [&::-webkit-scrollbar-thumb]:bg-clip-padding [&::-webkit-scrollbar-track]:my-1.5'
export const TOOL_ROW_IO_LABEL_CLASS = 'sticky top-0 self-start text-muted-foreground'
export const TOOL_ROW_IO_DIVIDER_CLASS = 'col-span-full h-px bg-border'
export const TOOL_ROW_IO_TEXT_CLASS = 'min-w-0 break-words whitespace-pre-wrap text-muted-foreground data-[error]:text-destructive'
export const TOOL_ROW_TERMINAL_CLASS = 'my-1 ml-1 border border-solid border-border [--dsl-terminal-font:400_var(--dsh-code-font-size,_12px)_/_1.5_var(--dsh-font-family-code,_var(--font-mono))] [--dsl-terminal-line-height:18px] [--dsl-terminal-output-max-height:224px] [--dsl-terminal-command-whitespace:pre-wrap]'

const FILE_LINK_CLASS = 'm-0 min-w-0 flex-[0_1_auto] truncate p-0 text-left text-[length:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))] underline decoration-dotted decoration-current decoration-1 underline-offset-[3px]'
const SUMMARY_SUFFIX_CLASS = 'ml-1 flex-none whitespace-nowrap text-[length:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))] leading-normal'
const BLOCK_BODY_CLASS = 'my-1 ml-1'

export interface ToolRowProps {
  /** Subscribe here, where the row owns its expanded body. */
  useDisclosure: UseDisclosure
  t: TranslateNS<'conversation'>
  callId?: string
  variant: ToolRowVariant
  /** Wire tool name for tool-owned styling layered over the generic variant. */
  toolName?: string | undefined
  icon: ReactNode
  title: string
  summary: string
  /**
   * Trailing summary fragment rendered outside the ellipsized summary text, so
   * a narrow row clips the summary before this. Appears before diff totals
   * when both are present. null/absent omits this fragment. Error and stopped
   * rows omit both the suffix and diff totals.
   */
  summarySuffix?: string | null | undefined
  /** Original argument JSON for the details below the summary. */
  bodyRaw?: string | null | undefined
  /** Flattened result text for the expanded Output section; null/absent = no output section. */
  output?: string | null | undefined
  /** Ask-user transcript card; card fields are mutually exclusive and replace text sections. */
  askQuestion?: AskQuestionCardModel | null | undefined
  /**
   * First error line for rows without an exit status capsule; null/absent keeps
   * the ordinary summary. Rows with an exit capsule retain the command description.
   */
  errorSummary?: string | null | undefined
  /** Terminal card; card fields are mutually exclusive and replace text sections. */
  terminal?: TerminalCardModel | null | undefined
  /** Diff card with inline totals colored on header hover and while expanded. */
  diff?: DiffCardModel | null | undefined
  read?: ReadCardModel | null | undefined
  /**
   * Image-card material for a call whose result is an image (derived by
   * `imageCardModel`). Rendered through the `tool.call.images` slot, so the
   * tool layer never imports an attachment implementation nor handles URL
   * authorization.
   */
  image?: ImageCardModel | null | undefined
  /**
   * Dispatch the image gallery through the tool-owned `tool.call.images`
   * slot, supplied by the toolview that owns this row together with the
   * Gateway-authorized loader.
   */
  renderSlot?: PropsRenderSlots<'tool.call.images'>['renderSlot'] | undefined
  /** Gateway-authorized image URL loader for the gallery slot. */
  loadImage?: MessageImageLoader | undefined
  search?: SearchCardModel | null | undefined
  web?: WebCardModelProps | null | undefined
  /** Read-only fields/list card derived from a successful recorded result. */
  details?: ToolDetailsModel | null | undefined
  state: ToolRowState
  /**
   * Recorded file target or a supported argument fallback. With onOpenFile,
   * the summary opens that path through the owner's file-preview callback.
   */
  filePath?: string | undefined
  /** 1-based line the call was about; absent = open the file at its beginning. */
  filePathLine?: number | undefined
  /** Open the path (already cwd-resolved), landing on `filePathLine` when given. */
  onOpenFile?: ((path: string, options?: OpenFileOptions) => void) | undefined
  /** File gesture bindings supplied by the owning tool view. */
  fileContextMenuProps?: ContextMenuTriggerProps | undefined
  /**
   * Files a patch row names. When onOpenFile is set, the row state is `ok`, and
   * at least one target has a `filePath`, each such target renders as its own
   * link in place of the summary text; otherwise the row shows `summary`.
   */
  fileTargets?: readonly ToolRowFileTarget[] | undefined
  /** File gesture bindings for one `fileTargets` path, supplied by the owning tool view. */
  fileTargetContextMenuProps?: ((path: string) => ContextMenuTriggerProps) | undefined
  /** URL gesture bindings supplied by the owning tool view. */
  urlContextMenuProps?: ContextMenuTriggerProps | undefined
  /** Safe http(s) URL from tool args; when set, the summary renders as a link that opens it in a new tab. */
  href?: string | undefined
  /**
   * Jump to this call in the trajectory view: a hover-revealed Inspect pill
   * over the expanded body. Absent = no affordance.
   */
  inspect?: (() => void) | undefined
}

/** Keep a summary link click from toggling the row; the browser still follows the link. */
function stopLinkClick(event: MouseEvent<HTMLAnchorElement>): void {
  event.stopPropagation()
}

interface FileTargetLinkProps {
  label: string
  path: string
  onOpenFile: (path: string, options?: OpenFileOptions) => void
  contextMenuProps: ContextMenuTriggerProps | undefined
  onLinkKeyDown: (event: KeyboardEvent<HTMLElement>) => void
}

/** One openable file inside a multi-file summary; activating it never toggles the row. */
function FileTargetLink({ label, path, onOpenFile, contextMenuProps, onLinkKeyDown }: FileTargetLinkProps) {
  const buttonHandlers = {
    onClick: (event) => {
      event.stopPropagation()
      onOpenFile(path)
    },
    onKeyDown: (event) => {
      onLinkKeyDown(event)
      contextMenuProps?.onKeyDown?.(event)
    },
  } satisfies React.ComponentProps<typeof UiButton>
  return (
    <UiButton variant="ghost" size="sm"
      type="button"
      className="m-0 inline p-0 underline decoration-dotted decoration-current decoration-1 underline-offset-[3px]"
      {...contextMenuProps}
      {...buttonHandlers}
    >
      {label}
    </UiButton>
  )
}

/**
 * Name a row state for the visually hidden label beside color-only running and settlement cues.
 * @param state - row lifecycle state.
 * @param t - conversation-namespace translator.
 * @returns the localized state, or null for a successful call.
 */
export function stateStatus(state: ToolRowState, t: TranslateNS<'conversation'>): string | null {
  switch (state) {
    case 'preparing': return t('row.preparing')
    case 'running': return t('row.running')
    case 'error': return t('row.failed')
    case 'stopped': return t('row.stopped')
    default: return null
  }
}

/**
 * Render one tool summary. Rich result cards keep their own lazy disclosure.
 * Preparation retains the icon, title, and optional tool-name summary without disclosure.
 * @param props - tool state, summary, output, and navigation callbacks.
 * @returns the tool disclosure.
 */
export const ToolRow = memo(function ToolRow({
  t,
  variant,
  callId,
  toolName,
  icon,
  title,
  summary,
  summarySuffix,
  bodyRaw,
  output,
  askQuestion,
  errorSummary,
  terminal,
  diff,
  read,
  image,
  renderSlot,
  loadImage,
  search,
  web,
  details,
  state,
  filePath,
  filePathLine,
  onOpenFile,
  fileContextMenuProps, urlContextMenuProps, fileTargets, fileTargetContextMenuProps,
  href,
  inspect,
  useDisclosure,
}: ToolRowProps) {
  const { expanded, toggle: toggleExpand } = useDisclosure()
  const terminalLabels = useMemo(() => terminalBlockLabels(t), [t])
  const diffLabels = useMemo(() => diffBlockLabels(t), [t])
  const readLabels = useMemo(() => readBlockLabels(t), [t])
  const searchLabels = useMemo(() => searchBlockLabels(t), [t])
  const webLabels = useMemo(() => webBlockLabels(t), [t])
  const terminalBody = useMemo(() => terminal === undefined || terminal === null
    ? null
    : localizeTerminalCardModel(terminal, t), [terminal, t])
  const diffBody = diff ?? null
  const readBody = read ?? null
  const imageBody = image !== undefined && image !== null && renderSlot !== undefined && loadImage !== undefined
    ? image
    : null
  const searchBody = search ?? null
  const webBody = web ?? null
  const askQuestionBody = askQuestion ?? null
  const detailsBody = details ?? null
  const inputRaw = bodyRaw ?? null
  const outputText = output ?? null
  const card = askQuestionBody ?? terminalBody ?? diffBody ?? readBody ?? imageBody ?? searchBody ?? webBody ?? detailsBody
  const expandable = state !== 'preparing' && (inputRaw !== null || outputText !== null || card !== null)
  // Only the native disclosure owns generic calls. Rich cards, code and links
  // retain their DSH interactions and lazy rendering.
  const nativeCall = callId !== undefined && toolName !== undefined && toolName !== '' && card === null && variant !== 'code'
    && !filePath && !href && !fileTargets?.length && state !== 'stopped'
  const open = (nativeCall || expanded) && expandable
  const bodyText = useMemo(
    () => open && card === null && inputRaw !== null ? formatToolBody(variant, inputRaw) : null,
    [card, inputRaw, open, variant],
  )
  const status = stateStatus(state, t)
  const running = state === 'running' || state === 'preparing'
  const normalSummary = terminalBody?.description ?? (open ? detailsBody?.expandedSummary ?? summary : summary)
  const exitLabel = terminalExitLabel(terminal, t)
  // Generic failures retain their first result line; command exits keep their description.
  const failureLine = state === 'error' && exitLabel === null ? errorSummary ?? normalSummary : null
  const summaryText = failureLine ?? normalSummary
  // Diff totals remain visible after the optional summary suffix.
  const diffStat = useMemo(() => diffBody === null ? null : diffTotals(diffBody.card.diffs), [diffBody])
  const settledWithCue = state === 'error' || state === 'stopped'
  const suffix = settledWithCue ? null : summarySuffix ?? null
  const totals = settledWithCue ? null : diffStat
  const openFile = useMemo(() => filePath !== undefined && onOpenFile !== undefined && !settledWithCue
    ? (event: MouseEvent<HTMLButtonElement>) => {
      event.stopPropagation()
      if (filePathLine === undefined) onOpenFile(filePath)
      else onOpenFile(filePath, { line: filePathLine })
    }
    : undefined, [filePath, filePathLine, onOpenFile, settledWithCue])
  const linkHref = settledWithCue ? undefined : href
  // Per-file links appear only on a successful result: TextShimmer accepts no
  // buttons, so running and failed rows keep the plain summary text.
  const openTarget = state === 'ok' && fileTargets?.some(target => target.filePath !== undefined) === true
    ? onOpenFile : undefined
  // Keep Enter/Space on the focused path or URL link from bubbling to the row's
  // keydown handler, which would preventDefault() the key and toggle expand
  // instead of activating the link — the keyboard analogue of the click
  // handlers' stopPropagation. Enter activates both links and Space activates
  // the path button; Space on a URL link does nothing.
  const summaryLinkKeyDown = useCallback((event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Enter' || event.key === ' ') event.stopPropagation()
  }, [])
  // The code variant's program renders through CodeBlock (shiki), so only its
  // output joins the IN/OUT card; every other variant's input does too.
  const cardBody = variant === 'code' ? null : bodyText
  const hasFileTargets = exitLabel === null && fileTargets !== undefined && openTarget !== undefined
  const collapsedContent = useMemo(() => {
    const buttonHandlers = {
      onKeyDown: (event) => {
        summaryLinkKeyDown(event)
        fileContextMenuProps?.onKeyDown?.(event)
      },
    } satisfies React.ComponentProps<typeof UiButton>
    return summaryText !== '' && (
    /* An empty summary drops the separator with it (a row that is only
       its title shows no trailing dot). */
      <>
        <span className={TOOL_ROW_SEP_CLASS} data-shimmer-decoration aria-hidden />
        {hasFileTargets ? (
          <span className="min-w-0 flex-[0_1_auto] truncate text-[length:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))] leading-normal">
            {fileTargets.map((target, index) => (
              <Fragment key={target.id}>
                {index > 0 && FILE_TARGET_SEPARATOR}
                {target.from !== undefined && `${target.from}${FILE_TARGET_MOVE}`}
                {target.filePath === undefined ? target.label : (
                  <FileTargetLink
                    label={target.label}
                    path={target.filePath}
                    onOpenFile={openTarget}
                    contextMenuProps={fileTargetContextMenuProps?.(target.filePath)}
                    onLinkKeyDown={summaryLinkKeyDown}
                  />
                )}
              </Fragment>
            ))}
          </span>
        ) : exitLabel === null && openFile !== undefined ? (
          <UiButton variant="ghost" size="sm"
            type="button"
            className={FILE_LINK_CLASS}
            {...fileContextMenuProps}
            onClick={openFile}
            {...buttonHandlers}
          >
            <TextShimmer>{summaryText}</TextShimmer>
          </UiButton>
        ) : exitLabel === null && linkHref !== undefined ? (
          <a
            className={FILE_LINK_CLASS}
            href={linkHref}
            {...urlContextMenuProps}
            target="_blank"
            rel="noopener noreferrer"
            onClick={stopLinkClick}
            onKeyDown={(event) => {
              summaryLinkKeyDown(event)
              urlContextMenuProps?.onKeyDown?.(event)
            }}
          >
            <TextShimmer>{summaryText}</TextShimmer>
          </a>
        ) : (
          <span
            className={clsx(
              TOOL_ROW_SUMMARY_CLASS,
              exitLabel === null && state === 'error' && TOOL_ROW_ERROR_SUMMARY_CLASS,
              exitLabel === null && state === 'stopped' && TOOL_ROW_STOPPED_SUMMARY_CLASS,
            )}
          >
            <TextShimmer>{summaryText}</TextShimmer>
          </span>
        )}
        {exitLabel !== null && <ExitCodeBadge label={exitLabel} />}
        {suffix !== null && (
          <TextShimmer className={SUMMARY_SUFFIX_CLASS}>{suffix}</TextShimmer>
        )}
        {totals !== null && (
          <TextShimmer className={clsx(SUMMARY_SUFFIX_CLASS, 'ml-2.5 translate-y-[1px] font-[family-name:var(--font-mono)] text-[calc(max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))-2px)]')}>
            <span className={clsx('group-aria-expanded/row:text-green-500 [@media(hover:hover)]:group-hover/row:text-green-500', hasFileTargets && '[@media(hover:hover)]:group-not-aria-expanded/row:group-has-[button:hover]/row:text-inherit')}>{`+${totals.added}`}</span>{' '}<span className={clsx('group-aria-expanded/row:text-destructive [@media(hover:hover)]:group-hover/row:text-destructive', hasFileTargets && '[@media(hover:hover)]:group-not-aria-expanded/row:group-has-[button:hover]/row:text-inherit')}>{`-${totals.removed}`}</span>
          </TextShimmer>
        )}
      </>
    )
  }, [summaryLinkKeyDown, fileContextMenuProps, urlContextMenuProps, linkHref, openFile, fileTargets, openTarget,
    fileTargetContextMenuProps, state, suffix, totals, summaryText, exitLabel, hasFileTargets])
  const expandedContent = useMemo(() => open ? (
    <div className={clsx(TOOL_ROW_BODY_WRAP_CLASS, detailsBody !== null && 'relative')}>
      {askQuestionBody !== null
        ? <AskQuestionCard card={askQuestionBody} />
        : terminalBody !== null
          ? (
            terminalBody.foreground !== undefined
              ? <AiTerminal {...terminalBody.foreground} />
              : (
                  <TerminalBlock
                    {...terminalBody.card}
                    maxLines={Infinity}
                    labels={terminalLabels}
                    className={TOOL_ROW_TERMINAL_CLASS}
                  />
                )
          )
          : diffBody !== null
            ? (
              <>
                <DiffBlock {...diffBody.card} labels={diffLabels} maxLines={CHAT_DIFF_MAX_LINES} className={BLOCK_BODY_CLASS} />
                {state === 'error' && outputText !== null && (
                  <div className={TOOL_ROW_IO_CARD_CLASS}>
                    <div className={TOOL_ROW_IO_SECTION_CLASS}>
                      <span className={TOOL_ROW_IO_LABEL_CLASS}>{t('row.output')}</span>
                      <span className={TOOL_ROW_IO_TEXT_CLASS} data-error>{outputText}</span>
                    </div>
                  </div>
                )}
              </>
            )
            : readBody !== null
              ? <ReadBlock {...readBody} labels={readLabels} maxLines={CHAT_READ_MAX_LINES} className={BLOCK_BODY_CLASS} />
              : imageBody !== null
                ? (
                  /* Gallery, then the full path and each attached image's size.
                     These come from the image card model, never from the row's
                     flattened output, which JSON.stringifies the image block. They
                     stay visible when the attachment slot renders nothing. */
                  <div className={BLOCK_BODY_CLASS}>
                    {renderSlot !== undefined && loadImage !== undefined && renderSlot('tool.call.images', {
                      images: imageBody.images,
                      loadImage,
                      align: 'start',
                    })}
                    <div className="mt-1 whitespace-pre-wrap wrap-anywhere text-[length:var(--dsh-code-font-size,var(--text-xs))] leading-normal font-mono font-normal text-muted-foreground">
                      <div>{imageBody.path}</div>
                      {imageBody.images.map(({ attachment }, index) => (
                        <div key={index}>
                          {attachment.originalDimensions === undefined
                            ? t('row.imageSize', { width: attachment.width, height: attachment.height, bytes: attachment.bytes })
                            : t('row.imageSizeDownscaled', {
                              width: attachment.width,
                              height: attachment.height,
                              originalWidth: attachment.originalDimensions.width,
                              originalHeight: attachment.originalDimensions.height,
                              bytes: attachment.bytes,
                            })}
                        </div>
                      ))}
                    </div>
                    {imageBody.extraText !== null && <div className="mt-1 whitespace-pre-wrap wrap-anywhere text-sm font-normal font-sans text-muted-foreground">{imageBody.extraText}</div>}
                  </div>
                )
                : searchBody !== null
                  ? (
                    <>
                      <SearchBlock
                        {...searchBody.card}
                        labels={searchLabels}
                        maxLines={CHAT_SEARCH_MAX_LINES}
                        className={BLOCK_BODY_CLASS}
                      />
                      {/* A capped search's recovery locator lives only in the result
                      text; show it below the card so the dropped rows survive. */}
                      {searchBody.recovery !== undefined && (
                        <div className="my-1 ml-1 whitespace-pre-wrap wrap-anywhere text-sm font-normal font-sans text-muted-foreground">{searchBody.recovery}</div>
                      )}
                    </>
                  )
                  : webBody !== null
                    ? <WebBlock {...webBody} labels={webLabels} className={BLOCK_BODY_CLASS} />
                    : detailsBody !== null
                      ? <ToolDetails model={detailsBody} hasInspect={inspect !== undefined} t={t} onOpenFile={onOpenFile} />
                      : (
                        <>
                          {variant === 'code' && bodyText !== null && (
                            <div className="max-h-[260px] overflow-y-auto">
                              <CodeBlock code={bodyText} lang="typescript" copyLabel={t('copy')} copiedLabel={t('copied')}
                                toolbarLabels={codeToolbarLabels(t)} className={BLOCK_BODY_CLASS} />
                            </div>
                          )}
                          {(cardBody !== null || outputText !== null) && (
                            <div className={TOOL_ROW_IO_CARD_CLASS}>
                              {cardBody !== null && (
                                <div className={TOOL_ROW_IO_SECTION_CLASS}>
                                  <span className={TOOL_ROW_IO_LABEL_CLASS}>{t('row.input')}</span>
                                  <span className={TOOL_ROW_IO_TEXT_CLASS}>{cardBody}</span>
                                </div>
                              )}
                              {cardBody !== null && outputText !== null && (
                                <span className={TOOL_ROW_IO_DIVIDER_CLASS} aria-hidden />
                              )}
                              {outputText !== null && (
                                <div className={TOOL_ROW_IO_SECTION_CLASS}>
                                  <span className={TOOL_ROW_IO_LABEL_CLASS}>{t('row.output')}</span>
                                  <span className={TOOL_ROW_IO_TEXT_CLASS} data-error={state === 'error' || undefined}>
                                    {outputText}
                                  </span>
                                </div>
                              )}
                            </div>
                          )}
                        </>
                      )}
      {inspect !== undefined && (
        <InspectButton label={t('row.inspect')} onClick={inspect}
          className={detailsBody !== null ? 'absolute top-3 right-3 m-0' : undefined} />
      )}
    </div>
  ) : undefined, [
    open, detailsBody, askQuestionBody, terminalBody, terminalLabels, diffBody, diffLabels, readBody, readLabels,
    imageBody, renderSlot, loadImage, searchBody, searchLabels, webBody, webLabels, inspect, t, onOpenFile,
    variant, bodyText, cardBody, outputText, state,
  ])
  if (nativeCall) {
    return (
      <div data-inspect-scope data-tool={toolName} data-state={state} data-variant={variant}>
        <AiToolCalls
          className="peer"
          calls={[{
            id: callId, tool: toolName, icon, running: title, done: title, detail: summary,
            state: state === 'preparing' ? 'input-streaming' : state === 'running' ? 'input-available'
              : state === 'ok' ? 'output-available' : 'output-error',
            ...(state === 'error' ? { error: errorSummary ?? t('row.failed') } : {}),
          }]}
        />
        {expandedContent && (
          <div className="hidden peer-has-[[aria-expanded=true]]:block">{expandedContent}</div>
        )}
      </div>
    )
  }
  return (
    <div className={TOOL_ROW_ROOT_CLASS} data-inspect-scope data-variant={variant} data-tool={toolName} data-state={state}>
      {status !== null && <span className={TOOL_ROW_VISUALLY_HIDDEN_CLASS}>{status}</span>}
      <DisclosureRow
        rowClassName={clsx('group/row', hasFileTargets && '[@media(hover:hover)]:has-[button:hover]:text-muted-foreground')}
        leadingClassName={TOOL_ROW_LEADING_CLASS}
        titleClassName={toolName?.startsWith('cordis_') ? 'font-medium' : 'font-normal'}
        icon={icon}
        title={title}
        running={running}
        open={open}
        expandable={expandable}
        expandOnRowClick
        keepContentWhenOpen
        onToggle={toggleExpand}
        collapsedContent={collapsedContent}
      >
        {expandedContent}
      </DisclosureRow>
    </div>
  )
})
