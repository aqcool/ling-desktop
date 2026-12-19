/** Provider navigation and detail panes share the directory and the existing settings editors.
 * Visited editors stay mounted until saved or cancelled, so switching providers preserves drafts.
 */

import { useCallback, useState } from 'react'
import type { ReactNode } from 'react'
import {
  AiModelBrandMark, DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem,
  DialogContent, Dialog, DialogFooter, DialogHeader, DialogDescription, DialogTitle, UiButton, UiInput,
  IconPlusOutlineRegular, IconRefreshOutlineRegular, IconChevronRightOutlineRegular, IconEllipsisOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsRenderSlots } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { LlmNativeAuth, SettingsNamespaceView } from '@deepseek-ai/dsh-api-remotes/client'
// Type-only: pulls this package's SlotMap merge (the two Models child slots).
import type {} from './slot-contract.ts'
import { CustomProviderCard } from './CustomProviderCard.tsx'
import { deriveKeyRef, PI_AI_ADAPTER_NS, PI_AI_PROFILE_PATH, protocolChoices, providerUsable, reasoningLevelChoices } from './store.ts'
import type { ModelsSettingsStore, ProviderRow } from './store.ts'
import type { ModelsOperations } from './operations.ts'
import type { SettingsSchemaOperations } from './schema-operations.ts'
import { ProviderEditor, type ProviderEditorProps } from './ProviderEditor.tsx'
import { ModelsGuideLink } from './ModelsGuideLink.tsx'
import type { en } from './locales.ts'
import styles from './ModelsSection.styles.ts'

/** Injected dependencies of {@link ModelsSection} (slot `inject`). */
export interface ModelsSectionInjected {
  /** The page store (loaded on mount, refreshed on pushed invalidations). */
  controller: ModelsSettingsStore
  hooks: {
    /** Page snapshot bound by the UI renderer as useSnapshot. */
    snapshot: ModelsSettingsStore['store']
  }
  /** The Host operations the section and its cards invoke. */
  operations: ModelsOperations
  /** Settings schema and immutable path callbacks. */
  schema: SettingsSchemaOperations
  /** Section copy. */
  t: (key: keyof typeof en) => string
}

/**
 * The two ways the add card gains a provider: adopt a directory row the
 * adapter already knows, or declare a route it does not.
 */
type AddMode = 'catalog' | 'custom'

/** The child slots this section declares and dispatches (see ./slot-contract.ts). */
type ModelsChildSlots = 'settings.models.provider-card' | 'settings.models.footer'

/** The child-slot dispatch function the renderer binds for the section. */
type ModelsRenderSlot = PropsRenderSlots<ModelsChildSlots>['renderSlot']

/**
 * Props delivered by the slot outlet: the inject face spread flat (the
 * renderer erases the share boundary at the render call) plus the child-slot
 * dispatch seat. The seat is required: the renderer binds it at the render
 * call itself — unlike the inject face it is never absent at runtime — and a
 * direct render that forgets it fails to compile instead of mounting nothing.
 */
export type ModelsSectionProps = Partial<InjectFace<ModelsSectionInjected>> & PropsRenderSlots<ModelsChildSlots>

type ModelsSectionFace = InjectFace<ModelsSectionInjected>

/** Provider identity shared by row actions and confirmation copy. */
export interface ProviderIdentity {
  /** Stable provider route id. */
  provider: string
  /** Human-facing provider name. */
  displayName: string
}

/** One existing row or dormant directory entry addressed by an editor action. */
interface EditorTarget extends ProviderIdentity {
  settingsNs: string
  settingsPath: readonly string[]
  /** Writable credential identified under this page's conventional reference. */
  credentialRef?: string
  /** The adapter reports this route as one it does not ship (see {@link ProviderEditorProps.declared}). */
  declared?: boolean
  /** The route's catalog endpoint (see {@link ProviderEditorProps.defaultBaseURL}). */
  defaultBaseURL?: string
  /** Environment used to construct an endpoint (see {@link ProviderEditorProps.baseURLEnv}). */
  baseURLEnv?: readonly string[]
  /** The route's native authentication (see {@link ProviderEditorProps.nativeAuth}). */
  nativeAuth?: LlmNativeAuth
}

/** The catalog draft the add card shows: its editor target and the namespace that takes the write. */
interface CatalogDraft {
  target: EditorTarget
  namespace: SettingsNamespaceView
}

