/** Menu search input with a leading magnifier and an optional clear button. */
import type { ComponentPropsWithoutRef, Ref } from 'react'
import { useCallback, type MouseEvent, type ChangeEvent } from 'react'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from './components/ui/input-group.tsx'
import { IconCloseFillRegular, IconSearchOutlineRegular } from './icons/index.tsx'

/**
 * Render a controlled search input.
 * @param props - localized labels, input value and attributes, and optional clear button.
 * @returns the search control with refs to its wrapper and native input.
 */
export function SearchField({ inputRef, rootRef, className, placeholder, value, onChange, clearLabel, onClear, ...input }: {
  inputRef?: Ref<HTMLInputElement>
  rootRef?: Ref<HTMLDivElement>
  className?: string | undefined
  placeholder: string
  value: string
  onChange: (value: string) => void
  clearLabel?: string | undefined
  onClear: () => void
} & Pick<ComponentPropsWithoutRef<'input'>, 'aria-label' | 'role'>) {
  const change = useCallback((event: ChangeEvent<HTMLInputElement>) => { onChange(event.currentTarget.value) }, [onChange])
  const clear = useCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation()
    onClear()
  }, [onClear])
  return (
    <InputGroup ref={rootRef} data-search-field="" className={className}>
      <InputGroupInput {...input} ref={inputRef} type="text" placeholder={placeholder} value={value} onChange={change} />
      <InputGroupAddon><IconSearchOutlineRegular /></InputGroupAddon>
      {clearLabel !== undefined && (
        <InputGroupAddon align="inline-end">
          <InputGroupButton size="icon-xs" aria-label={clearLabel} onClick={clear}><IconCloseFillRegular /></InputGroupButton>
        </InputGroupAddon>
      )}
    </InputGroup>
  )
}
