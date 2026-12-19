/**
 * Font-family preference row rendered inside the font settings group, once
 * per font role: title + role description + a text field holding the
 * comma-separated family list. Blur or Enter normalizes and commits the list;
 * an empty field restores the built-in stack. The field shows the persisted
 * list and resets whenever that list changes.
 */
import { useCallback, type FocusEvent, type KeyboardEvent } from 'react'
import { UiInput } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { GlobalStandardProps, PropsLocale, PropsStore } from '@deepseek-ai/dsh-client-ui-slots/client'
import { normalizeFontFamily, type FontRole } from '../theme-settings.ts'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type { createAppearanceRowStore } from './settings-store.ts'

/** Injected business face: the row's font role and its write. */
export interface FontFamilyRowInjected {
  /** Font role this row edits. */
  role: FontRole
  /** Change this role's font list (normalized by the theme service). */
  setFontFamily: (value: string) => void
}

/** Full component props: runtime share + store share + locale seat + injected face. */
export type FontFamilyRowComponentProps =
  GlobalStandardProps & PropsStore<ReturnType<typeof createAppearanceRowStore>>
  & PropsLocale<'settings.theme'> & FontFamilyRowInjected

/**
 * Render one font-family row.
 * @param props - composed slot props.
 * @returns the row element tree.
 */
export function FontFamilyRow({ t, role, setFontFamily, useStore }: FontFamilyRowComponentProps) {
  const value = useStore(s => s.fontFamilies[role])
  const title = t(`fontFamily.${role}.title`)
  const commit = useCallback((input: HTMLInputElement): void => {
    input.value = normalizeFontFamily(input.value)
    setFontFamily(input.value)
  }, [setFontFamily])
  const blurCommit = useCallback((event: FocusEvent<HTMLInputElement>): void => { commit(event.currentTarget) }, [commit])
  const commitOnEnter = useCallback((event: KeyboardEvent<HTMLInputElement>): void => {
    // oxlint-disable-next-line typescript/no-deprecated -- Some IMEs report composition only through keyCode 229.
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return
    if (event.key === 'Enter') event.currentTarget.blur()
  }, [])
  return (
    <div className="flex items-center gap-2 border-b border-border py-3 max-[767px]:flex-col max-[767px]:items-stretch">
      <div className="flex-1 min-w-0 flex flex-col gap-1 pr-12 max-[767px]:flex-none max-[767px]:pr-0">
        <div className="text-sm font-medium leading-5 text-foreground">{title}</div>
        <div className="text-[13px] leading-5 text-muted-foreground">{t(`fontFamily.${role}.description`)}</div>
      </div>
      <UiInput
        key={value}
        className="flex-[0_1_280px] min-w-0 h-8 max-[767px]:basis-auto [@media(pointer:coarse)]:text-base"
        defaultValue={value}
        placeholder={t('fontFamily.placeholder')}
        aria-label={title}
        spellCheck={false}
        autoComplete="off"
        onBlur={blurCommit}
        maxLength={200}
        onKeyDown={commitOnEnter} />
    </div>
  )
}