/** Values that vary around the shared provider-editor rendering. */
interface ProviderEditorRenderProps extends Pick<
  ProviderEditorProps,
  'namespace' | 'schema' | 'operations' | 't' | 'showKey' | 'readOnly' | 'onClose' | 'hideTitle' | 'onBusyChange'
> {
  target: EditorTarget
  row: ProviderRow
}

/** Whether a settings layer holds no field: an absent layer, or one without a key. */
function emptyLayer(layer: unknown): boolean {
  return typeof layer !== 'object' || layer === null || Object.keys(layer).length === 0
}

/** Render an editor for either the setup posture or an expanded provider row. */
function renderProviderEditor({ target, row, ...props }: ProviderEditorRenderProps): ReactNode {
  return (
    <ProviderEditor
      // A route's settings address changes when a provider row starts or stops serving it; a draft and
      // revision read at one address must not be written to the other.
      key={[target.settingsNs, ...target.settingsPath].join('\n')}
      provider={target.provider}
      displayName={target.displayName}
      settingsPath={target.settingsPath}
      adapterNs={row.adapterNs}
      {...target.declared === true ? { declared: true } : {}}
      {...target.defaultBaseURL === undefined ? {} : { defaultBaseURL: target.defaultBaseURL }}
      {...target.baseURLEnv === undefined ? {} : { baseURLEnv: target.baseURLEnv }}
      {...target.nativeAuth === undefined ? {} : { nativeAuth: target.nativeAuth }}
      signedIn={row.signedIn}
      {...row.credential === undefined ? {} : { credential: row.credential }}
      {...row.credentialChecks === undefined ? {} : { credentialChecks: row.credentialChecks }}
      {...props}
    />
  )
}

/** The add card's catalog editor, whose close reports back to the draft it was opened for. */
function DraftProviderEditor({ draft, signedIn, credentialChecks, schema, operations, t, readOnly, onClose, onBusyChange }: {
  readonly draft: CatalogDraft
  readonly signedIn: boolean | undefined
  readonly credentialChecks: ProviderEditorProps['credentialChecks']
  readonly schema: SettingsSchemaOperations
  readonly operations: ModelsOperations
  readonly t: (key: keyof typeof en) => string
  readonly readOnly: boolean
  readonly onClose: (changed: boolean, target: ProviderIdentity) => void
  readonly onBusyChange: (busy: boolean) => void
}) {
  const close = useCallback((changed: boolean): void => { onClose(changed, draft.target) }, [draft.target, onClose])
  return (
    <ProviderEditor
      provider={draft.target.provider}
      signedIn={signedIn}
      displayName={draft.target.displayName}
      hideTitle
      namespace={draft.namespace}
      schema={schema}
      settingsPath={draft.target.settingsPath}
      operations={operations}
      {...draft.target.defaultBaseURL === undefined ? {} : { defaultBaseURL: draft.target.defaultBaseURL }}
      {...draft.target.baseURLEnv === undefined ? {} : { baseURLEnv: draft.target.baseURLEnv }}
      {...draft.target.nativeAuth === undefined ? {} : { nativeAuth: draft.target.nativeAuth }}
      {...credentialChecks === undefined ? {} : { credentialChecks }}
      t={t}
      readOnly={readOnly}
      onClose={close}
      onBusyChange={onBusyChange}
    />
  )
}

/**
 * Remove one user-added provider and its page-managed credential. Credential
 * removal comes first so a second-step failure leaves the provider row visible
 * and the whole operation safely retryable; both unsets are idempotent.
 * The settings removal names the profile rather than rebuilding its whole
 * namespace from a partial view.
 * @param operations - the page's Host operations.
 * @param controller - the page store to refresh.
 * @param target - the provider's settings address and optional managed credential.
 * @returns the failure message, or undefined once the write and reload landed.
 */
export async function removeProviderProfile(
  operations: ModelsOperations,
  controller: ModelsSettingsStore,
  target: { settingsNs: string; settingsPath: readonly string[]; credentialRef?: string },
): Promise<string | undefined> {
  if (target.credentialRef !== undefined) {
    const credential = await operations.removeCredential(target.credentialRef)
    if (credential !== undefined) return credential
  }
  const written = await operations.writeSettings(
    target.settingsNs,
    [{ op: 'unset', path: [...target.settingsPath] }],
    undefined,
  )
  if (written.kind !== 'written') return written.message
  await controller.load()
  return undefined
}

