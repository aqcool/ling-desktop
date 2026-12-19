/** The Chat View's aside layer: one Session-level occupant beside the transcript, which the layer's stylesheet tells the end gutter. */
import { memo } from 'react'
import type { PropsRenderSlots } from '@deepseek-ai/dsh-client-ui-slots/client'

const ASIDE_SLOT_CLASS = '@container pointer-events-none absolute top-0 right-0 left-0 z-[9] h-0 me-[calc(-1*var(--dsh-chat-end-inset,0px))] [--dsh-chat-aside-gutter:calc(var(--dsh-chat-end-inset,0px)+max(0px,(100%-var(--dsh-chat-end-inset,0px)-var(--dsh-chat-content-width,100%))/2))] has-[[data-session-panel-moving]]:[transition:margin-inline-end_160ms_cubic-bezier(0.4,0,0.2,1)] [[data-conversation-scroll]_&]:sticky'

/**
 * Render the aside layer with its occupant. The Chat View's `renderSlot` is
 * stable per registration, so the layer renders once and transcript updates
 * do not re-render it; its geometry is CSS only.
 * @param props - the Chat View's slot renderer.
 * @returns the zero-height aside layer.
 */
export const ChatAside = memo(function ChatAside({ renderSlot }: Pick<PropsRenderSlots<'conversation.chat.aside'>, 'renderSlot'>) {
  return <div className={ASIDE_SLOT_CLASS} data-chat-aside="">{renderSlot('conversation.chat.aside', {})}</div>
})
