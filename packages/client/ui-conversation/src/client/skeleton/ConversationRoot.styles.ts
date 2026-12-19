/** Tailwind utilities for ConversationRoot. */
const styles = {
  root: 'ling-conversation-root-root data-[phase=hero]:isolate data-[phase=active]:overflow-hidden',
  composerSeat: `[--dsh-composer-text-max-height:336px] [--dsh-composer-height:initial]
    [--dsh-conversation-viewport-height:initial] [--dsh-chat-end-inset:initial]
    [.ling-conversation-root-root[data-phase='active']_:where(:scope,*)_&]:sticky
    [.ling-conversation-root-root[data-phase='active']_:where(:scope,*)_&]:bottom-0
    [.ling-conversation-root-root[data-phase='active']_:where(:scope,*)_&]:mt-auto
    [.ling-conversation-root-root[data-phase='active']_:where(:scope,*)_&]:z-9
    [.ling-conversation-root-root[data-phase='active']_:where(:scope,*)_&]:[will-change:transform]
    [.ling-conversation-root-root[data-phase='active']_:where(:scope,*)_&]:[overflow-anchor:none]
    [.ling-conversation-root-root[data-phase='active']_:where(:scope,*)_&]:[background:linear-gradient(180deg,color-mix(in_srgb,var(--background)_0%,transparent)_0px,var(--background)_36px)]
    [.ling-conversation-root-embedded-body[data-content-phase='active']_:where(:scope,*)_&]:sticky
    [.ling-conversation-root-embedded-body[data-content-phase='active']_:where(:scope,*)_&]:bottom-0
    [.ling-conversation-root-embedded-body[data-content-phase='active']_:where(:scope,*)_&]:mt-auto
    [.ling-conversation-root-embedded-body[data-content-phase='active']_:where(:scope,*)_&]:z-9
    [.ling-conversation-root-embedded-body[data-content-phase='active']_:where(:scope,*)_&]:[will-change:transform]
    [.ling-conversation-root-embedded-body[data-content-phase='active']_:where(:scope,*)_&]:[overflow-anchor:none]
    [.ling-conversation-root-embedded-body[data-content-phase='active']_:where(:scope,*)_&]:[background:linear-gradient(180deg,color-mix(in_srgb,var(--background)_0%,transparent)_0px,var(--background)_36px)]
    [.ling-conversation-root-scroll-body:has([data-conversation-composer-overlay])>&]:absolute
    [.ling-conversation-root-scroll-body:has([data-conversation-composer-overlay])>&]:[right:var(--dsh-scrollbar-width)]
    [.ling-conversation-root-scroll-body:has([data-conversation-composer-overlay])>&]:bottom-0
    [.ling-conversation-root-scroll-body:has([data-conversation-composer-overlay])>&]:left-0
    [.ling-conversation-root-root[data-phase='settling']_:where(:scope,*)_&]:invisible
    [.ling-conversation-root-embedded-body[data-content-phase='settling']_:where(:scope,*)_&]:invisible`,
  body: `[--panel-clear:40px] [--panel-edge:8px] [--panel-min-width:300px]
    has-[[data-session-panel-probe][data-session-panel-reserve]]:[--dsh-chat-end-reserve:calc(var(--panel-clear)_+_var(--panel-edge)_+_var(--panel-min-width))]
    [--dsh-chat-content-width-resolved:var(--dsh-chat-user-width,clamp(680px,calc(var(--dsh-conversation-column-width)_*_0.64),880px))]
    [--dsh-chat-content-width:var(--dsh-chat-content-width-resolved)]
    [--dsh-composer-card-max-width:calc(var(--dsh-chat-content-width)_+_32px)] [--dsh-composer-side-clearance:16px]
    [--dsh-composer-dock-inset:8px]
    [--dsh-chat-end-reserve-max:calc(var(--dsh-conversation-viewport-width)_-_var(--dsh-chat-content-width-resolved)_-_var(--dsh-composer-side-clearance)_-_16px)]
    [--dsh-chat-end-inset-resolved:min(max(0px,calc((var(--dsh-chat-end-reserve-max)_-_var(--dsh-chat-end-reserve,0px))_*_10000000_+_1000px)),calc(2_*_max(0px,var(--dsh-chat-end-reserve,0px)_-_(var(--dsh-conversation-viewport-width)_-_var(--dsh-chat-content-width-resolved))_/_2)))]
    [--dsh-chat-end-inset:var(--dsh-chat-end-inset-resolved)]`,
  embeddedBody: `ling-conversation-root-embedded-body overflow-hidden [--dsh-chat-content-width:min(calc(100%_-_32px),880px)]
    [--dsh-composer-card-max-width:min(calc(100%_-_16px),912px)] [--dsh-composer-side-clearance:8px]
    [--dsh-composer-dock-inset:8px] [--dsh-chat-end-reserve-max:0px] [--dsh-chat-end-inset:0px]`,
  scrollBody: `ling-conversation-root-scroll-body [padding-inline-end:var(--dsh-chat-end-inset)]
    [&:has([data-session-panel-moving])]:[transition:padding-inline-end_160ms_cubic-bezier(0.4,0,0.2,1)]
    [&:has([data-conversation-overscroll='none'])]:overscroll-y-none
    [&:has([data-conversation-scroll-anchor='none'])]:[overflow-anchor:none]
    [&:has([data-conversation-composer-overlay])]:relative
    [&:has([data-conversation-composer-overlay])]:overflow-x-hidden
    [&:has([data-conversation-composer-overlay])]:overflow-y-auto
    [&:has([data-conversation-composer-overlay])]:[scrollbar-gutter:auto]
    [.ling-conversation-root-root[data-phase='hero']_:where(:scope,*)_&]:justify-center
    [.ling-conversation-root-root[data-phase='hero']_:where(:scope,*)_&]:overflow-y-auto
    [.ling-conversation-root-embedded-body[data-content-phase='hero']_:where(:scope,*)_&]:justify-center
    [.ling-conversation-root-embedded-body[data-content-phase='hero']_:where(:scope,*)_&]:overflow-y-auto`,
  viewArea: `[.ling-conversation-root-root[data-phase='active']_:where(:scope,*)_&]:[flex:1_0_auto]
    [.ling-conversation-root-root[data-phase='active']_:where(:scope,*)_&]:min-h-auto
    [.ling-conversation-root-embedded-body[data-content-phase='active']_:where(:scope,*)_&]:[flex:1_0_auto]
    [.ling-conversation-root-embedded-body[data-content-phase='active']_:where(:scope,*)_&]:min-h-auto
    [.ling-conversation-root-scroll-body:has([data-conversation-composer-overlay])>[data-slot='conversation.session']>&]:[flex:1_1_0]
    [.ling-conversation-root-scroll-body:has([data-conversation-composer-overlay])>[data-slot='conversation.session']>&]:min-h-0
    [.ling-conversation-root-scroll-body:has([data-conversation-composer-overlay])>[data-slot='conversation.session']>&]:overflow-hidden
    [.ling-conversation-root-scroll-body>:where([data-slot-factory-children='conversation.content:views'])>[data-slot='conversation.session']:where(:scope,*)>&:has([data-conversation-composer-overlay])]:[flex:1_1_0]
    [.ling-conversation-root-scroll-body>:where([data-slot-factory-children='conversation.content:views'])>[data-slot='conversation.session']:where(:scope,*)>&:has([data-conversation-composer-overlay])]:min-h-0
    [.ling-conversation-root-scroll-body>:where([data-slot-factory-children='conversation.content:views'])>[data-slot='conversation.session']:where(:scope,*)>&:has([data-conversation-composer-overlay])]:overflow-hidden`,
}

export default styles
