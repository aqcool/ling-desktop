/**
 * The search settings panel edits the navigator's draft of excluded directories.
 * The navigator saves it when the panel closes, including through the magnifier.
 * The `.gitignore` choice above the list is saved as soon as it changes, as
 * the hidden-entry control in the search bar is.
 *
 * It floats over the navigator below the search field. The field that adds a
 * directory stays above the list, which alone scrolls; a new rule goes to the
 * top. The header's restore control appears while the list differs from the
 * default list in any way, order included, and replaces it with that list. The close control, Escape, and focus leaving the panel request
 * closure; focus moving to the magnifier leaves closure to its click.
 */
import { useId, useRef, useState } from 'react'
import type { ReactNode, RefObject } from 'react'
import clsx from 'clsx'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import {
  TooltipContent, TooltipTrigger, UiTooltip, Popover, PopoverAnchor, PopoverContent, preservePanelFocus,
  UiButton, UiCheckbox, UiLabel, InputGroup, InputGroupAddon, InputGroupInput,
  IconCloseOutlineRegular, IconPlusOutlineRegular, IconRefreshOutlineRegular,
  IconTrashOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type {} from './locales.ts'
import {
  addRule, defaultRules, isDefaultRules, removeRule, setRuleEnabled, type ExclusionRule, type RuleInvalidReason,
} from './search-rules.ts'

const CLS_TOOL = 'size-7 shrink-0 p-0'
const CLS_RULE = 'flex flex-none gap-1.5 items-center box-border min-h-8 [@media(pointer:coarse)]:min-h-11 m-0 pl-0.5 border-t border-t-solid border-t-input'
const CLS_RULE_LABEL = 'flex flex-auto gap-1.5 items-center min-w-0 cursor-pointer font-normal'
const CLS_RULE_CHECK = 'flex-none size-[14px] mx-px accent-(--primary)'
const CLS_RULE_NAME = 'min-w-0 py-1.5 wrap-anywhere'

/**
 * The settings panel.
 * @param props.rules - the navigator's current draft.
 * @param props.respectGitignore - whether the workspace's search leaves out entries `.gitignore` ignores.
 * @param props.onRespectGitignore - saves a new `.gitignore` choice at once.
 * @param props.trigger - the control that opens and closes the panel; focus moving to it leaves the closing to its click.
 * @param props.onChange - replaces the draft without saving preferences.
 * @param props.onClose - saves and closes the draft, returning focus to the trigger when requested.
 * @param props.t - namespace-bound translate.
 * @returns the panel.
 */
export function SearchSettings({ rules, respectGitignore, onRespectGitignore, trigger, onChange, onClose, t }: {
  readonly rules: readonly ExclusionRule[]
  readonly respectGitignore: boolean
  readonly onRespectGitignore: (respectGitignore: boolean) => void
  readonly trigger: RefObject<HTMLElement | null>
  readonly onChange: (rules: readonly ExclusionRule[]) => void
  readonly onClose: (refocus: boolean) => void
  readonly t: TranslateNS<'sidebarFiles'>
}): ReactNode {
  const [text, setText] = useState('')
  const [invalid, setInvalid] = useState<RuleInvalidReason | undefined>(undefined)
  const add = useRef<HTMLInputElement | null>(null)
  const title = useId()
  const error = useId()
  // A control that is about to disappear hands the keyboard to the add field first, so the panel keeps it.
  const keepFocus = (): void => { add.current?.focus() }
  const popoverContentHandlers = {
    onKeyDown: (event) => {
      if (event.key !== 'Escape' || event.nativeEvent.isComposing) return
      // Kept from the navigator's own Escape and the overlay's close on the document.
      event.preventDefault()
      event.stopPropagation()
      onClose(true)
    },
    onBlur: (event) => {
      const next = event.relatedTarget
      if (event.currentTarget.contains(next) || trigger.current?.contains(next) === true) return
      onClose(false)
    },
  } satisfies React.ComponentProps<typeof PopoverContent>
  const restoreHandlers = {
    onClick: () => {
      keepFocus()
      onChange(defaultRules())
    },
  } satisfies React.ComponentProps<typeof UiButton>
  const closeHandlers = { onClick: () => { onClose(true) } }
  const checkboxHandlers = {
    onCheckedChange: (checked) => { onRespectGitignore(checked === true) },
  } satisfies React.ComponentProps<typeof UiCheckbox>
  const addHandlers = {
    onChange: (event) => {
      setText(event.target.value)
      setInvalid(undefined)
    },
    onKeyDown: (event) => {
      if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
      event.preventDefault()
      const added = addRule(rules, text)
      if (added.kind === 'invalid') {
        setInvalid(added.reason)
        return
      }
      onChange(added.rules)
      setText('')
    },
  } satisfies React.ComponentProps<typeof InputGroupInput>
  return (
    <Popover open>
      <PopoverAnchor virtualRef={trigger} />
      <PopoverContent side="bottom" align="end" sideOffset={6} collisionPadding={12}
        onOpenAutoFocus={preservePanelFocus} onCloseAutoFocus={preservePanelFocus} className="z-[1100] flex w-[min(360px,calc(100vw-24px))] max-h-(--radix-popover-content-available-height) flex-col overflow-hidden"
        role="dialog"
        aria-labelledby={title}
        tabIndex={-1}
        data-files-search-settings
        {...popoverContentHandlers}
      >
        <div className="flex flex-none gap-0.5 items-center">
          <span id={title} className="flex-auto min-w-0 font-medium">{t('settings.title')}</span>
          {!isDefaultRules(rules) && (
            <UiTooltip>
              <TooltipTrigger asChild>
                <UiButton variant="ghost" size="icon-sm" type="button" className={CLS_TOOL} aria-label={t('settings.restore')} data-files-settings-restore
                  {...restoreHandlers}>
                  <IconRefreshOutlineRegular />
                </UiButton>
              </TooltipTrigger>
              <TooltipContent side="bottom" portal>{t('settings.restore')}</TooltipContent>
            </UiTooltip>
          )}
          <UiTooltip>
            <TooltipTrigger asChild>
              <UiButton variant="ghost" size="icon-sm" type="button" className={CLS_TOOL} aria-label={t('settings.close')} {...closeHandlers}>
                <IconCloseOutlineRegular />
              </UiButton>
            </TooltipTrigger>
            <TooltipContent side="bottom" portal>{t('settings.close')}</TooltipContent>
          </UiTooltip>
        </div>
        <p className="flex-none mt-0 mb-1 pr-1.5 text-muted-foreground text-xs font-normal font-sans">{t('settings.description')}</p>
        <div className={clsx(CLS_RULE, 'border-t-0')}>
          <UiLabel className={CLS_RULE_LABEL}>
            <UiCheckbox className={CLS_RULE_CHECK} checked={respectGitignore} data-files-respect-gitignore
              {...checkboxHandlers} />
            <span className={CLS_RULE_NAME}>{t('settings.respectGitignore')}</span>
          </UiLabel>
        </div>
        <div className={clsx(CLS_RULE, 'py-1.5')}>
          <InputGroup className="h-8 [@media(pointer:coarse)]:h-10">
            <InputGroupAddon><IconPlusOutlineRegular /></InputGroupAddon>
            <InputGroupInput
              ref={add}
              className="h-full min-w-0 [@media(pointer:coarse)]:text-base"
              type="text"
              value={text}
              placeholder={t('settings.add')}
              aria-label={t('settings.add')}
              aria-invalid={invalid !== undefined}
              aria-describedby={invalid === undefined ? undefined : error}
              autoComplete="off"
              spellCheck={false}
              autoFocus
              {...addHandlers}
            />
          </InputGroup>
        </div>
        {invalid !== undefined && <p id={error} className="flex-none mt-0 mb-1 text-destructive text-xs font-normal font-sans" role="alert">{t(`settings.invalid.${invalid}`)}</p>}
        <ul className="flex-auto min-h-0 m-0 p-0 overflow-y-auto list-none overscroll-contain">
          {rules.map((rule) => {
            const toggleHandlers = {
              onCheckedChange: (checked) => { onChange(setRuleEnabled(rules, rule.path, checked === true)) },
            } satisfies React.ComponentProps<typeof UiCheckbox>
            const removeHandlers = {
              onClick: () => {
                keepFocus()
                onChange(removeRule(rules, rule.path))
              },
            } satisfies React.ComponentProps<typeof UiButton>
            return (
              <li key={rule.path} className={CLS_RULE} data-files-rule={rule.path}>
                <UiLabel className={CLS_RULE_LABEL}>
                  <UiCheckbox className={CLS_RULE_CHECK} checked={rule.enabled}
                    aria-label={t('settings.toggle', { path: rule.path })}
                    {...toggleHandlers} />
                  <span className={clsx(CLS_RULE_NAME, !rule.enabled && 'text-muted-foreground')}>{rule.path}</span>
                </UiLabel>
                <UiTooltip>
                  <TooltipTrigger asChild>
                    <UiButton variant="ghost" size="icon-sm" type="button" className={CLS_TOOL} aria-label={t('settings.remove', { path: rule.path })}
                      {...removeHandlers}>
                      <IconTrashOutlineRegular />
                    </UiButton>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" portal>{t('settings.remove', { path: rule.path })}</TooltipContent>
                </UiTooltip>
              </li>
            )
          })}
        </ul>
      </PopoverContent>
    </Popover>
  )
}
