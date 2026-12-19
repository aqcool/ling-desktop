/** Read-only spreadsheet surface backed by browser-parsed workbook data. */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Workbook } from '@fortune-sheet/react'
import { TooltipContent, TooltipTrigger, UiTooltip, UiButton, IconWarningTriangleOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import fortuneCss from '@fortune-sheet/react/dist/index.css?inline'
import type { ExcelFormat } from './format.ts'
import type { ExcelPreview } from './model.ts'
import type { LoadedExcelBodyProps } from './LazyExcelBody.tsx'
import { parseExcel } from './parse.ts'

const CLS_STATUS = 'flex gap-2 items-center justify-center h-full p-4 text-muted-foreground'
const CLS_WORKBOOK = 'relative flex-1 min-h-0 min-w-0 [color-scheme:light] text-[CanvasText] [&_.fortune-stat-area]:hidden [&_.luckysheet-sheets-item-function]:hidden [&_.fortune-cols-freeze-handle]:hidden [&_.fortune-rows-freeze-handle]:hidden [&_.luckysheet-sheet-area_div.luckysheet-sheets-item]:pr-[5px] [&_.luckysheet-sheet-area]:p-0 [&_.fortune-sheettab-container]:flex-1 [&_.fortune-sheettab-container]:min-w-0 [&_.fortune-sheettab-container]:max-w-full [&_.fortune-sheettab-container_.fortune-sheettab-container-c]:overflow-x-auto [&_.fortune-sheettab-container_.fortune-sheettab-container-c]:overflow-y-hidden [&_.fortune-sheettab-container_.fortune-sheettab-container-c]:overscroll-x-contain [&_.fortune-sheettab-container_.fortune-sheettab-container-c]:[scrollbar-width:none] [&_.fortune-sheettab-scroll]:flex-none [&_.fortune-sheet-area-right]:flex-none [&_.fortune-fx-input-container]:min-w-0 [&_.fortune-fx-input]:min-w-0 [&_.fortune-fx-input]:overflow-x-auto [&_.fortune-fx-input]:overflow-y-hidden [&_.fortune-fx-input]:whitespace-nowrap [&_.fortune-fx-input]:[scrollbar-width:none] [&_[id=luckysheet-sheet-content]]:flex-1 [&_[id=luckysheet-sheet-content]]:min-w-0'

type State = { data: Uint8Array<ArrayBuffer>; format: ExcelFormat } & ({ value: ExcelPreview } | { error: string })
const scopedStyles = `@scope ([data-excel-preview]) { ${fortuneCss} }`

/**
 * Display stored spreadsheet values and formats without editing or recalculation.
 * Keep the mounted workbook sized to its preview pane.
 * @param props - Complete workbook bytes, limits, and locale.
 * @returns An isolated spreadsheet surface with cancellable loading.
 */
export function ExcelBody({ content, format, limits, t, loading }: LoadedExcelBodyProps): ReactNode {
  const data = content.kind === 'bytes' ? content.data : undefined
  const [state, setState] = useState<State>()
  const [attempt, setAttempt] = useState(0)
  const workbookRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (data === undefined) return
    const controller = new AbortController()
    setState(undefined)
    void parseExcel(data, format, limits, controller.signal).then(
      (value) => { if (!controller.signal.aborted) setState({ data, format, value }) },
      (error: unknown) => { if (!controller.signal.aborted) setState({ data, format, error: error instanceof Error ? error.message : 'invalid' }) },
    )
    return () => { controller.abort() }
  }, [data, format, limits, attempt])
  useEffect(() => {
    const element = workbookRef.current
    if (element === null || typeof ResizeObserver === 'undefined') return
    // FortuneSheet measures its canvas on window resize, but pane resizing does not emit that event.
    const observer = new ResizeObserver(() => { window.dispatchEvent(new Event('resize')) })
    observer.observe(element)
    return () => { observer.disconnect() }
  }, [state])
  const retry = useCallback(() => { setAttempt(value => value + 1) }, [])
  if (data === undefined) return <p className={CLS_STATUS} role="alert">{t('invalid')}</p>
  if (state?.data !== data || state.format !== format) return loading
  if ('error' in state) return <div className={CLS_STATUS} role="alert">
    <span>{t(state.error === 'tooLarge' || state.error === 'timeout' || state.error === 'encoding' ? state.error : 'invalid')}</span>
    <UiButton type="button" variant="ghost" size="sm" onClick={retry}>{t('retry')}</UiButton>
  </div>
  const hasFormulas = state.value.sheets.some(sheet => sheet.celldata?.some(cell => cell.v?.f !== undefined))
  return <section className="flex flex-col h-full min-h-0 overflow-hidden whitespace-normal [font-family:var(--font-sans,sans-serif)]" data-excel-preview aria-label={t('title')}>
    <style>{scopedStyles}</style>
    {state.value.unsupportedFeatures.length > 0 && <div className="flex flex-none items-start gap-2 py-2 px-3 text-amber-500 bg-[color-mix(in_oklab,_var(--color-amber-500)_10%,_transparent)] text-[length:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))] leading-[1.5] wrap-anywhere [&>svg]:flex-none [&>svg]:mt-0.5" role="note" data-excel-unsupported-notice>
      <IconWarningTriangleOutlineRegular size={16} />
      <span>{t('unsupportedNotice', { features: state.value.unsupportedFeatures.map(feature => t(feature)).join(t('featureSeparator')) })}</span>
    </div>}
    <div ref={workbookRef} className={`${CLS_WORKBOOK} ${hasFormulas ? '[&_.fortune-fx-input]:pl-6' : ''}`}>
      {hasFormulas && <UiTooltip delayMs={500} openOnClick>
        <TooltipTrigger asChild>
          <UiButton variant="ghost" size="icon-xs" type="button" className="absolute top-1 left-[142px] z-[3] flex p-[3px]" aria-label={t('formulaWarning')} data-excel-formula-warning>
            <IconWarningTriangleOutlineRegular size={14} />
          </UiButton>
        </TooltipTrigger>
        <TooltipContent side="bottom" portal>{t('formulaWarning')}</TooltipContent>
      </UiTooltip>}
      <Workbook key={`${attempt}:${t('language')}`} data={state.value.sheets} lang={t('language')}
        allowEdit={false} showToolbar={false} showFormulaBar showSheetTabs forceCalculation={false}
        cellContextMenu={['copy']} headerContextMenu={[]} sheetTabContextMenu={[]} filterContextMenu={[]} />
    </div>
  </section>
}
