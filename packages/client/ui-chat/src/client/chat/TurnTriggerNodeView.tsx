/** Recorded Turn triggers and compact manual-continuation receipts. */
import { useId, useState, type ComponentType } from 'react'
import { UiButton,
  IconAgentsOutlineRegular, IconClockOutlineRegular, IconBranchOutlineRegular,
  IconChevronDownOutlineRegular, IconContextInjectionOutlineRegular, IconCordisPluginOutlineRegular,
  IconGoalOutlineRegular, IconGlobeOutlineRegular, IconPaperPlaneOutlineRegular, IconPlayOutlineRegular,
  IconTerminalOutlineRegular, type IconProps,
} from '@deepseek-ai/dsh-client-ui-components/client'
import type { ChatNodeViewProps } from '../contract/slots.ts'
import { formatMessageClock } from './message-chrome.ts'
import { NoticeBody } from './ContextBody.tsx'
import { turnTriggerDetails, type TurnTriggerIcon } from './turn-trigger.ts'

const TRIGGER_ICONS: Record<TurnTriggerIcon, ComponentType<IconProps>> = {
  continue: IconPlayOutlineRegular,
  request: IconContextInjectionOutlineRegular,
  goal: IconGoalOutlineRegular,
  agent: IconPaperPlaneOutlineRegular,
  team: IconAgentsOutlineRegular,
  subagent: IconAgentsOutlineRegular,
  github: IconBranchOutlineRegular,
  webhook: IconGlobeOutlineRegular,
  schedule: IconClockOutlineRegular,
  job: IconTerminalOutlineRegular,
  plugin: IconCordisPluginOutlineRegular,
}

/** Render recorded trigger attribution above the whole-Turn disclosure. */
export function TurnTriggerNodeView({ node, t }: Pick<ChatNodeViewProps<'turn-trigger'>, 'node' | 't'>) {
  const [open, setOpen] = useState(false)
  const bodyId = useId()
  const details = turnTriggerDetails(node.data)
  const TriggerIcon = TRIGGER_ICONS[details.icon]
  if (details.compact) return (
    <div className="my-1.5 inline-flex items-center gap-1.5 text-xs text-muted-foreground" data-generation-continuation>
      <span className="inline-flex size-4 shrink-0 items-center justify-center opacity-75" aria-hidden><TriggerIcon size={14} /></span>
      <span>{t(details.title)}</span>
    </div>
  )
  const date = new Date(node.data.time)
  const time = formatMessageClock(node.data.time, t)
  const buttonHandlers = { onClick: () => { setOpen(!open) } }
  return (
    <section className="my-2 overflow-hidden rounded-xl border border-border/60 bg-muted/30" data-turn-trigger>
      <UiButton variant="ghost" size="sm"
        className="flex w-full items-center gap-2 px-3 py-2 text-left"
        type="button"
        aria-expanded={open}
        aria-controls={bodyId}
        {...buttonHandlers}
      >
        <span className="inline-flex size-4 shrink-0 items-center justify-center opacity-80" aria-hidden><TriggerIcon size={14} /></span>
        <span className="min-w-0 flex-1 truncate font-medium text-foreground">{t(details.title)}</span>
        <time className="shrink-0 text-xs tabular-nums text-muted-foreground" dateTime={date.toISOString()}>{time}</time>
        <IconChevronDownOutlineRegular size={12} className={open ? 'shrink-0 rotate-180 transition-transform duration-150' : 'shrink-0 transition-transform duration-150'} />
      </UiButton>
      {open && <div id={bodyId} className="border-t border-border/60 px-3 py-2.5 text-sm">
        <p className="m-0 mb-2 text-xs text-muted-foreground">{t('message.trigger.explanation')}</p>
        <div><NoticeBody content={node.data.content} source={node.data.source} t={t} /></div>
      </div>}
    </section>
  )
}
