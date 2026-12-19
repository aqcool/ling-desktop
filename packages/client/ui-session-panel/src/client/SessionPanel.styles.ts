/** Tailwind utilities for SessionPanel. */
const styles = {
  panel: `ling-session-panel-panel absolute top-3
    [right:var(--panel-edge)] box-border
    [width:clamp(var(--panel-min-width),calc(var(--dsh-chat-aside-gutter,0px)_-_var(--panel-clear)_-_var(--panel-edge)),360px)]
    [max-height:calc(var(--dsh-conversation-viewport-height,100dvh)_-_var(--dsh-composer-height,152px)_-_24px)]
    overflow-y-auto overscroll-contain [scrollbar-gutter:stable]
    
    
    [padding:6px_max(0px,calc(8px_-_2px_-_var(--dsh-scrollbar-width)))_6px_8px] border-0
    [border-right:2px_solid_transparent] rounded-lg text-foreground
    [background:var(--background)] shadow-md pointer-events-auto
    data-[session-panel-motion=enter]:[animation:dsh-session-panel-enter_160ms_cubic-bezier(0.4,0,0.2,1)]
    data-[session-panel-motion=exit]:[animation:dsh-session-panel-exit_160ms_cubic-bezier(0.4,0,0.2,1)_forwards]
    data-[session-panel-motion=exit]:pointer-events-none
    data-[session-panel=overlay]:[width:min(280px,calc(100%_-_2_*_var(--panel-edge)))]
    data-[session-panel=overlay]:shadow-lg [&_:where([data-session-panel-row])]:relative
    [&_:where([data-session-panel-row])]:flex [&_:where([data-session-panel-row])]:items-center
    [&_:where([data-session-panel-row])]:gap-2 [&_:where([data-session-panel-row])]:box-border
    [&_:where([data-session-panel-row])]:min-w-0 [&_:where([data-session-panel-row])]:min-h-7
    [&_:where([data-session-panel-row])]:px-1.5 [&_:where([data-session-panel-row])]:py-0
    [&_:where([data-session-panel-row])]:rounded-sm
    [&_:where([data-session-panel-row])]:text-foreground
    [&_:where([data-session-panel-row])]:text-sm [&_:where([data-session-panel-row])]:font-normal [&_:where([data-session-panel-row])]:font-sans
    [&_:where([data-session-panel-row]>[data-row-part='body'])]:flex
    [&_:where([data-session-panel-row]>[data-row-part='body'])]:flex-auto
    [&_:where([data-session-panel-row]>[data-row-part='body'])]:items-center
    [&_:where([data-session-panel-row]>[data-row-part='body'])]:gap-2
    [&_:where([data-session-panel-row]>[data-row-part='body'])]:min-w-0
    [&_:where([data-session-panel-row]>[data-row-part='body'])]:h-7
    [&_:where([data-session-panel-row]>button[data-row-part='body'])]:m-0
    [&_:where([data-session-panel-row]>button[data-row-part='body'])]:p-0
    [&_:where([data-session-panel-row]>button[data-row-part='body'])]:border-0
    [&_:where([data-session-panel-row]>button[data-row-part='body'])]:text-inherit
    [&_:where([data-session-panel-row]>button[data-row-part='body'])]:bg-transparent
    [&_:where([data-session-panel-row]>button[data-row-part='body'])]:[font:inherit]
    [&_:where([data-session-panel-row]>button[data-row-part='body'])]:text-start
    [&_:where([data-session-panel-row]>button[data-row-part='body'])]:cursor-pointer
    [&_:where([data-session-panel-row]>button[data-row-part='body'])::after]:absolute
    [&_:where([data-session-panel-row]>button[data-row-part='body'])::after]:inset-0
    [&_:where([data-session-panel-row]>button[data-row-part='body'])::after]:[border-radius:inherit]
    [&_:where([data-session-panel-row]>button[data-row-part='body'])::after]:content-['']
    [&_:where([data-session-panel-row]>button[data-row-part='body']:focus-visible)]:outline-none
    [&_:where([data-session-panel-row]:has(>button[data-row-part='body']:focus-visible))]:[outline:3px_solid_var(--ring,var(--primary))]
    [&_:where([data-session-panel-row]:has(>button[data-row-part='body']:focus-visible))]:[outline-offset:-2px]
    [&_:where([data-session-panel-row]_[data-row-part='icon'])]:inline-flex
    [&_:where([data-session-panel-row]_[data-row-part='icon'])]:flex-none
    [&_:where([data-session-panel-row]_[data-row-part='icon'])]:items-center
    [&_:where([data-session-panel-row]_[data-row-part='icon'])]:justify-center
    [&_:where([data-session-panel-row]_[data-row-part='icon'])]:w-4
    [&_:where([data-session-panel-row]_[data-row-part='icon'])]:h-4
    [&_:where([data-session-panel-row]_[data-row-part='icon'])_svg]:w-4
    [&_:where([data-session-panel-row]_[data-row-part='icon'])_svg]:h-4
    [&_:where([data-session-panel-row]_[data-row-part='content'])]:flex-auto
    [&_:where([data-session-panel-row]_[data-row-part='content'])]:min-w-0
    [&_:where([data-session-panel-row]_[data-row-part='content'])]:overflow-hidden
    [&_:where([data-session-panel-row]_[data-row-part='content'])]:text-ellipsis
    [&_:where([data-session-panel-row]_[data-row-part='content'])]:whitespace-nowrap
    [&_:where([data-session-panel-row]>[data-row-part='body']:has([data-row-part='detail']))]:items-start
    [&_:where([data-session-panel-row]>[data-row-part='body']:has([data-row-part='detail']))]:h-auto
    [&_:where([data-session-panel-row]>[data-row-part='body']:has([data-row-part='detail']))]:px-0
    [&_:where([data-session-panel-row]>[data-row-part='body']:has([data-row-part='detail']))]:py-1
    [&_:where([data-session-panel-row]>[data-row-part='body']:has([data-row-part='detail'])>[data-row-part='icon'])]:h-5
    [&_:where([data-session-panel-row]_[data-row-part='lines'])]:flex
    [&_:where([data-session-panel-row]_[data-row-part='lines'])]:flex-auto
    [&_:where([data-session-panel-row]_[data-row-part='lines'])]:flex-col
    [&_:where([data-session-panel-row]_[data-row-part='lines'])]:min-w-0
    [&_:where([data-session-panel-row]_[data-row-part='detail'])]:min-w-0
    [&_:where([data-session-panel-row]_[data-row-part='detail'])]:overflow-hidden
    [&_:where([data-session-panel-row]_[data-row-part='detail'])]:text-muted-foreground
    [&_:where([data-session-panel-row]_[data-row-part='detail'])]:text-xs
    [&_:where([data-session-panel-row]_[data-row-part='detail'])]:leading-4
    [&_:where([data-session-panel-row]_[data-row-part='detail'])]:text-ellipsis
    [&_:where([data-session-panel-row]_[data-row-part='detail'])]:whitespace-nowrap
    [&_:where([data-session-panel-row]>[data-row-part='trailing'],[data-session-panel-row]>[data-row-part='menu'])]:relative
    [&_:where([data-session-panel-row]>[data-row-part='trailing'],[data-session-panel-row]>[data-row-part='menu'])]:z-1
    [&_:where([data-session-panel-row]>[data-row-part='trailing'],[data-session-panel-row]>[data-row-part='menu'])]:inline-flex
    [&_:where([data-session-panel-row]>[data-row-part='trailing'],[data-session-panel-row]>[data-row-part='menu'])]:flex-none
    [&_:where([data-session-panel-row]>[data-row-part='trailing'],[data-session-panel-row]>[data-row-part='menu'])]:items-center
    [&_:where([data-session-panel-row]>[data-row-part='trailing'],[data-session-panel-row]>[data-row-part='menu'])]:gap-1
    [&_:where([data-session-panel-row]>[data-row-part='trailing'])]:text-muted-foreground
    [&_:where([data-session-panel-row]>[data-row-part='menu'])]:justify-center
    [&_:where([data-session-panel-row]>[data-row-part='menu'])]:w-4
    [&_:where([data-session-panel-row]>[data-row-part='menu']:is(:empty,:has(>[data-slot-factory]:only-child:empty)))]:hidden!
    [&_:where([data-session-panel-row]>[data-row-part='menu'])_button]:inline-flex
    [&_:where([data-session-panel-row]>[data-row-part='menu'])_button]:flex-none
    [&_:where([data-session-panel-row]>[data-row-part='menu'])_button]:items-center
    [&_:where([data-session-panel-row]>[data-row-part='menu'])_button]:justify-center
    [&_:where([data-session-panel-row]>[data-row-part='menu'])_button]:w-6
    [&_:where([data-session-panel-row]>[data-row-part='menu'])_button]:h-6
    [&_:where([data-session-panel-row]>[data-row-part='menu'])_button]:[margin:-4px]
    [&_:where([data-session-panel-row]>[data-row-part='menu'])_button]:p-0
    [&_:where([data-session-panel-row]>[data-row-part='menu'])_button]:border-0
    [&_:where([data-session-panel-row]>[data-row-part='menu'])_button]:rounded-sm
    [&_:where([data-session-panel-row]>[data-row-part='menu'])_button]:bg-transparent
    [&_:where([data-session-panel-row]>[data-row-part='menu'])_button]:text-muted-foreground
    [&_:where([data-session-panel-row]>[data-row-part='menu'])_button]:cursor-pointer
    [&_:where([data-session-panel-row]>[data-row-part='menu'])_button:focus-visible]:[outline-offset:-2px]
    [@media(hover:hover)]:[&_:where([data-session-panel-row]:hover:is(:has(>button[data-row-part='body']),:has(>[data-row-part='menu']:not(:empty)):not(:has(>[data-row-part='menu']>[data-slot-factory]:only-child:empty))))]:bg-accent
    [@media(hover:hover)]:[&_:where([data-session-panel-row]>[data-row-part='menu'])]:opacity-0
    [@media(hover:hover)]:[&_:where([data-session-panel-row]:hover>[data-row-part='menu'],[data-session-panel-row]:focus-within>[data-row-part='menu'])]:opacity-100!
    [@media(hover:hover)]:[&_:where([data-session-panel-row]>[data-row-part='menu'])_button:hover]:text-foreground
    [&_:where([data-session-panel-row]:has(>[data-row-part='menu']_[aria-expanded='true']))]:bg-accent
    [&_:where([data-session-panel-row]>[data-row-part='menu']:has([aria-expanded='true']))]:opacity-100!
    [&_:where([data-session-panel-row]>[data-row-part='menu'])_button[aria-expanded='true']]:text-foreground
    [&_:where([data-session-panel-row]:has(>button[data-row-part='body']:active))]:[background:var(--secondary)]`,
  dockProbe: `ling-session-panel-dock-probe
    [[data-conversation-content]:not([data-conversation-variant='embedded'])_&]:[--dsh-session-panel-reserve-room:clamp(0px,calc((round(nearest,100cqw,1px)_-_var(--dsh-chat-content-width,0px)_-_var(--dsh-composer-side-clearance,16px)_-_16px_-_var(--panel-clear)_-_var(--panel-edge)_-_var(--panel-min-width))_*_10000000_+_1px),1px)]
    absolute top-0 right-0
    [width:max(calc(var(--dsh-chat-aside-gutter,0px)_-_var(--panel-clear)_-_var(--panel-edge)_-_var(--panel-min-width)_+_1px),var(--dsh-session-panel-reserve-room))]
    max-w-px h-0 invisible pointer-events-none`,
  section: `ling-session-panel-section [.ling-session-panel-panel>&]:[--dsh-composer-height:initial]
    [.ling-session-panel-panel>&]:[--dsh-conversation-viewport-height:initial]
    [.ling-session-panel-panel>&]:[--dsh-chat-end-inset:initial] relative px-0 pt-1 pb-1.5
    [--section-grip-cursor:auto] [--section-grip-opacity:0] [--section-grip-pointer-events:none]
    [--section-trailing-visibility:visible] data-[dragging]:opacity-50 [&[data-drop-target]::after]:absolute
    [&[data-drop-target]::after]:right-1.5 [&[data-drop-target]::after]:left-1.5 [&[data-drop-target]::after]:h-0.5
    [&[data-drop-target]::after]:rounded-xs
    [&[data-drop-target]::after]:[background:var(--primary)]
    [&[data-drop-target]::after]:content-[''] [&[data-drop-target]::after]:pointer-events-none
    [&[data-drop-target='before']::after]:[top:-1px] [&[data-drop-target='after']::after]:[bottom:-2px]
    [&:not(:has(>.ling-session-panel-body>[data-session-panel-activities])):not(:has(>.ling-session-panel-body>[data-slot]>:not([data-slot-item]:empty)))]:hidden
    [&:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]:only-child:empty)]:hidden
    [&:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]:only-child>[data-slot-item]:empty):not(:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]>:not([data-slot-item]:empty)))]:hidden
    [&:nth-child(n+2_of_.ling-session-panel-section:is(:has(>.ling-session-panel-body>[data-session-panel-activities]),:has(>.ling-session-panel-body>[data-slot]>:not([data-slot-item]:empty)):not(:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]:only-child:empty),:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]:only-child>[data-slot-item]:empty):not(:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]>:not([data-slot-item]:empty))))))]:mt-0.5
    [&:nth-child(n+2_of_.ling-session-panel-section:is(:has(>.ling-session-panel-body>[data-session-panel-activities]),:has(>.ling-session-panel-body>[data-slot]>:not([data-slot-item]:empty)):not(:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]:only-child:empty),:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]:only-child>[data-slot-item]:empty):not(:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]>:not([data-slot-item]:empty))))))]:pt-2
    [&:nth-child(n+2_of_.ling-session-panel-section:is(:has(>.ling-session-panel-body>[data-session-panel-activities]),:has(>.ling-session-panel-body>[data-slot]>:not([data-slot-item]:empty)):not(:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]:only-child:empty),:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]:only-child>[data-slot-item]:empty):not(:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]>:not([data-slot-item]:empty))))))]:[border-top:1px_solid_var(--border)]
    [&:nth-child(n+2_of_.ling-session-panel-section:has(>.ling-session-panel-head>.ling-session-panel-grip):is(:has(>.ling-session-panel-body>[data-session-panel-activities]),:has(>.ling-session-panel-body>[data-slot]>:not([data-slot-item]:empty)):not(:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]:only-child:empty),:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]:only-child>[data-slot-item]:empty):not(:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]>:not([data-slot-item]:empty))))))]:[--section-grip-cursor:grab]
    [&:nth-child(n+2_of_.ling-session-panel-section:has(>.ling-session-panel-head>.ling-session-panel-grip):is(:has(>.ling-session-panel-body>[data-session-panel-activities]),:has(>.ling-session-panel-body>[data-slot]>:not([data-slot-item]:empty)):not(:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]:only-child:empty),:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]:only-child>[data-slot-item]:empty):not(:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]>:not([data-slot-item]:empty))))))]:[--section-grip-opacity:1]
    [&:nth-child(n+2_of_.ling-session-panel-section:has(>.ling-session-panel-head>.ling-session-panel-grip):is(:has(>.ling-session-panel-body>[data-session-panel-activities]),:has(>.ling-session-panel-body>[data-slot]>:not([data-slot-item]:empty)):not(:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]:only-child:empty),:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]:only-child>[data-slot-item]:empty):not(:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]>:not([data-slot-item]:empty))))))]:[--section-grip-pointer-events:auto]
    [&:nth-child(n+2_of_.ling-session-panel-section:has(>.ling-session-panel-head>.ling-session-panel-grip):is(:has(>.ling-session-panel-body>[data-session-panel-activities]),:has(>.ling-session-panel-body>[data-slot]>:not([data-slot-item]:empty)):not(:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]:only-child:empty),:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]:only-child>[data-slot-item]:empty):not(:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]>:not([data-slot-item]:empty))))))]:[--section-trailing-visibility:hidden]
    [&:nth-last-child(n+2_of_.ling-session-panel-section:has(>.ling-session-panel-head>.ling-session-panel-grip):is(:has(>.ling-session-panel-body>[data-session-panel-activities]),:has(>.ling-session-panel-body>[data-slot]>:not([data-slot-item]:empty)):not(:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]:only-child:empty),:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]:only-child>[data-slot-item]:empty):not(:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]>:not([data-slot-item]:empty))))))]:[--section-grip-cursor:grab]
    [&:nth-last-child(n+2_of_.ling-session-panel-section:has(>.ling-session-panel-head>.ling-session-panel-grip):is(:has(>.ling-session-panel-body>[data-session-panel-activities]),:has(>.ling-session-panel-body>[data-slot]>:not([data-slot-item]:empty)):not(:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]:only-child:empty),:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]:only-child>[data-slot-item]:empty):not(:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]>:not([data-slot-item]:empty))))))]:[--section-grip-opacity:1]
    [&:nth-last-child(n+2_of_.ling-session-panel-section:has(>.ling-session-panel-head>.ling-session-panel-grip):is(:has(>.ling-session-panel-body>[data-session-panel-activities]),:has(>.ling-session-panel-body>[data-slot]>:not([data-slot-item]:empty)):not(:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]:only-child:empty),:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]:only-child>[data-slot-item]:empty):not(:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]>:not([data-slot-item]:empty))))))]:[--section-grip-pointer-events:auto]
    [&:nth-last-child(n+2_of_.ling-session-panel-section:has(>.ling-session-panel-head>.ling-session-panel-grip):is(:has(>.ling-session-panel-body>[data-session-panel-activities]),:has(>.ling-session-panel-body>[data-slot]>:not([data-slot-item]:empty)):not(:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]:only-child:empty),:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]:only-child>[data-slot-item]:empty):not(:has(>.ling-session-panel-body>[data-slot]>*>[data-slot]>:not([data-slot-item]:empty))))))]:[--section-trailing-visibility:hidden]`,
  body: 'ling-session-panel-body [.ling-session-panel-section[data-section-collapsed]>&]:hidden',
  dragPreview: 'rounded-sm [background:var(--background)]',
  head: `ling-session-panel-head relative flex items-center gap-1.5 min-h-6 px-1.5 py-0
    rounded-sm [--section-fold-opacity:0]
    [&:has(>.ling-session-panel-title-heading>.ling-session-panel-head-toggle:focus-visible)]:[outline:3px_solid_var(--ring,var(--primary))]
    [&:has(>.ling-session-panel-title-heading>.ling-session-panel-head-toggle:focus-visible)]:[outline-offset:-2px]
    [&:has(>.ling-session-panel-title-heading>.ling-session-panel-head-toggle:focus-visible)]:[--section-fold-opacity:1]
    [@media(hover:hover)]:[&:hover:not(:has(>.ling-session-panel-grip:hover)):not(:has(>.ling-session-panel-actions_:where(button,a,[role='button']):hover))]:[--section-fold-opacity:1]`,
  titleHeading: 'ling-session-panel-title-heading flex [flex:0_1_auto] items-center min-w-0 m-0',
  headToggle: `ling-session-panel-head-toggle inline-flex items-center min-w-0 max-w-full m-0 p-0 text-start
    [&::after]:absolute [&::after]:inset-0 [&::after]:[border-radius:inherit] [&::after]:content-['']`,
  headFoldIcon: `inline-flex flex-none items-center justify-center w-4 h-4 text-muted-foreground
    [opacity:var(--section-fold-opacity)] pointer-events-none
    [.ling-session-panel-section[data-section-collapsed]>.ling-session-panel-head>&]:opacity-100`,
  badges: 'inline-flex flex-none items-center gap-1',
  badge: `inline-flex items-center justify-center box-border min-w-4 h-4 px-[5px] py-0 rounded-full 
    text-xs font-medium tabular-nums leading-4`,
  badgeTotal: 'bg-accent text-muted-foreground',
  srOnly: 'absolute w-px h-px p-0 [margin:-1px] overflow-hidden [clip-path:inset(50%)] whitespace-nowrap border-0',
  title: `min-w-0 overflow-hidden text-muted-foreground text-xs font-normal font-sans font-medium text-ellipsis
    whitespace-nowrap`,
  actions: `ling-session-panel-actions inline-flex [flex:1_1000_0] items-center justify-end gap-0.5 min-w-0 overflow-hidden
    [&_:where(button,a,[role='button'])]:relative [&_:where(button,a,[role='button'])]:z-1
    [&:has(>[data-slot]:empty)]:hidden
    [.ling-session-panel-section[data-dragging]>.ling-session-panel-head>&]:invisible
    [@media(hover:hover)]:[.ling-session-panel-head:hover:has(>.ling-session-panel-grip)>&]:[visibility:var(--section-trailing-visibility)]`,
  grip: `ling-session-panel-grip absolute top-0 right-0.5 z-1 inline-flex items-center justify-center w-6 h-6
    rounded-sm text-muted-foreground opacity-0
    [cursor:var(--section-grip-cursor)] [pointer-events:var(--section-grip-pointer-events)]
    [.ling-session-panel-section[data-dragging]_&]:opacity-100
    [@media(hover:hover)]:[.ling-session-panel-head:hover>&]:[opacity:var(--section-grip-opacity)]
    hover:text-foreground`,
  fold: `relative flex items-center gap-2 box-border min-w-0 min-h-7 px-1.5 py-0 rounded-sm
    text-foreground text-sm font-normal font-sans [&>:where([data-row-part='body'])]:flex
    [&>:where([data-row-part='body'])]:flex-auto [&>:where([data-row-part='body'])]:items-center
    [&>:where([data-row-part='body'])]:gap-2 [&>:where([data-row-part='body'])]:min-w-0
    [&>:where([data-row-part='body'])]:h-7 [&>:where(button[data-row-part='body'])]:m-0
    [&>:where(button[data-row-part='body'])]:p-0 [&>:where(button[data-row-part='body'])]:border-0
    [&>:where(button[data-row-part='body'])]:text-inherit [&>:where(button[data-row-part='body'])]:bg-transparent
    [&>:where(button[data-row-part='body'])]:[font:inherit] [&>:where(button[data-row-part='body'])]:text-start
    [&>:where(button[data-row-part='body'])]:cursor-pointer
    [&>:where(button[data-row-part='body'])::after]:absolute
    [&>:where(button[data-row-part='body'])::after]:inset-0
    [&>:where(button[data-row-part='body'])::after]:[border-radius:inherit]
    [&>:where(button[data-row-part='body'])::after]:content-['']
    [&>:where(button[data-row-part='body']:focus-visible)]:outline-none
    [&:where(:has(>button[data-row-part='body']:focus-visible))]:[outline:3px_solid_var(--ring,var(--primary))]
    [&:where(:has(>button[data-row-part='body']:focus-visible))]:[outline-offset:-2px]
    [&_:where([data-row-part='icon'])]:inline-flex [&_:where([data-row-part='icon'])]:flex-none
    [&_:where([data-row-part='icon'])]:items-center [&_:where([data-row-part='icon'])]:justify-center
    [&_:where([data-row-part='icon'])]:w-4 [&_:where([data-row-part='icon'])]:h-4
    [&_:where([data-row-part='content'])]:flex-auto [&_:where([data-row-part='content'])]:min-w-0
    [&_:where([data-row-part='content'])]:overflow-hidden [&_:where([data-row-part='content'])]:text-ellipsis
    [&_:where([data-row-part='content'])]:whitespace-nowrap [@media(hover:hover)]:[&:where(:hover)]:bg-accent
    [&:where(:has(>button[data-row-part='body']:active))]:[background:var(--secondary)]
    text-muted-foreground text-xs font-normal font-sans tabular-nums
    [&_:where([data-row-part='icon'])_svg]:w-3.5 [&_:where([data-row-part='icon'])_svg]:h-3.5
    [&:where(:has(>button:focus-visible))]:text-muted-foreground
    [@media(hover:hover)]:[&:where(:hover)]:text-muted-foreground`,
}

export default styles
