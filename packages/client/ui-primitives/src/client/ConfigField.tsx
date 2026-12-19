/** Controlled configuration input shared by generated and custom forms. */
import { Button as UiButton } from './components/ui/button.tsx'
import { Input as UiInput } from './components/ui/input.tsx'
import { Textarea as UiTextarea } from './components/ui/textarea.tsx'
import { NativeSelect, NativeSelectOption } from './components/ui/native-select.tsx'
import { useCallback, useId } from 'react'

import { Field, FieldLabel, FieldError } from './components/ui/field.tsx'

/** Field state and localized controls supplied by the owning form. */
export interface ConfigFieldProps {
  /** Display label from the owning plugin. */
  label: string
  /** Editable text; containers may use JSON. */
  value: string
  /** Hide the input text and disable browser password autofill. */
  secret: boolean
  /** Finite choices; an empty list uses a text control. */
  choices: readonly string[]
  /** Whether the field is currently read-only. */
  disabled: boolean
  /** Whether the field has a user override. */
  overridden: boolean
  /** Whether the draft fails validation. */
  invalid: boolean
  /** Localized reset, inherited-value choice, and validation text. */
  labels: { reset: string; inherited: string; invalid: string }
  /** Stage a new text value. */
  onChange: (value: string) => void
  /** Stage removal of the user override. */
  onReset: () => void
}

/** Render a field without owning its schema, draft, or persistence.
 * @param props Controlled field state and actions.
 * @returns A labelled input with reset and validation feedback.
 */
export function ConfigField(props: ConfigFieldProps) {
  const id = useId()
  const handleNativeSelectChange = useCallback<NonNullable<React.ComponentProps<typeof NativeSelect>['onChange']>>((event) => { if (event.target.value === '') props.onReset(); else props.onChange(event.target.value) }, [props])
  const inputHandlers = {
    onChange: (event) => { props.onChange(event.target.value) },
  } satisfies React.ComponentProps<typeof UiInput>
  const textareaHandlers = {
    onChange: (event) => { props.onChange(event.target.value) },
  } satisfies React.ComponentProps<typeof UiTextarea>
  return <Field className="flex flex-col gap-1.5 py-3 border-0 border-solid [&+&]:border-t [&+&]:border-t-border">
    <div className="flex items-center justify-between gap-2">
      <FieldLabel htmlFor={id}>{props.label}</FieldLabel>
      {props.overridden ? <UiButton variant="ghost" size="sm" type="button" disabled={props.disabled} onClick={props.onReset}>{props.labels.reset}</UiButton> : null}
    </div>
    {props.choices.length > 0
      ? <NativeSelect id={id} value={props.value} disabled={props.disabled} aria-invalid={props.invalid}
        onChange={handleNativeSelectChange}>
        <NativeSelectOption value="">{props.labels.inherited}</NativeSelectOption>
        {props.choices.map(choice => <NativeSelectOption key={choice} value={choice}>{choice}</NativeSelectOption>)}
      </NativeSelect>
      : props.secret
        ? <UiInput id={id} type="password" autoComplete="new-password" value={props.value} disabled={props.disabled}
          aria-invalid={props.invalid} {...inputHandlers} />
        : <UiTextarea id={id} value={props.value} disabled={props.disabled} aria-invalid={props.invalid}
          rows={Math.min(8, Math.max(1, props.value.split('\n').length))} {...textareaHandlers} />}
    {props.invalid ? <FieldError role="status">{props.labels.invalid}</FieldError> : null}
  </Field>
}
