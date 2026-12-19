/** Compact, read-only fields and lists for recorded Tool results. */
import { useCallback } from 'react'
import {
  CollapsibleContent, Collapsible, CollapsibleTrigger, UiButton, CodeBlock, MarkdownText, IconCheckOutlineRegular,
  IconChevronRightOutlineRegular, IconPlayOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-components/client'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { OpenFileOptions } from '@deepseek-ai/dsh-client-ui-chat/client'
import { codeToolbarLabels, markdownLabels } from '../models/primitive-labels.ts'

const LIST_CLASS = 'm-0 max-h-80 overflow-y-auto p-0'
const GROUP_LIST_CLASS = 'm-0 max-h-none overflow-visible p-0'
const BADGE_TONE_CLASS: Record<NonNullable<ToolDetailItem['badge']>['tone'], string> = {
  neutral: 'text-muted-foreground',
  info: 'text-primary',
  success: 'text-green-500',
  warning: 'text-amber-500',
  error: 'text-destructive',
}

/** One recorded entity, receipt, or collapsible group of related values. */
export interface ToolDetailItem {
  title?: string
  subtitle?: string
  description?: string
  badge?: { label: string; tone: 'neutral' | 'info' | 'success' | 'warning' | 'error' }
  status?: { value: 'completed' | 'in_progress' | 'pending'; label: string }
  previousStatus?: string
  change?: { value: 'added' | 'removed' | 'updated'; label: string }
  fields: readonly { label: string; value: string }[]
  lines?: readonly string[]
  markdown?: string
  code?: { text: string; language?: string }
  location?: { path: string; line?: number }
  groups?: readonly { label: string; items: readonly ToolDetailItem[] }[]
}

/** Localized display data shared by the built-in detail cards. */
export interface ToolDetailsModel {
  initialPlan?: boolean
  items: readonly ToolDetailItem[]
  /** Tight spacing for recorded entity rows. */
  compact?: boolean
  summary?: string
  /** Header text while expanded, omitting a receipt status shown in the body. */
  expandedSummary?: string
  empty?: string
  caption?: string
  unchanged?: { label: string; items: ToolDetailsModel['items'] }
}

interface DetailContentProps {
  t: TranslateNS<'conversation'>
  onOpenFile?: ((path: string, options?: OpenFileOptions) => void) | undefined
}

function DetailItem({ item, t, onOpenFile, compact = false, inGroup = false, padInspect = false }: {
  item: ToolDetailItem
  compact?: boolean
  inGroup?: boolean
  padInspect?: boolean
} & DetailContentProps) {
  const status = item.status
  const onlyCode = item.code !== undefined
    && item.title === undefined
    && item.subtitle === undefined
    && item.description === undefined
    && item.fields.length === 0
    && item.lines === undefined
    && item.markdown === undefined
    && (item.groups === undefined || item.groups.length === 0)
  const itemPadding = inGroup
    ? (onlyCode ? 'pt-1 pr-0 pb-0 pl-5' : 'pt-[9px] pr-0 pb-0.5 pl-5')
    : onlyCode
      ? 'p-0'
      : compact
        ? 'px-2.5 py-1.5'
        : 'px-3.5 py-2.5'
  const statusColor = item.change?.value === 'added'
    ? 'text-green-500'
    : item.change?.value === 'removed'
      ? 'text-destructive'
      : ''
  const removedText = item.change?.value === 'removed' ? 'text-muted-foreground line-through' : ''
  const handleButtonClick = useCallback(() => {
    const location = item.location
    if (location !== undefined) onOpenFile?.(location.path, location.line === undefined ? undefined : { line: location.line })
  }, [item, onOpenFile])
  return (
    <li
      className={`m-0 [&+&]:border-t [&+&]:border-solid [&+&]:border-border ${itemPadding}${padInspect && !onlyCode ? ' pe-[88px]' : ''}`}
      data-change={item.change?.value}
    >
      {item.title !== undefined && (
        <div className="flex flex-wrap items-baseline gap-2" data-has-status={status !== undefined || undefined}>
          {status !== undefined && (
            <span className={`inline-flex h-[18px] w-3.5 flex-none items-center justify-center self-start text-base leading-4.5 ${statusColor}`} role="img" aria-label={item.change?.label ?? status.label}>
              {item.change?.value === 'added' ? '+'
                : item.change?.value === 'removed' ? '−'
                  : status.value === 'completed' ? <IconCheckOutlineRegular size={14} />
                    : status.value === 'in_progress' ? <IconPlayOutlineRegular size={14} />
                      : <span className="box-border size-2.5 rounded-sm border border-solid border-muted-foreground" />}
            </span>
          )}
          {item.location !== undefined && onOpenFile !== undefined ? (
            <UiButton variant="ghost" size="sm" className="min-w-0 flex-1 p-0 text-start wrap-anywhere [@media(hover:hover)]:hover:underline" type="button" onClick={handleButtonClick}>{item.title}</UiButton>
          ) : <span className={`min-w-0 flex-1 whitespace-pre-wrap wrap-anywhere${status !== undefined ? ' basis-[12em]' : ''} ${removedText}`}>{item.title}</span>}
          {item.badge !== undefined && <span className={`inline-flex flex-none items-center gap-[5px] text-xs before:content-[''] before:size-[5px] before:rounded-full  before:bg-current ${BADGE_TONE_CLASS[item.badge.tone]}`} data-tone={item.badge.tone}>{item.badge.label}</span>}
          {status !== undefined && (
            <span className="ms-auto text-xs whitespace-nowrap text-muted-foreground">
              {item.previousStatus !== undefined && (
                <><span className="text-muted-foreground">{item.previousStatus}</span><span> → </span></>
              )}
              <span>{status.label}</span>
              {item.change?.value === 'updated' && item.previousStatus === undefined && <span> · {item.change.label}</span>}
            </span>
          )}
        </div>
      )}
      {item.subtitle !== undefined && <div className="mt-[3px] text-xs wrap-anywhere text-muted-foreground">{item.subtitle}</div>}
      {item.description !== undefined && <p className="my-1.5 whitespace-pre-wrap wrap-anywhere text-muted-foreground">{item.description}</p>}
      {item.fields.length > 0 && (
        <dl className={`m-0${item.title !== undefined && item.subtitle === undefined && item.description === undefined ? ' mt-1.5' : ''}`}>
          {item.fields.map(field => (
            <div key={field.label} className="grid grid-cols-[5.5em_minmax(0,1fr)] gap-3 [&+&]:mt-1">
              <dt className="text-muted-foreground">{field.label}</dt>
              <dd className="m-0 whitespace-pre-wrap wrap-anywhere">{field.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {item.lines !== undefined && <ul className="mt-1.5 mb-0 ps-[18px] whitespace-pre-wrap wrap-anywhere [&_li+li]:mt-1">{item.lines.map((line, index) => <li key={index}>{line}</li>)}</ul>}
      {item.markdown !== undefined && <div className="mt-2 max-w-full text-sm"><MarkdownText text={item.markdown} labels={markdownLabels(t)} /></div>}
      {item.code !== undefined && (
        <CodeBlock
          toolbarLabels={codeToolbarLabels(t)}
          className={`max-h-[240px] max-w-full overflow-auto text-sm ${onlyCode ? 'm-0' : 'mt-2 mb-0'}`} code={item.code.text} lang={item.code.language}
          copyLabel={t('copy')} copiedLabel={t('copied')}
        />
      )}
      {item.groups?.map((group, index) => (
        <Collapsible key={index} className="group/grp mt-2 border-t border-solid border-border">
          <CollapsibleTrigger type="button" className="flex cursor-pointer items-center gap-1.5 pt-2 wrap-anywhere text-muted-foreground [&_svg]:flex-none group-data-[state=open]/grp:[&_svg]:rotate-90"><IconChevronRightOutlineRegular /><span>{group.label}</span></CollapsibleTrigger>
          <CollapsibleContent>
            <ul className={GROUP_LIST_CLASS}>
              {group.items.map((child, childIndex) => <DetailItem key={childIndex} item={child} t={t} onOpenFile={onOpenFile} inGroup />)}
            </ul>
          </CollapsibleContent>
        </Collapsible>
      ))}
    </li>
  )
}

/**
 * Render recorded values with local disclosures, copy controls, and file navigation.
 * @param props.model - Localized fields or list items; an empty list uses its empty label.
 * @param props.hasInspect - Reserve space for the row's upper-right Inspect button.
 * @param props.t - Conversation dictionary for shared Markdown and code controls.
 * @param props.onOpenFile - Open a recorded file location in the session workspace.
 * @returns The expanded detail body.
 */
export function ToolDetails({ model, hasInspect = false, t, onOpenFile }: {
  model: ToolDetailsModel
  hasInspect?: boolean
} & DetailContentProps) {
  const padItemsForInspect = hasInspect && model.caption === undefined
  return (
    <div
      className="my-1 ml-1 overflow-hidden rounded-lg border border-solid border-border bg-muted text-sm font-normal font-sans text-muted-foreground"
      data-compact={model.compact || undefined}
      data-inspect={hasInspect || undefined}
      data-caption={model.caption !== undefined || undefined}
    >
      {model.caption !== undefined && <div className={`${model.compact ? 'px-2.5 pt-1.5 pb-1' : 'px-3.5 pt-2.5 pb-1.5'} text-xs text-muted-foreground${hasInspect ? ' pe-[88px]' : ''}`}>{model.caption}</div>}
      {model.items.length === 0 ? <p className={`m-0 px-3.5 py-2.5${padItemsForInspect ? ' pe-[88px]' : ''}`}>{model.empty}</p> : (
        <ul className={LIST_CLASS}>
          {model.items.map((item, index) => (
            <DetailItem
              key={index} item={item} t={t} onOpenFile={onOpenFile}
              compact={model.compact === true} padInspect={padItemsForInspect}
            />
          ))}
        </ul>
      )}
      {model.unchanged !== undefined && (
        <Collapsible className="group/unchanged border-t border-solid border-border text-muted-foreground">
          <CollapsibleTrigger type="button" className="flex cursor-pointer items-center gap-1.5 px-3.5 py-[9px] group-data-[state=open]/unchanged:[&_svg]:rotate-90"><IconChevronRightOutlineRegular />{model.unchanged.label}</CollapsibleTrigger>
          <CollapsibleContent>
            <ul className={LIST_CLASS}>
              {model.unchanged.items.map((item, index) => <DetailItem key={index} item={item} t={t} onOpenFile={onOpenFile} />)}
            </ul>
          </CollapsibleContent>
        </Collapsible>
      )}
    </div>
  )
}
