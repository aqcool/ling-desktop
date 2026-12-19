/** Tailwind utilities for ChatView. */
const styles = {
  column: `ling-chat-view-column
    [&_:is([data-slot="conversation.chat.flow"])>:not([hidden]):not(.ling-chat-view-text-interaction):not(.ling-chat-view-flow-item:is(:empty,:has(>[data-slot="conversation.chat.node"]:empty)))~:not([hidden]):not(.ling-chat-view-text-interaction):not(.ling-chat-view-flow-item:is(:empty,:has(>[data-slot="conversation.chat.node"]:empty)))]:[margin-top:var(--dsh-chat-flow-gap,4px)]
    [&>:not([hidden]):not(.ling-chat-view-text-interaction):not(.ling-chat-view-flow-item:is(:empty,:has(>[data-slot="conversation.chat.node"]:empty)))~:not([hidden]):not(.ling-chat-view-text-interaction):not(.ling-chat-view-flow-item:is(:empty,:has(>[data-slot="conversation.chat.node"]:empty)))]:[margin-top:var(--dsh-chat-flow-gap,4px)]
    [&_:is([data-slot="conversation.chat.flow"])>[data-chat-group-part="response"]:not([hidden]):not(:empty)+:not([hidden]):not(.ling-chat-view-flow-item:is(:empty,:has(>[data-slot="conversation.chat.node"]:empty))):not(.ling-chat-view-running):not(:has(>[data-slot="conversation.chat.node"]>[data-chat-steering-batch]))]:[--dsh-chat-flow-gap:12px]
    [&>[data-chat-group-part="response"]:not([hidden]):not(:empty)+:not([hidden]):not(.ling-chat-view-flow-item:is(:empty,:has(>[data-slot="conversation.chat.node"]:empty))):not(.ling-chat-view-running):not(:has(>[data-slot="conversation.chat.node"]>[data-chat-steering-batch]))]:[--dsh-chat-flow-gap:12px]
    [&[data-chat-motion]>:not([data-chat-motion])]:[transition:margin-top_160ms_cubic-bezier(0.4,0,0.2,1)]
    [&[data-chat-motion]>[data-slot="conversation.chat.flow"]>:not([data-chat-motion])]:[transition:margin-top_160ms_cubic-bezier(0.4,0,0.2,1)]
    [&[data-input-fold]>:not([data-chat-motion])]:transition-none
    [&[data-input-fold]>[data-slot="conversation.chat.flow"]>:not([data-chat-motion])]:transition-none
    [&[data-chat-motion]>[data-chat-flow-kind="turn-process"]]:transition-none
    [&[data-chat-motion]>[data-slot="conversation.chat.flow"]>[data-chat-flow-kind="turn-process"]]:transition-none
    motion-reduce:[&[data-chat-motion]>:not([data-chat-motion])]:transition-none
    motion-reduce:[&[data-chat-motion]>[data-slot="conversation.chat.flow"]>:not([data-chat-motion])]:transition-none
    [&_:is([data-slot="conversation.chat.flow"])>[data-chat-flow-kind="turn-process"]:not(:empty,:has(>[data-slot="conversation.chat.node"]:empty))+:not([hidden]):not(.ling-chat-view-flow-item:is(:empty,:has(>[data-slot="conversation.chat.node"]:empty))):not(.ling-chat-view-running):not(:has(>[data-slot="conversation.chat.node"]>[data-chat-steering-batch]))]:[--dsh-chat-flow-gap:16px]
    [&>[data-chat-flow-kind="turn-process"]:not(:empty,:has(>[data-slot="conversation.chat.node"]:empty))+:not([hidden]):not(.ling-chat-view-flow-item:is(:empty,:has(>[data-slot="conversation.chat.node"]:empty))):not(.ling-chat-view-running):not(:has(>[data-slot="conversation.chat.node"]>[data-chat-steering-batch]))]:[--dsh-chat-flow-gap:16px]
    [&_:is([data-slot="conversation.chat.flow"])>[data-chat-flow-kind="turn-process"]+:not([hidden]):not(.ling-chat-view-flow-item:is(:empty,:has(>[data-slot="conversation.chat.node"]:empty))):not(.ling-chat-view-running):not([data-submission-echo],[data-pending-steering]):not(:has(>[data-slot="conversation.chat.node"]>[data-chat-steering-batch]))]:[--dsh-chat-flow-gap:16px]
    [&>[data-chat-flow-kind="turn-process"]+:not([hidden]):not(.ling-chat-view-flow-item:is(:empty,:has(>[data-slot="conversation.chat.node"]:empty))):not(.ling-chat-view-running):not([data-submission-echo],[data-pending-steering]):not(:has(>[data-slot="conversation.chat.node"]>[data-chat-steering-batch]))]:[--dsh-chat-flow-gap:16px]`,
  older: '[.ling-chat-view-column>&+[data-slot="conversation.chat.flow"]>:not([hidden]):not(.ling-chat-view-text-interaction):not(.ling-chat-view-flow-item:is(:empty,:has(>[data-slot="conversation.chat.node"]:empty)))]:[margin-top:var(--dsh-chat-flow-gap,4px)]',
  flowItem: `ling-chat-view-flow-item data-[chat-group-part=response]:[--dsh-chat-flow-gap:12px]
    data-[chat-flow-kind=question-reply]:[--dsh-chat-flow-gap:12px]
    [:is(.ling-chat-view-column,[data-slot="conversation.chat.flow"])>:is([data-chat-group-key],.ling-chat-view-flow-item:is([data-chat-flow-kind="compaction"],[data-chat-flow-kind="manual-compaction"],[data-chat-flow-kind="command"],[data-chat-flow-kind="context"],[data-chat-flow-kind="model-retry"],[data-chat-flow-kind="turn-error"],[data-chat-flow-kind="turn-max-tokens"])):not([hidden])+&[data-chat-flow-kind="user"]]:[--dsh-chat-flow-gap:12px]
    [:is(.ling-chat-view-column,[data-slot="conversation.chat.flow"])>:is([data-chat-flow-kind="user"],[data-chat-flow-kind="steering"],[data-chat-flow-kind="question-reply"])+&[data-chat-flow-kind="question-reply"]]:[--dsh-chat-flow-gap:4px]
    [:is(.ling-chat-view-column,[data-slot="conversation.chat.flow"])>:is([data-chat-flow-kind="user"],[data-chat-flow-kind="steering"],[data-chat-flow-kind="question-reply"])+[hidden]+&[data-chat-flow-kind="question-reply"]]:[--dsh-chat-flow-gap:4px]
    [:is(.ling-chat-view-column,[data-slot="conversation.chat.flow"])>[data-chat-flow-kind="question-reply"]+&[data-chat-group-part="response"]]:[--dsh-chat-flow-gap:4px]
    [:is(.ling-chat-view-column,[data-slot="conversation.chat.flow"])>[data-chat-flow-kind="question-reply"]+[hidden]+&[data-chat-group-part="response"]]:[--dsh-chat-flow-gap:4px]
    data-[chat-flow-kind=turn-process]:[--dsh-chat-flow-gap:16px]
    [:is(.ling-chat-view-column,[data-slot="conversation.chat.flow"])>&:has(>[data-slot="conversation.chat.node"]>[data-chat-steering-batch="start"])]:[--dsh-chat-flow-gap:44px]
    [&:is(:empty,:has(>[data-slot="conversation.chat.node"]:empty))]:h-0`,
  running: `ling-chat-view-running [--dsh-chat-flow-gap:12px] [&+[data-pending-steering]]:[--dsh-chat-flow-gap:0px]
    [.ling-chat-view-flow-item[data-chat-flow-kind="turn-tail"]+&]:hidden
    motion-safe:[:where(.ling-chat-view-column>[data-slot="conversation.chat.flow"]>.ling-chat-view-flow-item[data-chat-flow-kind="steering"])+&]:animate-in
    motion-safe:[.ling-chat-view-column[data-input-fold]_&]:[animation-duration:0s]`,
  runningDivider: '[:is(.ling-chat-view-column,[data-slot="conversation.chat.flow"])>:nth-last-child(2_of_:not([hidden]):not([data-pending-steering]):not(.ling-chat-view-flow-item:is(:empty,:has(>[data-slot="conversation.chat.node"]:empty)))):is(.ling-chat-view-flow-item:not([data-chat-flow-kind="user"]):not([data-chat-flow-kind="steering"]):not([data-chat-flow-kind="turn-trigger"]),[data-chat-group-key])~.ling-chat-view-running>&]:opacity-100',
  runningWhaleAnimated: `hidden absolute inset-0
    [@supports(mask-mode:alpha)_and_(mask-image:url(''))]:[@media(prefers-reduced-motion:no-preference)_and_(forced-colors:none)]:block
    [@supports(mask-mode:alpha)_and_(mask-image:url(''))]:[@media(prefers-reduced-motion:no-preference)_and_(forced-colors:none)]:bg-current
    [@supports(mask-mode:alpha)_and_(mask-image:url(''))]:[@media(prefers-reduced-motion:no-preference)_and_(forced-colors:none)]:[mask:var(--running-mask)_center_/_100%_100%_no-repeat]
    [@supports(mask-mode:alpha)_and_(mask-image:url(''))]:[@media(prefers-reduced-motion:no-preference)_and_(forced-colors:none)]:[mask-mode:alpha]
    [@supports(mask-mode:alpha)_and_(mask-image:url(''))]:[@media(prefers-reduced-motion:no-preference)_and_(forced-colors:none)]:[will-change:transform]`,
  runningWhaleStill: `[display:initial]
    [@supports(mask-mode:alpha)_and_(mask-image:url(''))]:[@media(prefers-reduced-motion:no-preference)_and_(forced-colors:none)]:hidden`,
  textInteraction: 'ling-chat-view-text-interaction',
}

export default styles
