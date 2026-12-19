/** Multi-line inline editor backed by standard shadcn/ui Textarea. */

import { useCallback, useLayoutEffect, useRef, type ChangeEvent, type KeyboardEvent } from 'react'
import { Textarea } from './components/ui/textarea.tsx'
import { cn } from './lib/utils.ts'

/**
 * Render an autofocused textarea that grows with its text up to six lines, then scrolls.
 * Enter saves, Shift+Enter breaks the line, Enter during IME composition does nothing,
 * and Escape cancels.
 */
export function InlineEditor({ value, label, onChange, onSave, onCancel, className }: {
  value: string
  label: string
  onChange: (value: string) => void
  onSave: () => void
  onCancel: () => void
  className?: string
}) {
  const ref = useRef<HTMLTextAreaElement>(null)

  useLayoutEffect(() => {
    const node = ref.current as HTMLTextAreaElement
    const fit = (): void => {
      node.style.height = 'auto'
      node.style.height = `${node.scrollHeight + node.offsetHeight - node.clientHeight}px`
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(node)
    return () => { observer.disconnect() }
  }, [value])

  const handleChange = useCallback((event: ChangeEvent<HTMLTextAreaElement>) => {
    onChange(event.currentTarget.value)
  }, [onChange])

  const onKeyDown = useCallback((event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key === 'Escape') {
      onCancel()
      return
    }
    const composing = event.nativeEvent.isComposing || Reflect.get(event.nativeEvent, 'keyCode') === 229
    if (event.key !== 'Enter' || event.shiftKey || composing) return
    event.preventDefault()
    onSave()
  }, [onCancel, onSave])

  return (
    <Textarea
      ref={ref}
      autoFocus
      rows={1}
      className={cn(
        'min-h-0 max-h-[calc(6*1.5em+16px)] resize-none overflow-y-auto px-2.5 py-1.5 text-sm leading-[1.5]',
        className,
      )}
      aria-label={label}
      value={value}
      onChange={handleChange}
      onKeyDown={onKeyDown}
    />
  )
}
