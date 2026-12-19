/** The login document supplies the compiled utilities before the pairing script runs. */
import { requestButton, cancelButton } from '../login-controls.generated.ts'

const muted = 'text-current/75'

export const pairingStyles = {
  pairing: 'flex min-w-0 flex-col gap-3 text-sm',
  panel: 'group flex flex-col gap-3',
  title: 'text-sm font-medium',
  hint: muted,
  countdown: `${muted} col-start-2 flex-none whitespace-nowrap tabular-nums`,
  message: `min-w-0 wrap-anywhere [&:is([role=alert],.group[data-state=denied]_*,.group[data-state=expired]_*)]:col-span-full
    [&:is([role=alert],.group[data-state=denied]_*,.group[data-state=expired]_*)]:rounded-xl
    [&:is([role=alert],.group[data-state=denied]_*,.group[data-state=expired]_*)]:p-3
    [&[role=alert]]:bg-red-500/10 group-data-[state=denied]:bg-amber-500/10 group-data-[state=expired]:bg-amber-500/10`,
  code: 'py-2 text-center font-mono text-2xl font-medium tracking-[3px] wrap-anywhere',
  feedback: 'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2',
  requestButton,
  cancelButton,
}
