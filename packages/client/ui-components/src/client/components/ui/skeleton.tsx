import { pulseMotion } from '../../loopMotion.ts'
import { cn } from "../../lib/utils.ts"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      ref={pulseMotion}
      data-slot="skeleton"
      className={cn("rounded-md bg-accent", className)}
      {...props}
    />
  )
}

export { Skeleton }