/**
 * Whether a provider configured in its adapter's whole section still needs its
 * first key: an unconfigured credential opens the setup card instead of
 * showing a row. A profile at a path inside a section, or a pi-ai provider
 * row, is one that somebody added, and waits for its key as an ordinary row.
 * This is the first-run posture alone — a user who can already reach some
 * provider gets an ordinary row with the missing-key dot, since nothing here
 * is blocking them.
 * @param row - the joined provider row.
 * @param anyUsable - whether any joined row can already serve requests.
 * @returns whether to render the setup card.
 */
export function needsSetup(row: ProviderRow, anyUsable: boolean): boolean {
  if (anyUsable || row.entry.provider === 'deepseek-account') return false
  if (row.entry.settingsPath.length > 0 || row.adapterNs !== row.entry.settingsNs) return false
  return row.credential?.configured !== true
}

/**
 * The provider-card seat's credential fact: the reference this page would use
 * for the row — the profile's `apiKeyEnv`, or the page's derived
 * `<ROUTE>_API_KEY` while the profile names none — confirmed configured. The
 * derived half is what keeps the seat consistent with the editor on the
 * add-provider draft, whose dormant row names no reference yet.
 */
function keyConfiguredOf(row: ProviderRow): boolean {
  return row.apiKeyEnv !== undefined
    ? row.credential?.configured === true
    : row.derivedCredential?.configured === true
}

function targetOf(row: ProviderRow): EditorTarget {
  const managedRef = deriveKeyRef(row.entry.provider)
  const credentialRef = row.apiKeyEnv === managedRef
    && row.credential?.configured === true
    && row.credential.writable
    ? managedRef
    : undefined
  return {
    provider: row.entry.provider,
    displayName: row.entry.displayName,
    settingsNs: row.entry.settingsNs,
    settingsPath: row.entry.settingsPath,
    ...credentialRef === undefined ? {} : { credentialRef },
    // Only declared routes may expose route-owned fields.
    ...row.entry.declared === true ? { declared: true } : {},
    ...row.entry.defaultBaseURL === undefined ? {} : { defaultBaseURL: row.entry.defaultBaseURL },
    ...row.entry.baseURLEnv === undefined ? {} : { baseURLEnv: row.entry.baseURLEnv },
    ...row.entry.nativeAuth === undefined ? {} : { nativeAuth: row.entry.nativeAuth },
  }
}

function authorized(row: ProviderRow): boolean {
  return row.accountAvailable === true || row.signedIn === true || keyConfiguredOf(row)
    || Object.values(row.credentialChecks ?? {}).some(info => info.configured)
}

/** Stable visible and accessible identity for one provider target. */
export function providerTargetLabel(target: ProviderIdentity): string {
  return target.provider === target.displayName
    ? target.provider
    : `${target.displayName} (${target.provider})`
}

/** Replace the one provider placeholder in localized destructive-action copy. */
export function providerCopy(template: string, target: ProviderIdentity): string {
  return template.replace('{provider}', () => providerTargetLabel(target))
}

/**
 * Render the Models section content column.
 * @param props - slot-delivered injected dependencies.
 * @returns the section, or null while the shell has not injected yet.
 */
export function ModelsSection(props: ModelsSectionProps): ReactNode {
  const { controller, useSnapshot, operations, schema, t, renderSlot } = props
  if (
    controller === undefined || useSnapshot === undefined || operations === undefined
    || schema === undefined || t === undefined
  ) return null
  return <Loaded injected={{ controller, useSnapshot, operations, schema, t }} renderSlot={renderSlot} />
}

