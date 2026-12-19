/** Resident conversation navigation and Session-specific header content. */
import clsx from 'clsx'
import type { ConversationHeaderProps } from '../contract/slots.ts'
import { conversationPhase } from '../contract/snapshot.ts'

const HEADER_CLASS = 'group/header box-border grid min-h-12 flex-none grid-cols-[auto_minmax(0,1fr)] pt-[9px] pr-7 pb-[9px] pl-5'
const HEADER_BLANK_CLASS = 'min-h-0 pt-2.5 pb-0'
const HEADER_LEADING_CLASS = 'col-start-1 row-start-1 flex flex-none items-center gap-2 [[data-platform="darwin"]_&]:[-webkit-app-region:no-drag]'
const TITLE_ROW_CLASS = '@container col-start-2 flex min-h-[30px] items-center gap-0 ps-[max(0px,calc(var(--dsh-frame-leading-clearance,0px)-20px))]'

/**
 * Keeps global navigation available before a Session exists.
 * @param props - Optional Session sources and authorized header slots.
 * @returns The persistent header with any selected Session's title and views.
 */
export function ConversationHeader({ sessionId, useSession, useConversation, renderSlot }: ConversationHeaderProps) {
  const session = useSession(s => s)
  const conversation = useConversation(s => s)
  const blank = session === undefined || conversation === undefined
    || (session.blank && conversationPhase(session, conversation) === 'blank')
  return (
    <header className={clsx(HEADER_CLASS, blank && HEADER_BLANK_CLASS)} data-window-drag>
      <div className={HEADER_LEADING_CLASS} data-conversation-header-leading="">
        {renderSlot('conversation.header.leading', {})}
      </div>
      {sessionId === undefined
        // The empty title row keeps the blank-Session header height, so the
        // Hero centers its input card at the same offset before a Session exists.
        ? <div className={TITLE_ROW_CLASS} />
        : renderSlot('conversation.session.header', { hideChrome: blank })}
    </header>
  )
}
