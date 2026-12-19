/** Discover: search one plugin market index, read an entry's page, and install or update a version. */
import {
  InputGroupAddon, InputGroupInput, InputGroup, MenuNavigation, DropdownMenu, DialogFooter, DialogContent, Dialog,
  DialogHeader, DialogDescription, DialogTitle, UiInput, TooltipContent, TooltipTrigger, UiTooltip, UiButton,
  UiLabel, pulseMotion, DropdownMenuContent, DropdownMenuTrigger } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type ReactNode } from 'react'
import {
  IconChevronDownOutlineRegular, IconPlusOutlineRegular, IconRefreshOutlineRegular, IconSearchOutlineRegular,
  IconSlidersTwoOutlineRegular, IconTrashOutlineRegular, IconWarningOutlineRegular, Pill, PluginArtworkDefault,
  StateDot, Tag,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {
  MarketCompatibility, MarketIndexSummary, MarketListingEntry, MarketListingVersion, MarketSearchResult, MarketSort,
} from '@deepseek-ai/dsh-api-remotes/client'
import { isGitMarketIndexSourceAddress } from '@deepseek-ai/dsh-plugin-market-index/source'
import type { DiscoverFace, DiscoverState, ListingFailure, ListingState, SourceFailure } from './market-store.ts'
import {
  displayDeclarations, indexLabel, indexMenuItems, presentedVersion, sourceFacts, withText,
  type DiscoverQuery, type DisplayDeclaration, type SourceFact,
} from './presentation.ts'
import { PluginDetailSection } from './PluginDetailSection.tsx'

const CLS_CARD = 'relative flex items-center gap-[14px] -mx-2 p-2 rounded-xl hover:bg-accent'
const CLS_ICON = 'inline-flex flex-none items-center justify-center size-12 border border-solid border-input rounded-lg text-muted-foreground'
const CLS_MAIN = 'flex flex-1 flex-col gap-0.5 min-w-0'
const CLS_TITLE_ROW = 'flex flex-wrap items-center gap-2 min-w-0'
const CLS_META = 'm-0 text-xs leading-4.5 text-muted-foreground wrap-anywhere'
const CLS_MUTED = 'm-0 text-sm leading-5 text-muted-foreground'
const CLS_STRONG = 'text-sm leading-5 font-medium wrap-anywhere'
const CLS_ERROR = 'inline-flex items-center gap-1.5 m-0 text-sm leading-5 text-destructive'
const CLS_FAILURE = 'flex items-center gap-2.5'
const CLS_NOTICE = 'flex items-start gap-2 m-0 px-3 py-2.5 rounded-md bg-[color-mix(in_oklab,_var(--color-amber-500)_10%,_transparent)] text-xs leading-4.5 text-muted-foreground [&>svg]:flex-none [&>svg]:mt-0.5 [&>svg]:text-amber-500'
const CLS_CARDS = 'flex flex-col gap-0.5 m-0 p-0 list-none'
const CLS_FACTS = 'm-0 [&_div]:flex [&_div]:items-center [&_div]:justify-between [&_div]:gap-4 [&_div]:min-h-11 [&_div]:py-2 [&_div]:px-0.5 [&_div]:border-b [&_div]:border-b-solid [&_div]:border-b-border [&_dt]:flex-none [&_dt]:text-sm [&_dt]:leading-5 [&_dt]:text-muted-foreground [&_dd]:min-w-0 [&_dd]:m-0 [&_dd]:text-sm [&_dd]:leading-5 [&_dd]:text-end [&_dd]:wrap-anywhere [&_code]:py-0.5 [&_code]:px-1.5 [&_code]:rounded-sm [&_code]:bg-muted [&_code]:box-decoration-clone [&_code]:font-[family-name:var(--font-mono)] [&_code]:text-xs'
const CLS_LINK = 'text-primary wrap-anywhere no-underline hover:underline'
const CLS_LIST_ROW = 'flex items-center gap-2 py-2 border-b border-b-solid border-b-border'
const CLS_DIALOG = 'w-[min(480px,calc(100vw-32px))]'
const CLS_DIALOG_BODY = 'flex flex-col gap-3'
const CLS_SKELETON_FILL = 'bg-muted '
const CLS_SKELETON_BAR = 'block h-3 my-1 rounded-sm'

/** Props of the Discover tab. */
export type DiscoverSectionProps = PropsRuntime<'plugins.tab'> & PropsLocale<'pluginMarket'> & InjectFace<DiscoverFace>

type Translate = DiscoverSectionProps['t']

/** The injected actions, without the reactive sources the renderer binds as hooks. */
type DiscoverActions = Omit<DiscoverFace, 'hooks'>

/** Typing pause before the query text is sent. */
const TEXT_DELAY_MS = 250
/** Artwork size inside the 48px icon frame, as on the Installed tab. */
const ICON = 36

const FAILURE_KEYS = {
  fetch: 'readFailed',
  invalid: 'readInvalid',
  changed: 'readChanged',
} as const satisfies Record<ListingFailure, string>

const FACT_KEYS = {
  package: 'factPackage',
  registry: 'factRegistry',
  repository: 'factRepository',
  commit: 'factCommit',
  directory: 'factDirectory',
} as const satisfies Record<SourceFact['kind'], string>

function MarketIcon({ src, size }: { readonly src: string | undefined; readonly size: number }): ReactNode {
  const [failed, setFailed] = useState<string>()
  return src === undefined || src === failed
    ? <PluginArtworkDefault size={size} />
    : (
      <img className="object-contain" src={src} width={size} height={size} alt="" loading="lazy" referrerPolicy="no-referrer"
        onError={() => { setFailed(src) }} />
    )
}

function sourceFailureText(failure: SourceFailure, t: Translate): string {
  switch (failure.kind) {
    case 'invalid': return t('sourceInvalid')
    case 'invalid-git': return t('sourceInvalidGit')
    case 'duplicate': return t('sourceDuplicate')
    case 'unavailable': return t('sourceUnavailable')
    case 'other': return t('sourceFailed')
  }
}

function entryTitle(entry: MarketListingEntry, face: DiscoverActions): string {
  return entry.title === undefined ? entry.name : face.resolveText(entry.title)
}

/** A version chosen for installation, with the entry it belongs to. */
interface InstallChoice {
  readonly entry: MarketListingEntry
  readonly version: MarketListingVersion
}

/** Whether installation accepts a version: compatible, or covered by an exemption. */
function installable(compatibility: MarketCompatibility): boolean {
  return compatibility.compatible || compatibility.exempted
}

/** Whether a version carries a SemVer prerelease suffix. */
function prerelease(version: string): boolean {
  return version.split('+')[0]?.includes('-') === true
}

/** The version Update offers for an entry: the presented one when it updates the installed copy, else the newest stable update. */
function updateTarget(entry: MarketListingEntry): MarketListingVersion | undefined {
  const updates = (version: MarketListingVersion): boolean => version.update && installable(version.compatibility)
  const presented = presentedVersion(entry)
  return updates(presented) ? presented : entry.versions.find(version => updates(version) && !prerelease(version.version))
}

function formatDate(timestamp: number, language: string, style: 'medium' | 'long'): string {
  return new Intl.DateTimeFormat(language, { dateStyle: style }).format(new Date(timestamp * 1000))
}

/** What an entry's card and page do for its actions: install or update a version, or open the installed bundle. */
interface EntryCallbacks {
  readonly onInstall: (version: MarketListingVersion) => void
  readonly onUpdate: (version: MarketListingVersion) => void
  readonly onOpenInstalled: () => void
}

/** Update for the version an installed copy updates to; its own component keeps the click handler stable. */
function UpdateAction({ target, title, t, onUpdate }: {
  readonly target: MarketListingVersion
  readonly title: string
  readonly t: Translate
  readonly onUpdate: (version: MarketListingVersion) => void
}) {
  const update = useCallback((): void => { onUpdate(target) }, [onUpdate, target])
  return (
    <UiButton type="button" variant="outline" size="sm" aria-label={t('updateTitle', { name: title, version: target.version })} onClick={update}>
      {t('update')}
    </UiButton>
  )
}

/** The one action an entry offers in its current state; Install chooses its default version, and Update its update target. */
function EntryAction({ entry, title, t, onInstall, onUpdate, onOpenInstalled }: {
  readonly entry: MarketListingEntry
  readonly title: string
  readonly t: Translate
} & EntryCallbacks): ReactNode {
  const { status } = entry.installation
  const target = updateTarget(entry)
  const version = presentedVersion(entry)
  const install = useCallback((): void => { onInstall(version) }, [onInstall, version])
  if (target !== undefined) return <UpdateAction target={target} title={title} t={t} onUpdate={onUpdate} />
  if (status !== 'not-installed') {
    return (
      <UiButton type="button" variant="ghost" size="sm" aria-label={t('openInstalled', { name: title })} onClick={onOpenInstalled}>
        {t(status === 'update-available' ? 'statusUpdate' : status === 'provided' ? 'statusProvided' : 'statusInstalled')}
      </UiButton>
    )
  }
  if (!version.compatibility.compatible && !version.compatibility.exempted) {
    return (
      <UiTooltip delayMs={300}>
        <TooltipTrigger asChild>
          <UiButton type="button" variant="outline" size="sm" className="opacity-50 cursor-not-allowed" aria-disabled="true" aria-label={t('installTitle', { name: title })}>
            {t('install')}
          </UiButton>
        </TooltipTrigger>
        <TooltipContent side="bottom" portal>{t('noCompatibleVersion', { runtime: version.compatibility.runtimeVersion })}</TooltipContent>
      </UiTooltip>
    )
  }
  return <UiButton type="button" variant="outline" size="sm" aria-label={t('installTitle', { name: title })} onClick={install}>{t('install')}</UiButton>
}

function EntryCard({ entry, t, face, language, labels, onOpen, onInstall, onUpdate, onOpenInstalled }: {
  readonly entry: MarketListingEntry
  readonly t: Translate
  readonly face: DiscoverActions
  readonly language: string
  readonly labels: readonly DisplayDeclaration<unknown>[]
  readonly onOpen: () => void
} & EntryCallbacks): ReactNode {
  const title = entryTitle(entry, face)
  const version = presentedVersion(entry)
  const date = formatDate(version.publishTimestamp, language, 'medium')
  return (
    <li className={CLS_CARD} data-market-entry={entry.name}>
      <span className={CLS_ICON} aria-hidden="true"><MarketIcon src={entry.icon} size={ICON} /></span>
      <div className={CLS_MAIN}>
        <div className={CLS_TITLE_ROW}>
          <UiButton variant="ghost" size="sm" type="button" className="h-auto min-w-0 max-w-full justify-start p-0 leading-5 text-left after:content-[''] after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline-[length:3px] focus-visible:after:outline-solid focus-visible:after:outline-ring focus-visible:after:outline-offset-2" aria-label={t('openEntry', { name: title })} onClick={onOpen}><span className="truncate">{title}</span></UiButton>
          {labels.filter(label => entry.metadata.labels.includes(label.id)).map(label => <Tag key={label.id}>{label.title}</Tag>)}
        </div>
        {entry.description === undefined ? null : <span className="line-clamp-1 text-sm leading-4.5 text-muted-foreground">{face.resolveText(entry.description)}</span>}
        <span className={CLS_META}>
          {entry.author === undefined
            ? t('entryMeta', { version: version.version, date })
            : t('entryMetaAuthor', { version: version.version, author: entry.author, date })}
        </span>
      </div>
      <div className="relative z-[1] inline-flex flex-none items-center gap-2">
        <EntryAction entry={entry} title={title} t={t} onInstall={onInstall} onUpdate={onUpdate} onOpenInstalled={onOpenInstalled} />
      </div>
    </li>
  )
}

/** One row of the version list: its state tags, and Update for a newer Git version of a Git copy or Install while nothing is installed. */
function VersionRow({ entry, version, title, t, language, onInstall, onUpdate }: {
  readonly entry: MarketListingEntry
  readonly version: MarketListingVersion
  readonly title: string
  readonly t: Translate
  readonly language: string
  readonly onInstall: (version: MarketListingVersion) => void
  readonly onUpdate: (version: MarketListingVersion) => void
}): ReactNode {
  const current = entry.installation.installedVersion === version.version
  const { compatibility } = version
  const accepted = installable(compatibility)
  const update = useCallback((): void => { onUpdate(version) }, [onUpdate, version])
  const install = useCallback((): void => { onInstall(version) }, [onInstall, version])
  return (
    <li className={CLS_LIST_ROW} data-market-version={version.version}>
      <div className={CLS_MAIN}>
        <div className={CLS_TITLE_ROW}>
          <span className={CLS_STRONG}>{version.version}</span>
          {version.version === entry.defaultVersion ? <Tag tone="info">{t('versionDefault')}</Tag> : null}
          {prerelease(version.version) ? <Tag tone="neutral">{t('versionPrerelease')}</Tag> : null}
          {current ? <Tag tone="success">{t('versionInstalled')}</Tag> : null}
          {compatibility.compatible ? null : <Tag tone="warning">{t(compatibility.exempted ? 'versionExempted' : 'versionIncompatible')}</Tag>}
        </div>
        <span className={CLS_META}>
          {compatibility.compatible
            ? formatDate(version.publishTimestamp, language, 'medium')
            : compatibility.exempted
              ? t('exempted')
              : t('incompatible', { runtime: compatibility.runtimeVersion, range: Object.values(compatibility.requirements).join(' ') })}
        </span>
      </div>
      {accepted && version.update ? (
        <UiButton type="button" variant="ghost" size="sm" aria-label={t('updateTitle', { name: title, version: version.version })}
          onClick={update}>
          {t('update')}
        </UiButton>
      ) : null}
      {/* Installation never goes over an installed copy; only an update replaces it. */}
      {accepted && entry.installation.status === 'not-installed' ? (
        <UiButton type="button" variant="ghost" size="sm" aria-label={t('installVersionTitle', { name: title, version: version.version })}
          onClick={install}>
          {t('install')}
        </UiButton>
      ) : null}
    </li>
  )
}

function EntryDetail({ entry, listing, t, face, hooks, language, onBack, onInstall, onUpdate, onOpenInstalled }: {
  readonly entry: MarketListingEntry
  readonly listing: MarketSearchResult
  readonly t: Translate
  readonly face: DiscoverActions
  /** The detail section's bound hooks. */
  readonly hooks: Pick<DiscoverSectionProps, 'useDetails' | 'useLocale'>
  readonly language: string
  readonly onBack: () => void
} & EntryCallbacks): ReactNode {
  const title = entryTitle(entry, face)
  const version = presentedVersion(entry)
  const date = formatDate(version.publishTimestamp, language, 'long')
  const categoryId = entry.metadata.category
  const category = categoryId === undefined ? undefined : listing.metadata.categories[categoryId]
  const labels = displayDeclarations(listing.metadata.labels, face.resolveText, language)
    .filter(label => entry.metadata.labels.includes(label.id))
  const { compatibility } = version
  return (
    <div className="flex flex-col gap-4" data-market-detail={entry.name}>
      <UiButton variant="ghost" size="sm" type="button" className="inline-flex self-start items-center gap-1.5 p-0" onClick={onBack}>
        <IconChevronDownOutlineRegular className="rotate-90" aria-hidden="true" />
        <span>{t('backToList')}</span>
      </UiButton>
      <div className="flex items-center gap-[14px]">
        <span className={CLS_ICON} aria-hidden="true"><MarketIcon src={entry.icon} size={ICON} /></span>
        <div className={CLS_MAIN}>
          <div className={CLS_TITLE_ROW}>
            <h3 className="m-0 text-xl leading-7 font-medium">{title}</h3>
            <Tag tone="neutral">{version.version}</Tag>
          </div>
          {title === entry.name ? null : <span className={CLS_META}>{entry.name}</span>}
        </div>
        <EntryAction entry={entry} title={title} t={t} onInstall={onInstall} onUpdate={onUpdate} onOpenInstalled={onOpenInstalled} />
      </div>
      {entry.description === undefined ? null : <p className="m-0 text-sm leading-5.5 text-muted-foreground wrap-anywhere">{face.resolveText(entry.description)}</p>}
      {compatibility.compatible ? null : (
        <p className={CLS_NOTICE} role="note">
          <IconWarningOutlineRegular size={14} aria-hidden="true" />
          <span>
            {compatibility.exempted
              ? t('exempted')
              : t('incompatible', { runtime: compatibility.runtimeVersion, range: Object.values(compatibility.requirements).join(' ') })}
          </span>
        </p>
      )}
      <div className="mt-4 empty:hidden">
        <PluginDetailSection request={{ url: listing.url, name: entry.name, version: version.version, npm: version.source.type === 'npm' }} t={t}
          loadDetail={face.loadDetail} retryDetail={face.retryDetail} detailImage={face.detailImage}
          useDetails={hooks.useDetails} useLocale={hooks.useLocale} />
      </div>
      <section className="flex flex-col gap-3 mt-4">
        <h4 className="m-0 text-sm leading-5 font-medium">{t('versionsTitle')}</h4>
        <ul className="flex flex-col m-0 p-0 list-none" aria-label={t('versionsLabel', { name: title })}>
          {entry.versions.map(item => (
            <VersionRow key={item.version} entry={entry} version={item} title={title} t={t} language={language}
              onInstall={onInstall} onUpdate={onUpdate} />
          ))}
        </ul>
      </section>
      <section className="flex flex-col gap-3 mt-4">
        <h4 className="m-0 text-sm leading-5 font-medium">{t('factSource')}</h4>
        <dl className={CLS_FACTS}>
          {entry.author === undefined ? null : <div><dt>{t('factAuthor')}</dt><dd>{entry.author}</dd></div>}
          {entry.homepage === undefined ? null : (
            <div>
              <dt>{t('factHomepage')}</dt>
              <dd><a className={CLS_LINK} href={entry.homepage} target="_blank" rel="noopener noreferrer">{entry.homepage}</a></dd>
            </div>
          )}
          {entry.repository === undefined ? null : (
            <div>
              <dt>{t('factSourceCode')}</dt>
              <dd>
                <a className={CLS_LINK} href={entry.repository.url} target="_blank" rel="noopener noreferrer">{entry.repository.url}</a>
                {entry.repository.directory === undefined ? null : <> <code>{entry.repository.directory}</code></>}
              </dd>
            </div>
          )}
          {sourceFacts(entry.name, version).map(fact => (
            <div key={fact.kind}><dt>{t(FACT_KEYS[fact.kind])}</dt><dd><code>{fact.value}</code></dd></div>
          ))}
          <div><dt>{t('factPublished')}</dt><dd>{date}</dd></div>
          {category === undefined ? null : <div><dt>{t('factCategory')}</dt><dd>{face.resolveText(category.title)}</dd></div>}
          {labels.length === 0 ? null : (
            <div><dt>{t('factLabels')}</dt><dd className="flex flex-wrap justify-end gap-1.5">{labels.map(label => <Tag key={label.id}>{label.title}</Tag>)}</dd></div>
          )}
          <div><dt>{t('factMarket')}</dt><dd>{face.resolveText(listing.title)}</dd></div>
        </dl>
      </section>
    </div>
  )
}

/** One configured index source, with its remove button. */
function SourceRow({ index, t, face, saving }: {
  readonly index: MarketIndexSummary
  readonly t: Translate
  readonly face: DiscoverActions
  readonly saving: boolean
}) {
  const remove = useCallback((): void => { face.removeSource(index.url) }, [face, index.url])
  return (
    <li className={CLS_LIST_ROW}>
      <div className={CLS_MAIN}>
        <span className={CLS_STRONG}>{indexLabel(index, face.resolveText)}</span>
        <span className={CLS_META}>{index.url}</span>
        {index.error === undefined ? null : <span className="text-xs leading-4.5 text-destructive wrap-anywhere">{index.error}</span>}
      </div>
      <UiTooltip delayMs={300}>
        <TooltipTrigger asChild>
          <UiButton type="button" variant="ghost" size="icon-sm"
            aria-label={t('removeSourceNamed', { url: index.url })} disabled={saving} onClick={remove}><IconTrashOutlineRegular size={13} /></UiButton>
        </TooltipTrigger>
        <TooltipContent side="bottom" portal>{t('removeSource')}</TooltipContent>
      </UiTooltip>
    </li>
  )
}

function SourcesDialog({ state, t, face }: {
  readonly state: DiscoverState
  readonly t: Translate
  readonly face: DiscoverActions
}): ReactNode {
  const git = isGitMarketIndexSourceAddress(state.draft)
  const editDraft = useCallback((event: ChangeEvent<HTMLInputElement>) => { face.editDraft(event.target.value) }, [face])
  const editPath = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    face.editSourceOptions({ path: event.target.value })
  }, [face])
  const editRef = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    face.editSourceOptions({ ref: event.target.value })
  }, [face])
  return (
    <Dialog open={state.editing} onOpenChange={face.toggleSources}>
      <DialogContent aria-label={t('sourcesTitle')} closeLabel={t('close')} className={'flex max-h-[calc(100dvh-48px)] flex-col overflow-hidden ' + (CLS_DIALOG)}>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
          <DialogHeader className="pr-6">
            <DialogTitle>{t('sourcesTitle')}</DialogTitle>
            <DialogDescription>{t('sourcesDescription')}</DialogDescription>
          </DialogHeader>
          <div>
            <div className={CLS_DIALOG_BODY}>
              {state.indexes.length === 0 ? null : (
                <ul className="flex flex-col m-0 p-0 list-none" aria-label={t('sourcesLabel')}>
                  {state.indexes.map(index => (
                    <SourceRow key={index.url} index={index} t={t} face={face} saving={state.saving} />
                  ))}
                </ul>
              )}
              <form className="flex flex-col gap-2" onSubmit={(event) => { event.preventDefault(); face.addSource() }}>
                <UiLabel className="flex flex-col gap-1 leading-5">
                  {t('sourceUrl')}
                  <UiInput value={state.draft} placeholder={t(git ? 'sourceRepositoryPlaceholder' : 'sourcePlaceholder')}
                    aria-invalid={state.sourceFailure !== null} disabled={state.saving} autoComplete="off" spellCheck={false} data-modal-autofocus
                    onChange={editDraft} />
                </UiLabel>
                {git ? (
                  <>
                    <UiLabel className="flex flex-col gap-1 leading-5">
                      {t('sourcePath')}
                      <UiInput value={state.sourceOptions.path} placeholder={t('sourcePathPlaceholder')} disabled={state.saving} spellCheck={false}
                        onChange={editPath} />
                    </UiLabel>
                    <UiLabel className="flex flex-col gap-1 leading-5">
                      {t('sourceRef')}
                      <UiInput value={state.sourceOptions.ref} placeholder={t('sourceDefaultRef')} disabled={state.saving} spellCheck={false}
                        onChange={editRef} />
                    </UiLabel>
                  </>
                ) : null}
                <div className="flex justify-end">
                  <UiButton size="sm" type="submit"
                    disabled={state.saving || state.draft.trim() === ''}><IconPlusOutlineRegular size={13} />
                    {t('addSource')}
                  </UiButton>
                </div>
              </form>
              {state.sourceFailure === null ? null : <p className={CLS_ERROR} role="alert">{sourceFailureText(state.sourceFailure, t)}</p>}
              <p className={CLS_NOTICE} role="note">
                <IconWarningOutlineRegular size={14} aria-hidden="true" />
                <span>{t('sourcesTrust')}</span>
              </p>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function ConfirmDialog({ choice, t, face, onCancel, onConfirm }: {
  readonly choice: InstallChoice | null
  readonly t: Translate
  readonly face: DiscoverActions
  readonly onCancel: () => void
  readonly onConfirm: (choice: InstallChoice) => void
}): ReactNode {
  if (choice === null) return null
  return <ConfirmBody choice={choice} t={t} face={face} onCancel={onCancel} onConfirm={onConfirm} />
}

/** The confirmation of one chosen version and title; the click handler reads the choice as a constant. */
function ConfirmBody({ choice, t, face, onCancel, onConfirm }: {
  readonly choice: InstallChoice
  readonly t: Translate
  readonly face: DiscoverActions
  readonly onCancel: () => void
  readonly onConfirm: (choice: InstallChoice) => void
}) {
  const { entry, version } = choice
  const title = entryTitle(entry, face)
  const confirm = useCallback((): void => { onConfirm(choice) }, [choice, onConfirm])
  return (
    <Dialog open onOpenChange={onCancel}>
      <DialogContent aria-label={t('confirmTitle', { name: title })} aria-describedby={undefined} closeLabel={t('close')} className={'flex max-h-[calc(100dvh-48px)] flex-col overflow-hidden ' + (CLS_DIALOG)}>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
          <DialogHeader className="pr-6">
            <DialogTitle>{t('confirmTitle', { name: title })}</DialogTitle>
          </DialogHeader>
          <div>
            <div className={CLS_DIALOG_BODY}>
              <div className="flex items-center gap-[14px]">
                <span className={CLS_ICON} aria-hidden="true"><MarketIcon src={entry.icon} size={ICON} /></span>
                <div className={CLS_MAIN}>
                  <span className={CLS_STRONG}>{title}</span>
                  <span className={CLS_META}>{version.version}</span>
                </div>
              </div>
              <dl className={CLS_FACTS}>
                {entry.author === undefined ? null : <div><dt>{t('factAuthor')}</dt><dd>{entry.author}</dd></div>}
                {sourceFacts(entry.name, version).map(fact => (
                  <div key={fact.kind}><dt>{t(FACT_KEYS[fact.kind])}</dt><dd><code>{fact.value}</code></dd></div>
                ))}
              </dl>
              {version.compatibility.compatible ? null : (
                <p className={CLS_NOTICE} role="note"><IconWarningOutlineRegular size={14} aria-hidden="true" /><span>{t('exempted')}</span></p>
              )}
              <p className={CLS_NOTICE} role="note"><IconWarningOutlineRegular size={14} aria-hidden="true" /><span>{t('installTrust')}</span></p>
            </div>
          </div>
        </div>
        <DialogFooter>
          <UiButton type="button" variant="outline" onClick={onCancel}>{t('cancel')}</UiButton>
          <UiButton type="button" autoFocus onClick={confirm}>{t('install')}</UiButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ListSkeleton({ label }: { readonly label: string }): ReactNode {
  return (
    <ul className={CLS_CARDS} role="status" aria-label={label} aria-busy="true">
      {[0, 1, 2, 3].map(index => (
        <li key={index} className={CLS_CARD} aria-hidden="true">
          <span ref={pulseMotion} className={`${CLS_ICON} border-transparent ${CLS_SKELETON_FILL}`} />
          <div className={CLS_MAIN}>
            <span ref={pulseMotion} className={`${CLS_SKELETON_BAR} w-[min(144px,60%)] ${CLS_SKELETON_FILL}`} />
            <span ref={pulseMotion} className={`${CLS_SKELETON_BAR} w-[min(280px,85%)] ${CLS_SKELETON_FILL}`} />
          </div>
        </li>
      ))}
    </ul>
  )
}

/** The toolbar menu that is open; at most one is. */
type OpenMenu = 'market' | 'sort' | 'filter' | null

/** The sort menu id of a sort. */
function sortMenuId(sort: MarketSort): string {
  return sort.kind === 'key' ? `key:${sort.id}` : sort.kind
}

/** Whether a query selects every plugin of the index. */
function unfiltered(query: DiscoverQuery): boolean {
  return query.text.trim() === '' && query.category === null && query.labels.length === 0
}

/** Copy of the filter button: the plain label, or how many labels the query filters by. */
function filterLabel(count: number, t: Translate): string {
  if (count === 0) return t('filter')
  return t('filterCount', { count: String(count) })
}

/** What a read shows when it lists no plugin: the loading skeleton, or the note that it matched nothing. */
function NoResults({ listing, value, t }: {
  readonly listing: ListingState
  readonly value: MarketSearchResult | null
  readonly t: Translate
}) {
  if (value !== null) {
    // Results are published together with the query they answer.
    return <p className={CLS_MUTED}>{t(unfiltered(listing.answered as DiscoverQuery) ? 'emptyIndex' : 'noMatches')}</p>
  }
  if (listing.status !== 'loading') return null
  return <ListSkeleton label={t('loading')} />
}

/** The cards of a read that lists plugins, with Show more while the index holds more than it returned. */
/** Discover actions every entry surface binds to the entries it shows. */
type EntryActionProps = {
  readonly t: Translate
  readonly face: DiscoverActions
  readonly language: string
  readonly labels: readonly DisplayDeclaration<unknown>[]
  readonly onOpen: (entry: MarketListingEntry) => void
  readonly onInstall: (choice: InstallChoice) => void
  readonly onUpdate: (choice: InstallChoice) => void
  readonly openPackage: (name: string) => void
}

function ResultCards({ value, busy, ready, t, face, language, labels, onOpen, onInstall, onUpdate, openPackage }: EntryActionProps & {
  readonly value: MarketSearchResult
  readonly busy: boolean
  readonly ready: boolean
}) {
  return (
    <>
      <ul className={CLS_CARDS} aria-busy={busy}>
        {value.entries.map(entry => (
          <EntryCardRow key={entry.name} entry={entry} t={t} face={face} language={language} labels={labels}
            onOpen={onOpen} onInstall={onInstall} onUpdate={onUpdate} openPackage={openPackage} />
        ))}
      </ul>
      {value.nextOffset === null
        ? null
        : (
          <UiButton type="button" variant="outline" size="sm" className="self-center" disabled={!ready} onClick={face.more}>
            {t('showMore')}
          </UiButton>
        )}
    </>
  )
}

/** The detail page of the opened entry, with its actions bound to that entry. */
function EntryPage({ entry, listing, t, face, hooks, language, onBack, onInstall, onUpdate, openPackage }: {
  readonly entry: MarketListingEntry
  readonly listing: MarketSearchResult
  readonly t: Translate
  readonly face: DiscoverActions
  readonly hooks: Pick<DiscoverSectionProps, 'useDetails' | 'useLocale'>
  readonly language: string
  readonly onBack: () => void
  readonly onInstall: (choice: InstallChoice) => void
  readonly onUpdate: (choice: InstallChoice) => void
  readonly openPackage: (name: string) => void
}) {
  const { name } = entry
  const install = useCallback((version: MarketListingVersion): void => { onInstall({ entry, version }) }, [entry, onInstall])
  const update = useCallback((version: MarketListingVersion): void => { onUpdate({ entry, version }) }, [entry, onUpdate])
  const openInstalled = useCallback((): void => { openPackage(name) }, [name, openPackage])
  return (
    <EntryDetail entry={entry} listing={listing} t={t} face={face} hooks={hooks} language={language} onBack={onBack}
      onInstall={install} onUpdate={update} onOpenInstalled={openInstalled} />
  )
}

/** One entry card, with its actions bound to that entry. */
function EntryCardRow({ entry, ...actions }: EntryActionProps & {
  readonly entry: MarketListingEntry
}) {
  const { t, face, language, labels, onOpen, onInstall, onUpdate, openPackage } = actions
  const open = useCallback((): void => { onOpen(entry) }, [entry, onOpen])
  const install = useCallback((version: MarketListingVersion): void => { onInstall({ entry, version }) }, [entry, onInstall])
  const update = useCallback((version: MarketListingVersion): void => { onUpdate({ entry, version }) }, [entry, onUpdate])
  const openInstalled = useCallback((): void => { openPackage(entry.name) }, [entry.name, openPackage])
  return (
    <EntryCard entry={entry} t={t} face={face} language={language} labels={labels}
      onOpen={open} onInstall={install} onUpdate={update} onOpenInstalled={openInstalled} />
  )
}

/** One category filter pill; its own component keeps the click handler stable. */
function CategoryPill({ id, title, active, onSelect }: {
  readonly id: string
  readonly title: string
  readonly active: boolean
  readonly onSelect: (id: string) => void
}) {
  const choose = useCallback((): void => { onSelect(id) }, [id, onSelect])
  return <Pill active={active} aria-pressed={active} onClick={choose}>{title}</Pill>
}

function Browser({ state, listing, t, face, hooks, language, onInstall, onUpdate, openPackage }: {
  readonly state: DiscoverState
  readonly listing: ListingState
  readonly t: Translate
  readonly face: DiscoverActions
  readonly hooks: Pick<DiscoverSectionProps, 'useDetails' | 'useLocale'>
  readonly language: string
  readonly onInstall: (choice: InstallChoice) => void
  readonly onUpdate: (choice: InstallChoice) => void
  readonly openPackage: (name: string) => void
}): ReactNode {
  const { query, value } = listing
  const [text, setText] = useState(query.text)
  const [menu, setMenu] = useState<OpenMenu>(null)
  const [opened, setOpened] = useState<MarketListingEntry | null>(null)
  useEffect(() => {
    if (text === query.text) return undefined
    const timer = setTimeout(() => { face.search(withText(query, text)) }, TEXT_DELAY_MS)
    return () => { clearTimeout(timer) }
  }, [text, query, face])
  const declarations = useMemo(() => ({
    categories: value === null ? [] : displayDeclarations(value.metadata.categories, face.resolveText, language),
    labels: value === null ? [] : displayDeclarations(value.metadata.labels, face.resolveText, language),
    sortKeys: value === null ? [] : displayDeclarations(value.metadata.sortKeys, face.resolveText, language),
  }), [value, face, language])
  // A reload keeps the opened plugin current while its page is loaded.
  const openEntry = opened === null ? undefined : value?.entries.find(entry => entry.name === opened.name) ?? opened
  const { sort } = query
  const directed = sort.kind === 'published' || sort.kind === 'key'
  const closeDetail = useCallback(() => { setOpened(null) }, [])
  const chooseSort = useCallback((id: string): void => {
    setMenu(null)
    if (id === 'direction' && directed) {
      face.search({ ...query, sort: { ...sort, direction: sort.direction === 'asc' ? 'desc' : 'asc' } })
      return
    }
    if (id === 'index' || id === 'relevance') {
      face.search({ ...query, sort: { kind: id } })
      return
    }
    if (id === 'published') {
      face.search({ ...query, sort: { kind: 'published', direction: 'desc' } })
      return
    }
    const key = declarations.sortKeys.find(item => `key:${item.id}` === id)
    /* v8 ignore next -- every other menu id names a declared sort key */
    if (key !== undefined) face.search({ ...query, sort: { kind: 'key', id: key.id, direction: key.declaration.order } })
  }, [declarations.sortKeys, directed, face, query, sort])
  const toggleMenu = useCallback((name: Exclude<OpenMenu, null>): void => {
    setMenu(menu === name ? null : name)
  }, [menu])
  const closeMenu = useCallback((): void => { setMenu(null) }, [])
  const editText = useCallback((event: ChangeEvent<HTMLInputElement>): void => {
    setText(event.target.value)
  }, [])
  const chooseIndex = useCallback((id: string): void => {
    setMenu(null)
    if (id === 'manage') face.toggleSources()
    else face.select(id)
  }, [face])
  const openMarketMenu = useCallback((): void => { toggleMenu('market') }, [toggleMenu])
  const openSortMenu = useCallback((): void => { toggleMenu('sort') }, [toggleMenu])
  const searchAllCategories = useCallback((): void => {
    face.search({ ...query, category: null })
  }, [face, query])
  const chooseCategory = useCallback((id: string): void => {
    face.search({ ...query, category: id })
  }, [face, query])
  const chooseLabel = useCallback((id: string): void => {
    const labels = query.labels.includes(id) ? query.labels.filter(label => label !== id) : [...query.labels, id]
    face.search({ ...query, labels })
  }, [face, query])
  const openFilterMenu = useCallback((): void => { toggleMenu('filter') }, [toggleMenu])
  if (openEntry !== undefined && value !== null) {
    return (
      <EntryPage entry={openEntry} listing={value} t={t} face={face} hooks={hooks} language={language} onBack={closeDetail}
        onInstall={onInstall} onUpdate={onUpdate} openPackage={openPackage} />
    )
  }
  const indexItems = indexMenuItems(state.indexes, face.resolveText)
  const market = indexItems.find(item => item.id === listing.url)?.label ?? indexLabel({ url: listing.url }, face.resolveText)
  const sortOptions = [
    ...query.text.trim() === '' ? [] : [{ id: 'relevance', label: t('sortRelevance') }],
    { id: 'index', label: t('sortDefault') },
    { id: 'published', label: t('sortPublished') },
    ...declarations.sortKeys.map(item => ({ id: `key:${item.id}`, label: item.title })),
  ]
  // The Controller drops a sort key the index no longer declares, and relevance follows the text.
  const sortName = (sortOptions.find(option => option.id === sortMenuId(sort)) as { label: string }).label
  const busy = listing.status === 'loading' && value !== null
  return (
    <>
      <div className="flex flex-wrap items-center gap-2" data-discover-toolbar>
        <DropdownMenu open={menu === 'market'} modal={false}>
          <MenuNavigation open={menu === 'market'} onClose={closeMenu} portal autoFocus selectedId={listing.url}
            items={indexItems.map(({ id, label }) => ({ id, label: <span className="block wrap-anywhere whitespace-normal">{label}</span> }))}
            footer={[{ id: 'manage', label: t('manageSources'), icon: <IconSlidersTwoOutlineRegular size={14} /> }]}
            onSelect={chooseIndex}
            anchor={(
              <UiButton type="button" variant="ghost" size="sm" className="max-w-[240px] -ml-2" aria-haspopup="menu" aria-expanded={menu === 'market'}
                aria-label={t('marketMenu', { market })} title={market} onClick={openMarketMenu}>
                <span className="truncate">{market}</span>
                <IconChevronDownOutlineRegular size={12} aria-hidden="true" />
              </UiButton>
            )} >
            {({ anchor, anchorProps, triggerProps, content }) => (
              <span {...anchorProps}>
                {anchor}
                {triggerProps !== undefined && <DropdownMenuTrigger asChild><span {...triggerProps} /></DropdownMenuTrigger>}
                {content !== undefined && <DropdownMenuContent {...content} />}
              </span>
            )}
          </MenuNavigation>
        </DropdownMenu>
        <InputGroup className="flex-1 min-w-[120px]">
          <InputGroupInput type="search" value={text}
            placeholder={t('search')} aria-label={t('search')} onChange={editText} />
          <InputGroupAddon><IconSearchOutlineRegular size={14} /></InputGroupAddon>
        </InputGroup>
        {declarations.labels.length === 0 ? null : (
          <DropdownMenu open={menu === 'filter'} modal={false}>
            <MenuNavigation open={menu === 'filter'} onClose={closeMenu} portal autoFocus align="end" selectedIds={query.labels}
              items={declarations.labels.map(item => ({ id: item.id, label: item.title }))}
              onSelect={chooseLabel}
              anchor={(
                <UiButton type="button" variant="ghost" size="sm" aria-haspopup="menu" aria-expanded={menu === 'filter'} onClick={openFilterMenu}><IconSlidersTwoOutlineRegular size={13} />
                  {filterLabel(query.labels.length, t)}
                </UiButton>
              )} >
              {({ anchor, anchorProps, triggerProps, content }) => (
                <span {...anchorProps}>
                  {anchor}
                  {triggerProps !== undefined && <DropdownMenuTrigger asChild><span {...triggerProps} /></DropdownMenuTrigger>}
                  {content !== undefined && <DropdownMenuContent {...content} />}
                </span>
              )}
            </MenuNavigation>
          </DropdownMenu>
        )}
        <DropdownMenu open={menu === 'sort'} modal={false}>
          <MenuNavigation open={menu === 'sort'} onClose={closeMenu} portal autoFocus align="end" selectedId={sortMenuId(sort)}
            items={sortOptions}
            {...directed
              ? { footer: [{ id: 'direction', label: t(sort.direction === 'asc' ? 'switchToDescending' : 'switchToAscending') }] }
              : {}}
            onSelect={chooseSort}
            anchor={(
              <UiButton type="button" variant="ghost" size="sm" aria-haspopup="menu" aria-expanded={menu === 'sort'} onClick={openSortMenu}>
                {t('sortBy', { sort: sortName })}
                <IconChevronDownOutlineRegular size={12} aria-hidden="true" />
              </UiButton>
            )} >
            {({ anchor, anchorProps, triggerProps, content }) => (
              <span {...anchorProps}>
                {anchor}
                {triggerProps !== undefined && <DropdownMenuTrigger asChild><span {...triggerProps} /></DropdownMenuTrigger>}
                {content !== undefined && <DropdownMenuContent {...content} />}
              </span>
            )}
          </MenuNavigation>
        </DropdownMenu>
        <UiTooltip delayMs={500} focusDelayMs={500}>
          <TooltipTrigger asChild>
            <UiButton type="button" variant="ghost" size="icon-sm" aria-label={t('refresh')} disabled={listing.status === 'loading'} onClick={face.refresh}>{busy ? <StateDot state="ongoing" /> : <IconRefreshOutlineRegular size={14} />}</UiButton>
          </TooltipTrigger>
          <TooltipContent side="bottom" portal>{t('refresh')}</TooltipContent>
        </UiTooltip>
      </div>
      {declarations.categories.length === 0 ? null : (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t('categoriesLabel')}>
          <Pill active={query.category === null} aria-pressed={query.category === null}
            onClick={searchAllCategories}>
            {t('allCategories')}
          </Pill>
          {declarations.categories.map(item => (
            <CategoryPill key={item.id} id={item.id} title={item.title} active={query.category === item.id}
              onSelect={chooseCategory} />
          ))}
        </div>
      )}
      {listing.failure === null ? null : (
        <div className={CLS_FAILURE}>
          <p className={CLS_ERROR} role="alert">
            <StateDot state="error" />{t(FAILURE_KEYS[listing.failure])}
          </p>
          <UiButton type="button" variant="outline" size="sm" onClick={face.retry}>{t('retry')}</UiButton>
        </div>
      )}
      {value !== null && value.total > 0 ? (
        <ResultCards value={value} busy={busy} ready={listing.status === 'ready'} t={t} face={face} language={language}
          labels={declarations.labels} onOpen={setOpened} onInstall={onInstall} onUpdate={onUpdate} openPackage={openPackage} />
      ) : (
        <NoResults listing={listing} value={value} t={t} />
      )}
    </>
  )
}

/** Render the Discover tab of the Plugins page. */
export function DiscoverSection(props: DiscoverSectionProps): ReactNode {
  const { t, install, update, openPackage } = props
  const face: DiscoverActions = props
  const state = props.useDiscover(snapshot => snapshot)
  const language = props.useLocale(snapshot => snapshot.active)
  const [confirming, setConfirming] = useState<InstallChoice | null>(null)
  useEffect(() => { props.ensure() }, [props.ensure])
  const chooseInstall = useCallback((choice: InstallChoice) => { setConfirming(choice) }, [])
  /* The Plugins page confirms an update in its own dialog, which names both versions. */
  const updateChosen = useCallback(({ entry, version }: InstallChoice) => {
    update({ packageName: entry.name, version: version.version, spec: version.install.spec })
  }, [update])
  const cancelInstall = useCallback(() => { setConfirming(null) }, [])
  const confirmInstall = useCallback(({ entry, version }: InstallChoice) => {
    setConfirming(null)
    install({ ...version.install, title: entryTitle(entry, face), version: version.version })
  }, [face, install])
  let body: ReactNode
  if (state.status === 'idle' || state.status === 'loading') {
    body = <ListSkeleton label={t('loading')} />
  } else if (state.status === 'error') {
    body = (
      <div className={CLS_FAILURE}>
        <p className={CLS_ERROR} role="alert"><StateDot state="error" />{t('sourcesFailed')}</p>
        <UiButton type="button" variant="outline" size="sm" onClick={props.reload}>{t('retry')}</UiButton>
      </div>
    )
  } else if (state.listing === null) {
    body = (
      <div className="flex flex-col items-center gap-2 py-16 text-center [&>button]:mt-2">
        <PluginArtworkDefault size={48} />
        <p className="mt-2 mb-0 text-sm leading-5 font-medium">{t('emptyTitle')}</p>
        <p className={CLS_MUTED}>{t('emptyDescription')}</p>
        <UiButton type="button" size="sm" onClick={props.toggleSources}><IconPlusOutlineRegular size={13} />
          {t('addFirstSource')}
        </UiButton>
      </div>
    )
  } else {
    body = (
      <Browser key={state.listing.url} state={state} listing={state.listing} t={t} face={face}
        hooks={{ useDetails: props.useDetails, useLocale: props.useLocale }} language={language}
        onInstall={chooseInstall}
        onUpdate={updateChosen}
        openPackage={openPackage} />
    )
  }
  return (
    <div className="flex flex-col gap-4" data-plugin-tab="discover">
      {body}
      <SourcesDialog state={state} t={t} face={face} />
      <ConfirmDialog choice={confirming} t={t} face={face} onCancel={cancelInstall}
        onConfirm={confirmInstall} />
    </div>
  )
}