function Loaded({ injected, renderSlot }: { injected: ModelsSectionFace; renderSlot: ModelsRenderSlot }): ReactNode {
  const { controller, operations, schema, t } = injected
  const snapshot = injected.useSnapshot(value => value)
  const state = { ...snapshot, rows: snapshot.rows.map(row => row.entry.provider === 'deepseek-account'
    ? { ...row, entry: { ...row.entry, displayName: t('deepSeekAccount') } } : row) }
  /** A new or failed surface waits for a current snapshot; background refreshes preserve its drafts. */
  const [hasReadySnapshot, setHasReadySnapshot] = useState(state.status === 'ready')
  if (state.status === 'ready' && !hasReadySnapshot) setHasReadySnapshot(true)
  const [selected, setSelected] = useState<string>()
  const [openProviders, setOpenProviders] = useState<readonly string[]>([])
  const [editorBusy, setEditorBusy] = useState(false)
  const [catalogTarget, setCatalogTarget] = useState<EditorTarget | undefined>(undefined)
  const [adding, setAddOpen] = useState(false)
  const [keyProvider, setKeyProvider] = useState<string>()
  const [method, setMethod] = useState<'account' | 'key'>()
  const [query, setQuery] = useState('')
  const [addMode, setAddMode] = useState<AddMode>()
  /** Whether each add panel has a write or an interrogation in flight. */
  const [catalogBusy, setCatalogBusy] = useState(false)
  const [customBusy, setCustomBusy] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<EditorTarget | undefined>(undefined)
  const [deleting, setDeleting] = useState(false)
  const [deleteFailure, setDeleteFailure] = useState<string | undefined>(undefined)
  const [savedTarget, setSavedTarget] = useState<ProviderIdentity | undefined>(undefined)

  const announceSaved = useCallback((target: ProviderIdentity): void => {
    // Announced only once the refreshed directory is in the snapshot the
    // notice reads its name from: an apply can rename the route, and the
    // target captured when the card opened still carries the old name.
    void controller.load().then(() => {
      setSavedTarget(target)
      if (controller.store.getSnapshot().rows.some(row => row.configured && row.entry.provider === target.provider)) {
        setSelected(target.provider)
        setOpenProviders(previous => previous.includes(target.provider) ? previous : [...previous, target.provider])
      }
    })
  }, [controller])

  const closeAdd = useCallback((): void => {
    setCatalogTarget(undefined)
    setAddMode(undefined)
    setMethod(undefined)
    setQuery('')
    setAddOpen(false)
    setCatalogBusy(false)
    setCustomBusy(false)
  }, [])

  const closeCatalogAdd = useCallback((changed: boolean, target: ProviderIdentity): void => {
    closeAdd()
    if (changed) announceSaved(target)
  }, [announceSaved, closeAdd])

  const closeCustomAdd = useCallback((changed: boolean): void => {
    closeAdd()
    if (changed) void controller.load()
  }, [closeAdd, controller])

  const closeEditor = (changed: boolean, target: ProviderIdentity): void => {
    setEditorBusy(false)
    setOpenProviders(previous => previous.filter(id => id !== target.provider))
    if (changed) announceSaved(target)
  }

  const closeDelete = useCallback((): void => {
    if (deleting) return
    setDeleteTarget(undefined)
    setDeleteFailure(undefined)
  }, [deleting])

  const confirmDelete = useCallback((): void => {
    /* v8 ignore next -- the action only renders with a target and is disabled while a deletion is pending */
    if (deleteTarget === undefined || deleting) return
    setDeleting(true)
    setDeleteFailure(undefined)
    void removeProviderProfile(operations, controller, deleteTarget)
      .then((failure) => {
        if (failure !== undefined) {
          setDeleteFailure(failure)
          return
        }
        setDeleteTarget(undefined)
      })
      .finally(() => { setDeleting(false) })
  }, [controller, deleteTarget, deleting, operations])

  // The saved provider as the directory currently names it. The route id is
  // what the apply cannot change, so it is what the notice is keyed by; a row
  // the same apply removed keeps the captured identity, since nothing newer
  // exists to name it with.
  const savedRow = savedTarget === undefined
    ? undefined
    : state.rows.find(row => row.entry.provider === savedTarget.provider)
  const savedIdentity = savedRow === undefined
    ? savedTarget
    : { provider: savedRow.entry.provider, displayName: savedRow.entry.displayName }

  // One fact decides both first-run postures on this page and the onboarding
  // step: whether the user already has a provider to talk to.
  const anyUsable = state.rows.some(providerUsable)
  const configured = state.rows.filter(row => row.configured)
  const active = configured.find(row => row.entry.provider === selected)
    ?? configured.find(row => needsSetup(row, anyUsable))
    ?? configured[0]
  const selectProvider = (id: string): void => {
    setSelected(id)
    setOpenProviders(previous => previous.includes(id) ? previous : [...previous, id])
  }
  // Initial load and removal of the selected route both need a valid detail pane.
  if (selected !== active?.entry.provider) {
    setEditorBusy(false)
    if (active === undefined) setSelected(undefined)
    else selectProvider(active.entry.provider)
  }
  const configurable = state.rows.filter(row => state.namespaces.has(row.entry.settingsNs))
  // Hand-declared routes live in the pi-ai namespace, which is also the only
  // one whose schema names the protocols one may speak; without it mounted
  // there is nothing to declare and the mode is not offered.
  const piAi = state.namespaces.get(PI_AI_ADAPTER_NS)
  const protocols = protocolChoices(piAi, PI_AI_PROFILE_PATH, schema)
  const reasoningLevels = reasoningLevelChoices(piAi, PI_AI_PROFILE_PATH, schema)
  const navigationLocked = editorBusy || catalogBusy || customBusy || deleting || state.status === 'loading'
  const namespace = catalogTarget === undefined ? undefined : state.namespaces.get(catalogTarget.settingsNs)
  const draft = catalogTarget !== undefined && namespace !== undefined ? { target: catalogTarget, namespace } : undefined
  const addRow = configurable.find(row => row.entry.provider === catalogTarget?.provider)
  const accounts = configurable.filter(row => row.signedIn !== undefined && operations.accounts !== undefined)
  const radius = accounts.find(row => row.entry.provider === 'radius')
  const keys = configurable.filter(row => row.entry.provider !== 'deepseek-account'
    && !(row.entry.nativeAuth?.oauth === true && row.entry.nativeAuth.env.length === 0))
  const matches = (method === 'account' ? accounts : keys).filter(row =>
    providerTargetLabel(row.entry).toLowerCase().includes(query.trim().toLowerCase()))
  const pick = (row: ProviderRow): void => {
    if (row.configured) {
      setKeyProvider(method === 'key' ? row.entry.provider : undefined)
      closeAdd()
      selectProvider(row.entry.provider)
    } else {
      setCatalogTarget(targetOf(row))
      setAddMode('catalog')
    }
  }
  const back = (): void => {
    if (addMode !== undefined) {
      setCatalogTarget(undefined)
      setAddMode(undefined)
    } else if (method !== undefined) {
      setMethod(undefined)
      setQuery('')
    } else closeAdd()
  }

  if (state.status === 'idle') void controller.load()
  if (state.status === 'error' && !hasReadySnapshot) {
    /* v8 ignore next -- an error status always carries text; the fallback satisfies the nullable type */
    const errorText = state.error ?? ''
    const buttonHandlers = { onClick: () => { void controller.load() } }
    return (
      <div className={styles['section']}>
        <p className={styles['error']}>{`${t('loadFailed')}: ${errorText}`}</p>
        <UiButton variant="outline" size="sm" type="button" {...buttonHandlers}>
          {t('retry')}
        </UiButton>
      </div>
    )
  }
  if (!hasReadySnapshot && state.status !== 'ready') {
    return (
      <div className={styles['section']}>
        <h2 className={styles['title']}>{t('title')}</h2>
        <p className={styles['intro']}>{t('intro')}</p>
      </div>
    )
  }

  const refreshHandlers = { onClick: () => { void controller.load() } }
  const buttonHandlers = {
    onClick: () => {
      if (controller.store.getSnapshot().status !== 'ready') return
      setSavedTarget(undefined)
      setAddOpen(true)
    },
  } satisfies React.ComponentProps<typeof UiButton>
  const buttonHandlers2 = { onClick: () => { setMethod('account') } }
  const buttonHandlers3 = { onClick: () => { setMethod('key') } }
  const buttonHandlers4 = { onClick: () => { if (radius !== undefined) pick(radius) } }
  const searchProvidersHandlers = {
    onChange: (event) => { setQuery(event.target.value) },
  } satisfies React.ComponentProps<typeof UiInput>
  const buttonHandlers5 = { onClick: () => { setAddMode('custom') } }
  const backHandlers = { onClick: back }
  return (
    <div className={styles['section']}>
      <h2 className={styles['title']}>{t('title')}</h2>
      <div className={styles['toolbar']}>
        <UiButton variant="outline" size="icon-sm"
          type="button"
          title={t('refresh')}
          aria-label={t('refresh')}
          disabled={navigationLocked}
          {...refreshHandlers}
        >
          <IconRefreshOutlineRegular size={14} />
        </UiButton>
        {(accounts.length > 0 || keys.length > 0 || piAi !== undefined) && (
          <UiButton variant="default" size="sm"
            type="button"
            disabled={adding || navigationLocked || !state.writable || state.status !== 'ready'}
            {...buttonHandlers}
          >
            <IconPlusOutlineRegular size={14} />
            {t('add')}
          </UiButton>
        )}
      </div>
      {state.status === 'error' && <p role="alert" className={styles['error']}>{t('loadFailed')} {state.error}</p>}
      {!state.writable && state.status === 'ready' ? <p className={styles['notice']}>{t('readOnly')}</p> : null}
      {savedIdentity === undefined
        ? null
        : (
          <p className={styles['savedNotice']} role="status" aria-live="polite">
            {providerCopy(t('savedProvider'), savedIdentity)}
          </p>
        )}
      <div className={styles['panel']}>
        <nav className={styles['providers']} aria-label={t('provider')}>
          {configured.map((row) => {
            const { entry } = row
            const ready = authorized(row)
            const buttonHandlers = {
              onClick: () => {
                setSavedTarget(undefined)
                setAddOpen(false)
                selectProvider(entry.provider)
              },
            } satisfies React.ComponentProps<typeof UiButton>
            return (
              <UiButton variant={selected === entry.provider ? 'secondary' : 'ghost'} size="sm"
                key={entry.provider}
                type="button"
                className={styles['provider']}
                aria-pressed={selected === entry.provider}
                title={providerTargetLabel(entry)}
                disabled={navigationLocked}
                {...buttonHandlers}
              >
                <span aria-hidden data-provider-icon={`${entry.provider} ${entry.displayName}`}><AiModelBrandMark name={entry.displayName} provider={entry.provider} /></span>
                <span>{entry.displayName}</span>
                <span role="img" aria-label={t(ready ? 'configured' : 'notConfigured')}
                  className={`${styles['credentialDot']} ${styles[ready ? 'credentialDotConfigured' : 'credentialDotMissing']}`} />
              </UiButton>
            )
          })}
        </nav>
        <div className={styles['details']}>
          {!adding && active === undefined && (
            <div className={styles['empty']}>
              <strong>{t('emptyProviders')}</strong>
              <p className={styles['intro']}>{t('intro')}</p>
            </div>
          )}
          {configured.map((row) => {
            const target = targetOf(row)
            const namespace = state.namespaces.get(target.settingsNs)
            /* v8 ignore next -- the join marks a row configured only when its namespace resolved */
            if (namespace === undefined) return null
            const error = row.entry.error === undefined
              ? null
              : (
                <div className={styles['failure']}>
                  <p role="alert" className={styles['error']}>{row.entry.error}</p>
                  <ModelsGuideLink t={t} />
                </div>
              )
            const visible = !adding && selected === target.provider
            const open = target.provider !== 'deepseek-account' && openProviders.includes(target.provider)
            const editProviderHandlers = {
              onClick: () => {
                if (controller.store.getSnapshot().status !== 'ready') return
                setSavedTarget(undefined)
                selectProvider(target.provider)
              },
            } satisfies React.ComponentProps<typeof UiButton>
            const removeProviderHandlers = {
              onSelect: () => {
                if (controller.store.getSnapshot().status !== 'ready') return
                setSavedTarget(undefined)
                setDeleteFailure(undefined)
                setDeleteTarget(target)
              },
            } satisfies React.ComponentProps<typeof DropdownMenuItem>
            return (
              <div key={target.provider} hidden={!visible} className={styles['rowCard']}>
                <div className={styles['rowHead']}>
                  <span className={styles['rowIdentity']}>
                    <span aria-hidden data-provider-icon={`${target.provider} ${target.displayName}`}><AiModelBrandMark name={target.displayName} provider={target.provider} /></span>
                    <span className={styles['rowName']} title={providerTargetLabel(target)}>{target.displayName}</span>
                    {row.entry.declared === true && <span className={styles['rowTag']}>{t('customTag')}</span>}
                    {target.provider === 'deepseek-account' && <span className={styles['accountStatus']}>{t('accountSignedIn')}</span>}
                  </span>
                  <div className={styles['rowActions']}>
                    {/* The account catalog comes from the account listing; its model overrides live in cordis.patch.yml.
                        An open card is dismissed by its own Cancel. */}
                    {row.entry.provider === 'deepseek-account' || open
                      ? null
                      : (
                        <UiButton variant="outline" size="icon-sm"
                          type="button"
                          aria-label={providerCopy(t('editProvider'), target)}
                          disabled={state.status !== 'ready'}
                          {...editProviderHandlers}
                        >
                          {t('edit')}
                        </UiButton>
                      )}
                    {row.removable && (
                      <DropdownMenu modal={false}>
                        <DropdownMenuTrigger asChild>
                          <UiButton type="button" variant="ghost" size="icon-sm" aria-label={providerCopy(t('editProvider'), target)}>
                            <IconEllipsisOutlineRegular size={16} />
                          </UiButton>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="z-[1100]">
                          <DropdownMenuItem variant="destructive" aria-label={providerCopy(t('removeProvider'), target)}
                            disabled={editorBusy || !state.writable || state.status !== 'ready'} {...removeProviderHandlers}>
                            {t('remove')}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                </div>
                {error}
                {renderSlot(
                  'settings.models.provider-card',
                  { provider: row.entry, configured: row.configured, keyConfigured: keyConfiguredOf(row) },
                  { entryKey: row.adapterNs },
                )}
                {open
                  ? renderProviderEditor({
                    target,
                    row,
                    // A provider row that the profile patch does not override runs with what its own layer
                    // gives it, so that is what a cleared field returns to; it differs from the composed base
                    // when a layer after the profile adds the row or sets its config.
                    namespace: row.adapterNs !== namespace.ns && emptyLayer(namespace.user)
                      ? { ...namespace, base: namespace.value }
                      : namespace,
                    schema,
                    operations,
                    t,
                    hideTitle: true,
                    showKey: keyProvider === target.provider,
                    ...visible ? { onBusyChange: setEditorBusy } : {},
                    readOnly: !state.writable,
                    onClose: (changed) => { closeEditor(changed, target) },
                  })
                  : null}
              </div>
            )
          })}
          {(adding || addMode !== undefined) && (
            <div className={styles['addCard']} hidden={!adding}>
              <div className={styles['rowHead']}>
                <UiButton variant="ghost" size="icon-sm" type="button" aria-label={t('back')} disabled={navigationLocked} {...backHandlers}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M20 12H4m7-7-7 7 7 7" />
                  </svg>
                </UiButton>
                {draft && <span aria-hidden data-provider-icon={`${draft.target.provider} ${draft.target.displayName}`}><AiModelBrandMark name={draft.target.displayName} provider={draft.target.provider} /></span>}
                <span className={styles['rowName']}>
                  {draft?.target.displayName ?? t(addMode === 'custom' ? 'addCustom' : method === undefined ? 'loginMethod'
                    : method === 'account' ? 'accountLogin' : 'keyLogin')}
                </span>
              </div>
              {addMode === undefined && (method === undefined ? (
                <div className={styles['choices']}>
                  {accounts.length > 0 && (
                    <UiButton variant="ghost" size="sm" type="button" disabled={navigationLocked} {...buttonHandlers2}>
                      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" /><circle cx="12" cy="9" r="3" /><path d="M5.5 19.5a7 7 0 0 1 13 0" /></svg>
                      <span>{t('accountLogin')}</span><IconChevronRightOutlineRegular size={14} />
                    </UiButton>
                  )}
                  {(keys.length > 0 || piAi !== undefined) && (
                    <UiButton variant="ghost" size="sm" type="button" disabled={navigationLocked} {...buttonHandlers3}>
                      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="15.5" cy="8.5" r="6" /><path d="m11 13-9 9m3-3 2 2m1-5 2 2M17 7h.01" /></svg>
                      <span>{t('keyLogin')}</span><IconChevronRightOutlineRegular size={14} />
                    </UiButton>
                  )}
                  {radius && (
                    <UiButton variant="ghost" size="sm" type="button" disabled={navigationLocked} {...buttonHandlers4}>
                      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3" /><circle cx="19" cy="5" r="1.6" /><circle cx="5" cy="19" r="1.6" /><path d="M2.2 14A10 10 0 0 1 14 2.2M21.8 10A10 10 0 0 1 10 21.8" /></svg>
                      <span>{t('radiusLogin')}</span><small>{t(authorized(radius) ? 'configured' : 'notConfigured')}</small>
                      <IconChevronRightOutlineRegular size={14} />
                    </UiButton>
                  )}
                </div>
              ) : (
                <>
                  <UiInput type="search" className={styles['input']} placeholder={t('searchProviders')}
                    aria-label={t('searchProviders')} value={query} {...searchProvidersHandlers} />
                  <div className={styles['choices']}>
                    {method === 'key' && piAi !== undefined && (
                      <UiButton variant="ghost" size="sm" type="button" disabled={navigationLocked || protocols.length === 0}
                        {...buttonHandlers5}>
                        <IconPlusOutlineRegular size={18} /><span>{t('addCustom')}</span><IconChevronRightOutlineRegular size={14} />
                      </UiButton>
                    )}
                    {matches.map((row) => {
                      const buttonHandlers = { onClick: () => { pick(row) } }
                      return (
                        <UiButton variant="ghost" size="sm" type="button" disabled={navigationLocked} key={row.entry.provider} {...buttonHandlers}>
                          <span aria-hidden data-provider-icon={`${row.entry.provider} ${row.entry.displayName}`}><AiModelBrandMark name={row.entry.displayName} provider={row.entry.provider} /></span>
                          <span>{row.entry.displayName}</span><small>{t(authorized(row) ? 'configured' : 'notConfigured')}</small>
                          <IconChevronRightOutlineRegular size={14} />
                        </UiButton>
                      )
                    })}
                  </div>
                </>
              ))}
              {addMode === 'catalog' && draft !== undefined && (
                <div className={styles['addPanel']}>
                  {addRow === undefined
                    ? null
                    : renderSlot(
                      'settings.models.provider-card',
                      { provider: addRow.entry, configured: addRow.configured, keyConfigured: keyConfiguredOf(addRow) },
                      { entryKey: addRow.adapterNs },
                    )}
                  <DraftProviderEditor
                    key={draft.target.provider}
                    draft={draft}
                    signedIn={method === 'key' ? undefined : addRow?.signedIn}
                    credentialChecks={addRow?.credentialChecks}
                    schema={schema}
                    operations={operations}
                    t={t}
                    readOnly={!state.writable}
                    onClose={closeCatalogAdd}
                    onBusyChange={setCatalogBusy}
                  />
                </div>
              )}
              {addMode === 'custom' && piAi !== undefined && (
                <div className={styles['addPanel']}>
                  <CustomProviderCard
                    taken={state.rows.map(row => row.entry.provider)}
                    protocols={protocols}
                    reasoningLevels={reasoningLevels}
                    revision={piAi.revision}
                    operations={operations}
                    t={t}
                    readOnly={!state.writable}
                    onClose={closeCustomAdd}
                    onBusyChange={setCustomBusy}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      {renderSlot('settings.models.footer', {})}
      <Dialog open={deleteTarget !== undefined} onOpenChange={closeDelete}>
        <DialogContent aria-label={deleteTarget === undefined ? '' : providerCopy(t('deleteTitle'), deleteTarget)} closeLabel={t('close')} className={'flex max-h-[calc(100dvh-48px)] flex-col overflow-hidden ' + (styles['deleteDialog'])}>
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
            <DialogHeader className="pr-6">
              <DialogTitle>{deleteTarget === undefined ? '' : providerCopy(t('deleteTitle'), deleteTarget)}</DialogTitle>
              <DialogDescription>{deleteTarget !== undefined && providerCopy(
                deleteTarget.credentialRef === undefined ? t('deleteDescription') : t('deleteDescriptionWithCredential'),
                deleteTarget,
              )}</DialogDescription>
            </DialogHeader>
            <div>
              {deleteFailure === undefined ? null : <p className={styles['error']}>{deleteFailure}</p>}
            </div>
          </div>
          <DialogFooter>
            <UiButton type="button" variant="outline" data-modal-autofocus disabled={deleting} onClick={closeDelete}>
              {t('cancel')}
            </UiButton>
            <UiButton type="button" variant="destructive"
              disabled={deleting}
              onClick={confirmDelete}>
              {deleteTarget === undefined
                ? ''
                : providerCopy(deleting ? t('deleting') : t('deleteConfirm'), deleteTarget)}
            </UiButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
