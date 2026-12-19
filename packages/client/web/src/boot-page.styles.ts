/** Tailwind utilities for boot-page. */
const styles = {
  boot: `[--dsh-boot-label-primary:#0f1115] [--dsh-boot-label-secondary:#61666b] [--dsh-boot-label-tertiary:#81858c]
    [--dsh-boot-border:rgb(0_0_0_/_10%)] [--dsh-boot-brand:#0f1115] h-full grid place-items-center
    [background:var(--background,var(--dsh-boot-bg,Canvas))]
    [body[data-ds-dark-theme]_&]:[--dsh-boot-label-primary:#f9fafb]
    [body[data-ds-dark-theme]_&]:[--dsh-boot-label-secondary:#cfd3d6]
    [body[data-ds-dark-theme]_&]:[--dsh-boot-label-tertiary:#adb2b8]
    [body[data-ds-dark-theme]_&]:[--dsh-boot-border:rgb(255_255_255_/_12%)]
    [body[data-ds-dark-theme]_&]:[--dsh-boot-brand:#f9fafb]`,
  card: 'flex flex-col items-center gap-4',
  wordmark: `text-base leading-6 font-semibold [letter-spacing:0.08em]
    text-[color:var(--foreground,var(--dsh-boot-label-primary))]`,
  hint: 'text-xs leading-4.5 text-[color:var(--muted-foreground,var(--dsh-boot-label-tertiary))]',
  spinner: `relative w-5 h-5 rounded-full 
    [border:2px_solid_var(--border,var(--dsh-boot-border))]
    [&::after]:content-[''] [&::after]:absolute [&::after]:[inset:-2px] [&::after]:rounded-full
    
    [&::after]:[background:conic-gradient(var(--primary,var(--dsh-boot-brand))_var(--dsh-boot-arc,72deg),transparent_0)]
    [&::after]:[-webkit-mask:radial-gradient(farthest-side,transparent_calc(100%_-_2px),#000_0)]
    [&::after]:[mask:radial-gradient(farthest-side,transparent_calc(100%_-_2px),#000_0)]`,
  failed: 'max-w-[480px] flex flex-col gap-2',
  failedTitle: `text-sm leading-5.5 font-semibold
    text-[color:var(--foreground,var(--dsh-boot-label-primary))]`,
  failedItem: `[font-family:var(--font-mono,'SF_Mono','JetBrains_Mono','Fira_Code',Consolas,'Liberation_Mono',Menlo,Courier,'PingFang_SC','Microsoft_YaHei')]
    text-xs leading-4.5 text-[color:var(--muted-foreground,var(--dsh-boot-label-secondary))]
    whitespace-pre-wrap`,
}

export default styles
