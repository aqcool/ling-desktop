/** Tailwind utilities for DesktopOnboarding. */
const styles = {
  page: `ling-desktop-onboarding-page [--page-padding:clamp(40px,8.333vw,120px)] relative w-full h-full min-h-[480px]
    text-foreground overflow-hidden animate-in
    [&:lang(en)_:is(.ling-desktop-onboarding-hero-description,.ling-desktop-onboarding-subtitle,.ling-desktop-onboarding-card-title,.ling-desktop-onboarding-card-description)]:[font-family:var(--font-sans)]
    [&_button]:[transition:background-color_120ms_ease,color_120ms_ease,opacity_120ms_ease]
    [@media(max-width:1100px)]:[--page-padding:40px] [@media(max-height:560px)]:overflow-auto
    motion-reduce:[&_button]:transition-none`,
  blurred: '[filter:none]',
  loading: 'grid place-items-center h-full text-muted-foreground',
  content: `absolute top-1/2 left-1/2 [width:min(calc(100%_-_2_*_var(--page-padding)),1200px)]
    [transform:translate(-50%,-50%)]`,
  copy: `[&_h1]:m-0 [&_h1]:text-3xl [&_h1]:leading-[48px] [&_h1]:font-light [&_h1]:outline-none
    [html[data-platform='darwin']_&_h1]:[-webkit-app-region:initial]
    [.ling-desktop-onboarding-page:lang(en)_&_h1]:[font-family:var(--font-sans)]
    [.ling-desktop-onboarding-page:lang(en)_&_h1]:font-light [.ling-desktop-onboarding-welcome_&]:absolute
    [.ling-desktop-onboarding-welcome_&]:top-1/2
    [.ling-desktop-onboarding-welcome_&]:[left:clamp(64px,calc(41.667vw_-_300px),200px)]
    [.ling-desktop-onboarding-welcome_&]:w-[520px]
    [.ling-desktop-onboarding-welcome_&]:[transform:translateY(-50%)] [.ling-desktop-onboarding-welcome_&]:z-1
    [.ling-desktop-onboarding-credit_&]:max-w-[400px] [.ling-desktop-onboarding-purpose_&]:text-center
    [.ling-desktop-onboarding-process_&]:text-center [.ling-desktop-onboarding-purpose_&_h1]:text-3xl
    [.ling-desktop-onboarding-purpose_&_h1]:leading-[39px] [.ling-desktop-onboarding-process_&_h1]:text-3xl
    [.ling-desktop-onboarding-process_&_h1]:leading-[39px]
    [@media(max-height:760px)]:[.ling-desktop-onboarding-purpose_&_h1]:text-3xl
    [@media(max-height:760px)]:[.ling-desktop-onboarding-purpose_&_h1]:leading-[39px]
    [@media(max-height:760px)]:[.ling-desktop-onboarding-process_&_h1]:text-3xl
    [@media(max-height:760px)]:[.ling-desktop-onboarding-process_&_h1]:leading-[39px]
    [@media(max-width:1100px)]:[&_h1]:text-3xl [@media(max-width:1100px)]:[&_h1]:leading-10
    [@media(max-width:1100px)]:[.ling-desktop-onboarding-welcome_&_h1]:text-3xl
    [@media(max-width:1100px)]:[.ling-desktop-onboarding-welcome_&_h1]:leading-[48px]`,
  brand: `[font-family:var(--font-sans)] [font-size:inherit] font-medium not-italic whitespace-nowrap
    [.ling-desktop-onboarding-purpose_&]:leading-[0]`,
  heroDescription: `ling-desktop-onboarding-hero-description mx-0 mt-6 mb-0 text-base leading-7 font-light
    text-muted-foreground [@media(max-width:1100px)]:text-base
    [@media(max-width:1100px)]:leading-7`,
  welcome: 'ling-desktop-onboarding-welcome max-w-[2200px] w-full h-full',
  start: 'flex w-[240px] mx-0 mt-15 mb-0',
  welcomeIllustration: `absolute [left:min(calc(41.667vw_+_112.5px),712.5px)] [top:clamp(32px,calc(31.608vh_-_157.65px),133.145px)]
    w-[1247px] h-[822px] pointer-events-none [@media(max-width:1200px)]:[left:calc(73.333vw_-_267.5px)]
    [@media(min-height:920px)]:[top:calc(50%_-_326.855px)]`,
  welcomeArtwork: 'absolute [left:-67px] [top:-40px] w-[1331px] h-auto',
  illustration: '[&_img]:block [&_img]:w-full [&_img]:h-auto',
  credit: `ling-desktop-onboarding-credit grid [grid-template-columns:minmax(0,594px)_minmax(0,400px)] justify-center
    items-center [gap:clamp(32px,calc((100vw_-_994px)_/_3),164px)] max-w-[1196px]
    [transform:translate(-50%,calc(-50%_-_5px))]`,
  creditIllustration: 'w-full h-auto [aspect-ratio:594_/_509] object-contain',
  creditActions: `ling-desktop-onboarding-credit-actions flex gap-6 mt-15 [&>button]:flex-1 [&>button]:max-w-[160px]
    [@media(max-height:760px)]:mt-8`,
  laterAction: `[.ling-desktop-onboarding-credit-actions_&]:[background:var(--background)]
    [@media(hover:hover)]:[.ling-desktop-onboarding-credit-actions_&:hover:not(:disabled)]:[background:linear-gradient(var(--accent),var(--accent)),var(--background)]`,
  purpose: `ling-desktop-onboarding-purpose flex flex-col items-center gap-12 [top:calc(50%_-_188.5px)]
    [transform:translateX(-50%)] max-w-[843px] [@media(max-height:760px)]:[top:calc(50%_-_180px)]`,
  process: `ling-desktop-onboarding-process flex flex-col items-center gap-12 [top:calc(50%_-_188.5px)]
    [transform:translateX(-50%)] max-w-[1130px] [@media(max-height:760px)]:[top:calc(50%_-_180px)]`,
  subtitle: `ling-desktop-onboarding-subtitle mx-0 mt-4 mb-0 text-base leading-5.5 font-light
    text-muted-foreground [@media(max-height:760px)]:mt-4
    [@media(max-height:760px)]:leading-5`,
  purposeCards: 'grid w-full gap-4 items-stretch [grid-template-columns:repeat(2,minmax(0,1fr))] gap-[17px]',
  processCards: `grid w-full gap-4 items-stretch [grid-template-columns:repeat(3,minmax(0,1fr))] min-h-[225px] py-[1.5px]
    box-border [@media(max-height:760px)]:min-h-0 [@media(max-height:760px)]:py-0`,
  card: `ling-desktop-onboarding-card [-webkit-app-region:no-drag] relative flex flex-col items-start
    min-w-0 rounded-xl border border-border bg-card p-6 text-left text-card-foreground shadow-sm
    focus-visible:ring-[3px] focus-visible:ring-ring/50 hover:bg-accent`,
  selected: '[&::before]:opacity-0 [&::after]:opacity-100 [@media(hover:hover)]:[&:hover::after]:opacity-100',
  officeCard: '',
  cardTop: 'flex items-center justify-between gap-3 w-full h-10 mb-3',
  cardCheckbox: 'static after:absolute after:inset-0 after:z-1 after:cursor-pointer',
  fileIcons: `flex items-center [gap:clamp(2px,0.56vw,8px)] [&>svg]:flex-none [&>svg]:[transform-origin:left_center]
    [@media(max-width:1100px)]:gap-[3px] motion-reduce:[&>svg]:animate-none`,
  iconsEntering: `[&>svg]:animate-in
    [&>svg:nth-child(2)]:[animation-delay:30ms] [&>svg:nth-child(3)]:[animation-delay:50ms]
    [&>svg:nth-child(4)]:[animation-delay:62ms] [&>svg:nth-child(5)]:[animation-delay:70ms]`,
  cardTitle: 'ling-desktop-onboarding-card-title text-xl leading-7 font-normal',
  cardDescription: `ling-desktop-onboarding-card-description mt-2 text-base leading-5 font-light
    text-muted-foreground`,
  processIcon: 'flex items-center justify-center w-10 h-10 mb-3',
  primaryAction: `absolute top-full w-full min-h-11 flex justify-center mt-25 [&>button]:[width:min(240px,100%)]
    [&>button[aria-disabled='true']]:cursor-wait [@media(max-height:760px)]:mt-10`,
  navigation: `pointer-events-none absolute [bottom:clamp(24px,7.61vh,70px)] left-1/2
    [width:min(calc(100%_-_2_*_var(--page-padding)),1200px)] [transform:translateX(-50%)] flex justify-between
    [&_button]:pointer-events-auto [&_button]:flex [&_button]:items-center [&_button]:gap-5 [&_button]:p-0
    [&_button]:border-0 [&_button]:bg-transparent [&_button]:text-muted-foreground
    [&_button]:[font:inherit] [&_button]:text-base [&_button]:font-light [&_button]:leading-8
    [&_button]:cursor-pointer
    [&_button:focus-visible]:[outline:2px_solid_var(--ring,var(--primary))]
    [&_button:focus-visible]:outline-offset-5 [@media(hover:hover)]:[&_button:hover:not(:disabled)]:text-foreground
    [.ling-desktop-onboarding-page:lang(en)_&_button]:[font-family:var(--font-sans)]`,
  backIcon: 'w-[17px] h-3.5 flex-none bg-current [mask-size:contain] [mask-repeat:no-repeat] [mask-position:center]',
  status: 'absolute left-1/2 bottom-3 [transform:translateX(-50%)] text-sm leading-5.5',
  confirmation: `px-6 pt-5.5 pb-0 text-foreground [&_h2]:m-0 [&_h2]:text-base [&_h2]:leading-6 [&_h2]:font-medium
    [&_p]:m-0 [&_p]:text-sm [&_p]:leading-5.5`,
  confirmationHeading: 'flex items-center justify-between gap-2 mb-3',
  confirmationClose: 'flex items-center justify-center flex-none w-7 h-7',
  confirmationActions: 'flex justify-end gap-2 mt-5',
  dialogButton: '[font-family:var(--font-sans)]',
  action: `[.ling-desktop-onboarding-page_&]:h-11 [.ling-desktop-onboarding-page_&]:px-6
    [.ling-desktop-onboarding-page_&]:py-0 [.ling-desktop-onboarding-page_&]:[font-family:var(--font-sans)]`,
}

export default styles
