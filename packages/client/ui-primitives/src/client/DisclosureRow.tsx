import { Collapsible, CollapsibleContent, CollapsibleTrigger } from './components/ui/collapsible.tsx'
import { Button } from './components/ui/button.tsx'
import { memo, type MouseEvent, type ReactNode } from 'react'
import { MotionConfig, motion } from 'motion/react'
import { IconChevronDownOutlineRegular, IconChevronUpOutlineRegular } from './icons/index.tsx'
import { TextShimmer } from './TextShimmer.tsx'
import { cn } from './lib/utils.ts'

function stopLeadingClick(event: MouseEvent<HTMLButtonElement>) { event.stopPropagation() }

const EASE_OUT = [0.23, 1, 0.32, 1] as const

/** Shared 24px process row styled with Kokonut UI AI Tool Calls rail & reveal motion. */
export interface DisclosureRowProps {
  icon: ReactNode
  title: string
  open: boolean
  expandable: boolean
  onToggle: () => void
  /** Animate the complete header while its owning operation is running. */
  running?: boolean | undefined
  /** Makes the title row the disclosure target; with an accessory, it shrinks to its content width. */
  expandOnRowClick?: boolean | undefined
  /** Replaces the collapsed icon with a chevron while the row is hovered. */
  previewChevron?: boolean | undefined
  /** Keeps `collapsedContent` inline while open. */
  keepContentWhenOpen?: boolean | undefined
  collapsedContent?: ReactNode
  /** Independent action beside the title, outside the disclosure target and shimmer. */
  headerAccessory?: ReactNode
  children?: ReactNode
  className?: string | undefined
  rowClassName?: string | undefined
  /** Sizing class for the header text area, beside the leading icon. */
  contentClassName?: string | undefined
  /** Layout class shared by the header text and its decorative copy. */
  contentLayoutClassName?: string | undefined
  leadingClassName?: string | undefined
  chevronClassName?: string | undefined
  titleClassName?: string | undefined
}

/**
 * Render one disclosure header and its controlled expanded content.
 * An open row that is not expandable keeps its icon in place of the chevron and offers no toggle.
 */
export const DisclosureRow = memo(function DisclosureRow({
  icon,
  title,
  open,
  expandable,
  onToggle,
  running = false,
  expandOnRowClick = false,
  previewChevron = expandable,
  keepContentWhenOpen = false,
  collapsedContent,
  headerAccessory,
  children,
  className,
  rowClassName,
  contentClassName,
  contentLayoutClassName,
  leadingClassName,
  chevronClassName,
  titleClassName,
}: DisclosureRowProps) {
  const rowExpands = expandable && expandOnRowClick
  const collapsedLeading = previewChevron
    ? (
      <>
        <span className="inline-flex items-center justify-center transition-opacity duration-150 group-hover/row:opacity-0">
          {icon}
        </span>
        <IconChevronDownOutlineRegular
          className={cn(
            'chevronHover absolute opacity-0 transition-opacity duration-150 group-hover/row:opacity-100',
            chevronClassName,
          )}
        />
      </>
    )
    : icon
  const leading = open && expandable
    ? <IconChevronUpOutlineRegular className={chevronClassName} />
    : collapsedLeading

  return (
    <MotionConfig reducedMotion="user">
      <Collapsible open={open} onOpenChange={onToggle} className={cn('min-w-0', className)} data-open={open || undefined}>
        <div
          className="flex min-h-6 items-center gap-1.5"
          data-disclosure-header=""
          data-has-accessory={!!headerAccessory || undefined}
        >
          <div
            className={cn(
              'group/row inline-flex min-h-6 min-w-0 items-center gap-1.5 rounded-md text-[length:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))] leading-normal text-muted-foreground transition-colors hover:text-muted-foreground',
              !headerAccessory && 'w-full',
              rowExpands && 'relative select-none',
              rowClassName,
            )}
            data-disclosure-row=""
            data-expandable={rowExpands || undefined}
          >
            {rowExpands && (
              <CollapsibleTrigger asChild>
                <Button variant="ghost" type="button" aria-label={title}
                  className="absolute inset-0 h-full w-full cursor-pointer p-0" />
              </CollapsibleTrigger>
            )}
            {expandable && !rowExpands ? (
              <CollapsibleTrigger asChild>
                <Button variant="ghost" size="icon-xs"
                  type="button"
                  className={cn(
                    'relative inline-flex size-4 [&_svg]:size-3.5 shrink-0 cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-inherit',
                    leadingClassName,
                  )}
                  aria-label={title}
                  aria-expanded={open}
                  onClick={stopLeadingClick}
                >
                  {leading}
                </Button>
              </CollapsibleTrigger>
            ) : (
              <span
                className={cn(
                  'relative inline-flex size-4 [&_svg]:size-3.5 shrink-0 items-center justify-center text-inherit',
                  rowExpands && 'pointer-events-none',
                  leadingClassName,
                )}
              >
                {leading}
              </span>
            )}
            <TextShimmer
              active={running}
              className={cn('min-w-0 flex-1', rowExpands && 'relative pointer-events-none [&_a]:pointer-events-auto [&_button]:pointer-events-auto', contentClassName)}
              contentClassName={cn('flex min-w-0 items-center gap-1.5', contentLayoutClassName)}
            >
              <TextShimmer className={cn('shrink-0 font-medium text-inherit', titleClassName)}>{title}</TextShimmer>
              {(keepContentWhenOpen || !open) && collapsedContent}
            </TextShimmer>
          </div>
          {headerAccessory}
        </div>
        {open && children != null && (
          <CollapsibleContent asChild>
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className="overflow-hidden"
            >
              <div className="ml-[7.5px] mt-1 border-l border-border/70 pl-4">
                {children}
              </div>
            </motion.div>
          </CollapsibleContent>
        )}
      </Collapsible>
    </MotionConfig>
  )
})
