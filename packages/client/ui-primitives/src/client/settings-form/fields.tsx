/**
 * The controls of a settings form. Each renders one field's label, its staged
 * text, whether saving would leave an override, and — when one stands — the
 * reset that stages a clear back to the composition layer. Nothing here
 * writes: a control reports what the user typed, and the form's save is the
 * single point where a draft becomes a document mutation.
 */

import { Button as UiButton } from '../components/ui/button.tsx'
import { useCallback, useState, type ChangeEvent, type ReactNode } from 'react'
import { Input as ShadcnInput } from '../components/ui/input.tsx'
import { Label as ShadcnLabel } from '../components/ui/label.tsx'
import { IconInfoOutlineRegular } from '../icons/index.tsx'
import { Tag } from '../Tag.tsx'

/** What every settings field control needs regardless of its value type. */
export interface SettingsFieldProps {
  /** Stable id associating the label with its control. */
  id: string
  /** Visible label. */
  label: string
  /** One-line explanation rendered under the control. */
  hint: string
  /** Draft text this control renders. */
  text: string
  /** True when saving would leave a user-layer entry for this field. */
  overridden: boolean
  /** True when the draft is not a value this field accepts. */
  invalid: boolean
  /** Copy for the overridden badge. */
  overriddenLabel: string
  /** Copy for the reset control. */
  resetLabel: string
  /** Copy shown in place of the hint while the draft is invalid. */
  invalidLabel: string
  /** Disables every control (read-only document, or an unavailable namespace). */
  disabled: boolean
  /** Stage draft text. */
  onEdit: (text: string) => void
  /** Stage a clear so the field re-inherits the composition layer. */
  onReset: () => void
}

function useFieldChange(onEdit: SettingsFieldProps['onEdit']) {
  return useCallback((event: ChangeEvent<HTMLInputElement>) => {
    onEdit(event.currentTarget.value)
  }, [onEdit])
}

/**
 * A staged value field. `numeric` only hints the keypad: which drafts a field
 * accepts is decided by its spec, so the control never silently rewrites what
 * the user typed.
 * @param props - the field's copy, its staged text, and the edit actions.
 * @returns the labelled control.
 */
export function SettingsValueField(props: Omit<SettingsFieldProps, 'hint'> & {
  /** Optional explanation shown below the input. */
  hint?: string
  /** Rules disclosed by the information button beside the label. */
  help?: { label: string; content: ReactNode }
  /** Hints a numeric keypad without narrowing what the control accepts. */
  numeric?: boolean
  /** Placeholder shown while the draft is empty. */
  placeholder?: string
}) {
  const handleChange = useFieldChange(props.onEdit)
  const [helpOpen, setHelpOpen] = useState(false)
  const helpId = `${props.id}-help`
  const messageId = `${props.id}-message`
  const hasMessage = props.invalid || Boolean(props.hint)
  const description = [hasMessage ? messageId : '', helpOpen ? helpId : ''].filter(Boolean).join(' ')
  const handleButtonClick = useCallback(() => { setHelpOpen(!helpOpen) }, [setHelpOpen, helpOpen])
  return (
    <div className="flex flex-col gap-1.5" data-slot="settings-value-field">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <ShadcnLabel className="text-sm font-medium text-foreground" htmlFor={props.id}>
            {props.label}
          </ShadcnLabel>
          {props.help !== undefined
            ? (
              <UiButton variant="ghost" size="icon-xs"
                type="button"
                className="inline-flex items-center justify-center"
                aria-label={props.help.label}
                aria-expanded={helpOpen}
                aria-controls={helpId}
                onClick={handleButtonClick}
              >
                <IconInfoOutlineRegular size={12} />
              </UiButton>
            )
            : null}
        </div>
        {props.overridden
          ? (
            <span className="inline-flex items-center gap-1.5">
              <Tag tone="neutral">{props.overriddenLabel}</Tag>
              <UiButton variant="ghost" size="sm"
                type="button"
                className="disabled:cursor-not-allowed disabled:opacity-45"
                disabled={props.disabled}
                onClick={props.onReset}
              >
                {props.resetLabel}
              </UiButton>
            </span>
          )
          : null}
      </div>
      <ShadcnInput
        id={props.id}
        type="text"
        {...props.numeric === true ? { inputMode: 'numeric' as const } : {}}
        {...props.invalid ? { 'aria-invalid': true } : {}}
        aria-describedby={description || undefined}
        value={props.text}
        placeholder={props.placeholder ?? ''}
        disabled={props.disabled}
        onChange={handleChange}
      />
      {hasMessage
        ? (
          <p
            id={messageId}
            className={props.invalid ? 'text-xs leading-relaxed text-destructive' : 'text-xs leading-relaxed text-muted-foreground'}
          >
            {props.invalid ? props.invalidLabel : props.hint}
          </p>
        )
        : null}
      {props.help !== undefined && helpOpen
        ? (
          <div
            id={helpId}
            className="mt-1 rounded-xl border border-border/70 bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground"
            role="region"
            aria-label={props.help.label}
          >
            {props.help.content}
          </div>
        )
        : null}
    </div>
  )
}

/**
 * A write-only credential control. The value never rides a response, so the
 * control reports only whether one is configured and starts blank; a blank
 * draft writes nothing, which keeps the stored key rather than clearing it.
 * The control asks browsers not to autofill saved login passwords.
 * @param props - the field's copy, its staged text, and the configured state.
 * @returns the labelled control.
 */
export function SettingsSecretField(props: Pick<SettingsFieldProps, 'id' | 'label' | 'hint' | 'text' | 'disabled' | 'onEdit'> & {
  /** Whether the Host reports a configured credential for this reference. */
  configured: boolean
  /** Copy describing the configured state. */
  stateLabel: string
}) {
  const handleChange = useFieldChange(props.onEdit)
  return (
    <div className="flex flex-col gap-1.5" data-slot="settings-secret-field">
      <div className="flex items-center justify-between gap-2">
        <ShadcnLabel className="text-sm font-medium text-foreground" htmlFor={props.id}>
          {props.label}
        </ShadcnLabel>
        <span className="inline-flex items-center gap-1.5">
          <Tag tone={props.configured ? 'neutral' : 'quiet'}>{props.stateLabel}</Tag>
        </span>
      </div>
      <ShadcnInput
        id={props.id}
        type="password"
        autoComplete="new-password"
        value={props.text}
        disabled={props.disabled}
        onChange={handleChange}
      />
      <p className="text-xs leading-relaxed text-muted-foreground">{props.hint}</p>
    </div>
  )
}
