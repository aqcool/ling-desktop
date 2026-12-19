/** Delegation-limit fields inside the shared Subagent settings card. */

import { useCallback } from 'react'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { Table, TableBody, TableCell, TableHead, TableRow, SettingsValueField } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { SubagentLimitsCardFace, SubagentLimitsCardState } from './subagent-limits-card-controller.ts'

/** Plain state and edit callbacks supplied by the owning card. */
export type SubagentLimitsFieldsProps = PropsLocale<'settings.subagent'>
  & Pick<SubagentLimitsCardFace, 'edit' | 'resetField'>
  & { state: SubagentLimitsCardState }

/**
 * Render the depth and capacity fields with their original validation and reset behavior.
 * @param props - Locale, staged fields, and edit callbacks.
 * @returns Two responsive fields and their application rules.
 */
export function SubagentLimitsFields(props: SubagentLimitsFieldsProps) {
  const { t, state, edit, resetField } = props
  const editMaxDepth = useCallback((text: string): void => { edit('maxDepth', text) }, [edit])
  const resetMaxDepth = useCallback((): void => { resetField('maxDepth') }, [resetField])
  const editCapacity = useCallback((text: string): void => { edit('maxActiveSubagents', text) }, [edit])
  const resetCapacity = useCallback((): void => { resetField('maxActiveSubagents') }, [resetField])
  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="min-w-0">
          <SettingsValueField id="plugin-config-subagent-depth" label={t('subagentMaxDepth')}
            help={{ label: t('subagentDepthHelpLabel'), content: (
              <>
                <p>{t('subagentDepthHelp')}</p>
                <Table className="my-2" aria-label={t('subagentDepthHelpLabel')}>
                  <TableBody>
                    <TableRow>
                      <TableHead scope="row">{0}</TableHead>
                      <TableCell>{t('subagentDepthZero')}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableHead scope="row">{1}</TableHead>
                      <TableCell>{t('subagentDepthOne')}</TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
                <p>{t('subagentDepthOverride')}</p>
              </>
            ) }} overriddenLabel={t('overridden')}
            resetLabel={t('reset')} invalidLabel={t('subagentDepthInvalid')}
            numeric disabled={!state.writable || state.saving} {...state.maxDepth}
            onEdit={editMaxDepth} onReset={resetMaxDepth} />
        </div>
        <div className="min-w-0">
          <SettingsValueField id="plugin-config-subagent-capacity" label={t('subagentMaxActive')}
            help={{ label: t('subagentCapacityHelpLabel'), content: <p>{t('subagentCapacityHelp')}</p> }} overriddenLabel={t('overridden')}
            resetLabel={t('reset')} invalidLabel={t('subagentCapacityInvalid')}
            numeric disabled={!state.writable || state.saving} {...state.maxActiveSubagents}
            onEdit={editCapacity} onReset={resetCapacity} />
        </div>
      </div>
    </>
  )
}
