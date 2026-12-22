import React from 'react';
import { toast } from 'sonner';

import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from '@/components/ui/context-menu';
import { useConfirmDialog } from '@/components/ui/confirm-dialog';
import { captureRuntimeInstance, subscribeRuntimeEndpointChanged } from '@/lib/runtime-switch';
import { ThemePaletteDialog } from './ThemePaletteDialog';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/icon/Icon';
import { useThemeSystem } from '@/contexts/useThemeSystem';
import { useDeviceInfo } from '@/lib/device';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { Theme, ThemeMode } from '@/types/theme';
import {
  SettingsFieldRow,
  SettingsSection,
} from '../shared/SettingsSection';
import { ThemeImportButton } from './ThemeImportButton';
import { useThemePackageInstaller } from './useThemePackageInstaller';
import { copyTheme, createThemeFile, downloadThemePackage, isThemePackageFile } from '@/lib/theme/themePackage';
import { saveFile } from '@/components/chat/message/parts/saveFile';
import { ThemeSchematic, type ThemeSchematicLayout } from './ThemeSchematic';
import { useThemeVariantTabStore, type ThemeVariant } from './themeVariantTab';
import { handleDropdownNavigationKey } from '@/components/ui/dropdown-navigation';
import { SettingsCardSearch } from '../shared/SettingsCards';


const MODE_OPTIONS: Array<{ value: ThemeMode; labelKey: 'settings.ling.visual.option.themeMode.system' | 'settings.ling.visual.option.themeMode.light' | 'settings.ling.visual.option.themeMode.dark' }> = [
  { value: 'system', labelKey: 'settings.ling.visual.option.themeMode.system' },
  { value: 'light', labelKey: 'settings.ling.visual.option.themeMode.light' },
  { value: 'dark', labelKey: 'settings.ling.visual.option.themeMode.dark' },
];

const themeLabel = (theme: Theme): string => {
  const suffix = theme.metadata.variant === 'dark' ? ' Dark' : ' Light';
  const name = theme.metadata.name;
  return name.endsWith(suffix) ? name.slice(0, -suffix.length) : name;
};

const filterThemes = (themes: Theme[], query: string): Theme[] => {
  const needle = query.trim().toLowerCase();
  if (!needle) return themes;
  const rank = (name: string) => {
    if (name.startsWith(needle)) return 0;
    if (name.split(/[\s()\-_]+/).some((word) => word.startsWith(needle))) return 1;
    return name.includes(needle) ? 2 : -1;
  };
  return themes
    .map((theme) => ({ theme, rank: rank(themeLabel(theme).toLowerCase()) }))
    .filter((entry) => entry.rank >= 0)
    .sort((a, b) => a.rank - b.rank)
    .map((entry) => entry.theme);
};

export function ThemeAppearancePicker() {
  const { t, direction } = useI18n();
  const { isMobile } = useDeviceInfo();
  const installer = useThemePackageInstaller();
  const [dropping, setDropping] = React.useState(false);
  const dropHandlers = {
    onDragOver: (event: React.DragEvent) => {
      if (!event.dataTransfer.types.includes('Files')) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
      setDropping(true);
    },
    onDragLeave: (event: React.DragEvent) => {
      if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) setDropping(false);
    },
    onDrop: (event: React.DragEvent) => {
      if (!event.dataTransfer.types.includes('Files')) return;
      event.preventDefault();
      setDropping(false);
      const file = Array.from(event.dataTransfer.files).find((candidate) => isThemePackageFile(candidate.name));
      if (file) void installer.install(file);
      else toast.error(t('settings.themePackage.error.invalid'));
    },
  };
  const {
    currentTheme,
    customThemeIds,
    deleteImportedTheme,
    themeMode,
    setThemeMode,
    availableThemes,
    lightThemeId,
    darkThemeId,
    setLightThemePreference,
    setDarkThemePreference,
  } = useThemeSystem();
  const layout: ThemeSchematicLayout = isMobile ? 'phone' : 'desktop';

  const chosenVariant = useThemeVariantTabStore((state) => state.variant);
  const setVariant = useThemeVariantTabStore((state) => state.setVariant);
  const [query, setQuery] = React.useState('');

  const themesByVariant = React.useMemo(() => {
    const sorted = [...availableThemes].sort((a, b) => themeLabel(a).localeCompare(themeLabel(b)));
    return {
      light: sorted.filter((theme) => theme.metadata.variant === 'light'),
      dark: sorted.filter((theme) => theme.metadata.variant === 'dark'),
    };
  }, [availableThemes]);

  const selectedLight = themesByVariant.light.find((theme) => theme.metadata.id === lightThemeId) ?? themesByVariant.light[0];
  const selectedDark = themesByVariant.dark.find((theme) => theme.metadata.id === darkThemeId) ?? themesByVariant.dark[0];
  const [editor, setEditor] = React.useState<{ theme: Theme; edit: boolean } | null>(null);
  const { confirm, dialog } = useConfirmDialog();

  React.useEffect(() => subscribeRuntimeEndpointChanged(() => {
    setEditor(null);
  }), []);

  const changeList = (next: ThemeVariant | null) => {
    setQuery('');
    setVariant(next);
  };

  const selectTheme = (theme: Theme) => {
    changeList(null);
    if (theme.metadata.variant === 'light') setLightThemePreference(theme.metadata.id);
    else setDarkThemePreference(theme.metadata.id);
    window.requestAnimationFrame(() => {
      document.querySelector<HTMLElement>(`[data-theme-id="${CSS.escape(theme.metadata.id)}"]`)?.focus({ preventScroll: true });
    });
  };

  const remove = async (theme: Theme) => {
    const isCurrent = captureRuntimeInstance();
    const confirmed = await confirm({
      title: t('settings.themeImport.delete', { name: theme.metadata.name }),
      message: t('settings.themeEditor.deleteHint'),
      action: t('settings.common.actions.delete'),
      destructive: true,
    });
    if (!confirmed || !isCurrent()) return;
    try {
      await deleteImportedTheme(theme.metadata.id);
    } catch {
      toast.error(t('settings.themeImport.deleteError'));
    }
  };

  const exportTheme = async (theme: Theme) => {
    try {
      const file = customThemeIds.includes(theme.metadata.id)
        ? (await downloadThemePackage(theme.metadata.id)).file
        : await createThemeFile(copyTheme(theme));
      await saveFile(file);
    } catch {
      toast.error(t('settings.themePackage.exportError'));
    }
  };

  return (
    <>
      <SettingsSection title={t('settings.ling.visual.section.style')}>
        <SettingsFieldRow
          label={t('settings.ling.visual.section.colorMode')}
          description={t('settings.ling.visual.field.colorModeHint')}
          settingsItem="appearance.color-mode"
        >
          <div role="radiogroup" aria-label={t('settings.ling.visual.section.colorMode')} className="grid w-full max-w-64 grid-cols-3 gap-3 @xl:w-64">
            {MODE_OPTIONS.map((option, index) => {
              const selected = themeMode === option.value;
              return (
                <div
                  key={option.value}
                  role="radio"
                  aria-checked={selected}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setThemeMode(option.value)}
                  onKeyDown={(event) => {
                    if (event.key === ' ' || event.key === 'Enter') {
                      event.preventDefault();
                      setThemeMode(option.value);
                      return;
                    }
                    const forward = direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
                    const backward = direction === 'rtl' ? 'ArrowRight' : 'ArrowLeft';
                    const step = event.key === forward || event.key === 'ArrowDown' ? 1
                      : event.key === backward || event.key === 'ArrowUp' ? -1 : 0;
                    if (!step) return;
                    event.preventDefault();
                    const next = MODE_OPTIONS[(index + step + MODE_OPTIONS.length) % MODE_OPTIONS.length];
                    setThemeMode(next.value);
                    const group = event.currentTarget.parentElement;
                    window.requestAnimationFrame(() => group?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus());
                  }}
                  title={t(option.labelKey)}
                  aria-label={t(option.labelKey)}
                  className={cn(
                    'flex min-w-0 cursor-pointer select-none items-center overflow-hidden rounded-xl border-2 p-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                    selected ? 'border-primary bg-primary/10' : 'border-edge bg-muted hover:border-foreground/40',
                  )}
                >
                  {selectedLight && selectedDark ? (
                    <ThemeSchematic
                      layout={layout}
                      theme={option.value === 'light' ? selectedLight : selectedDark}
                      splitWith={option.value === 'system' ? selectedLight : undefined}
                      className="w-full rounded-lg"
                    />
                  ) : null}
                </div>
              );
            })}
          </div>
        </SettingsFieldRow>
      </SettingsSection>
      <SettingsSection
        title={t('settings.themeEditor.title')}
        info={(
          <>
            <span className="block">{t('settings.ling.visual.field.themeHint')}</span>
            <span className="mt-1 block">{t('settings.ling.visual.field.themeImportInfoTooltip')}</span>
            <span className="mt-1 block">{t('settings.themeImport.catalogHint')}</span>
          </>
        )}
        headerAction={(
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              aria-label={t('settings.themeEditor.create')}
              title={t('settings.themeEditor.create')}
              className="w-7 px-0 @xl:w-auto @xl:px-2"
              onClick={() => setEditor({ theme: currentTheme, edit: false })}
            >
              <Icon name="add" className="size-3.5" />
              <span className="hidden @xl:inline">{t('settings.themeEditor.create')}</span>
            </Button>
            <ThemeImportButton installer={installer} />
          </div>
        )}
      >
        {installer.dialog}
        {dialog}
        {editor && (
          <ThemePaletteDialog
            {...editor}
            custom={customThemeIds.includes(editor.theme.metadata.id)}
            onClose={() => setEditor(null)}
          />
        )}
        <div className="relative space-y-6 pt-4" {...dropHandlers}>
          {dropping && (
            <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-xl border-2 border-dashed border-primary bg-background px-4 text-center typography-ui-label text-foreground">
              {t('settings.themePackage.drop')}
            </div>
          )}
          {(['light', 'dark'] as const).map((variant) => {
            const expanded = chosenVariant === variant;
            const selected = variant === 'light' ? selectedLight : selectedDark;
            const label = t(variant === 'light' ? 'settings.ling.visual.field.lightTheme' : 'settings.ling.visual.field.darkTheme');
            const icon = variant === 'light' ? 'sun' : 'moon';
            const themes = themesByVariant[variant];
            const featured = featuredThemes(themes, selected, customThemeIds);
            const visible = expanded ? filterThemes([...new Set([...featured, ...themes])], query) : featured;
            return (
              <div
                key={variant}
                data-settings-item={`appearance.${variant}-theme`}
                onKeyDown={(event) => {
                  if (event.key !== 'Escape' || event.nativeEvent.isComposing || event.defaultPrevented) return;
                  if (!expanded) return;
                  event.stopPropagation();
                  changeList(null);
                  event.currentTarget.querySelector<HTMLButtonElement>('button[aria-expanded]')?.focus();
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 typography-ui-label text-foreground">
                    <Icon name={icon} className="size-4 shrink-0 text-muted-foreground" />
                    {label}
                  </h3>
                  <Button variant="ghost" size="sm" aria-expanded={expanded} aria-pressed={expanded}
                    onClick={() => changeList(expanded ? null : variant)}>
                    {t(expanded ? 'settings.themeEditor.collapse' : 'settings.themeEditor.more')}
                    <Icon name={expanded ? 'arrow-up-s' : 'arrow-down-s'} className="size-4" />
                  </Button>
                </div>
                {expanded && (
                  <SettingsCardSearch value={query} onChange={setQuery} placeholder={t('settings.themeImport.search')} compact className="my-2" />
                )}
                {visible.length === 0 && expanded && query.trim() && (
                  <p role="status" className="py-6 text-center typography-ui-label text-muted-foreground">
                    {t('settings.ling.visual.field.noThemesMatch', { query: query.trim() })}
                  </p>
                )}
                <div
                  role="listbox"
                  aria-label={label}
                  className={cn('grid grid-cols-3 gap-x-2 gap-y-3 py-2 @xl:grid-cols-6', expanded && 'max-h-80 overflow-y-auto')}
                >
                  {visible.map((theme, index) => {
                    const id = theme.metadata.id;
                    const custom = customThemeIds.includes(id);
                    const active = id === selected?.metadata.id;
                    const name = themeLabel(theme);
                    return (
                      <ContextMenu key={id}>
                        <ContextMenuTrigger
                          render={<button type="button" />}
                          role="option"
                          aria-selected={active}
                          title={name}
                          data-theme-id={id}
                          tabIndex={active || (index === 0 && !visible.includes(selected)) ? 0 : -1}
                          className="group flex min-w-0 cursor-pointer flex-col items-center gap-2 rounded-xl px-1 pt-2 pb-1 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                          onClick={() => selectTheme(theme)}
                          onKeyDown={(event) => {
                            const move = (key: string) => {
                              const grid = event.currentTarget.parentElement;
                              if (!grid) return;
                              const columns = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
                              const forward = direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
                              const offset = key === 'ArrowDown' ? columns : key === 'ArrowUp' ? -columns : key === forward ? 1 : -1;
                              const next = key === 'Home' ? 0 : key === 'End' ? visible.length - 1 : index + offset;
                              const target = grid.querySelectorAll<HTMLElement>('[role="option"]')[next];
                              target?.focus();
                            };
                            if (handleDropdownNavigationKey(event, move)) return;
                            if (['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
                              event.preventDefault();
                              move(event.key);
                            }
                            if (custom && (event.key === 'Delete' || event.key === 'Backspace')) {
                              event.preventDefault();
                              void remove(theme);
                            }
                          }}
                        >
                          <span
                            aria-hidden
                            className={cn('relative size-12 rounded-full shadow-sm ring-1 ring-edge transition-transform group-hover:scale-105 motion-reduce:transition-none',
                              active && 'ring-2 ring-primary ring-offset-3 ring-offset-background')}
                            style={{ background: swatchPaint(theme) }}
                          >
                            {active && (
                              <span className="absolute -end-1 -bottom-1 grid size-5 place-items-center rounded-full border border-edge bg-background text-foreground shadow-sm">
                                <Icon name={icon} className="size-3" />
                              </span>
                            )}
                          </span>
                          <span dir="auto" className={cn('max-w-full truncate typography-meta', active ? 'font-medium text-foreground' : 'text-muted-foreground')}>{name}</span>
                        </ContextMenuTrigger>
                        <ContextMenuContent>
                          {custom && <ContextMenuItem onClick={() => setEditor({ theme, edit: true })}>{t('settings.themeEditor.edit')}</ContextMenuItem>}
                          <ContextMenuItem onClick={() => setEditor({ theme, edit: false })}>{t('settings.common.actions.duplicate')}</ContextMenuItem>
                          <ContextMenuItem onClick={() => void exportTheme(theme)}>{t('settings.themeEditor.export')}</ContextMenuItem>
                          {custom && <ContextMenuItem onClick={() => void remove(theme)}>{t('settings.common.actions.delete')}</ContextMenuItem>}
                        </ContextMenuContent>
                      </ContextMenu>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </SettingsSection>
    </>
  );
}

const FEATURED = ['ling', 'osaka-jade-refined', 'github', 'catppuccin', 'everforest', 'rosepine'];

function featuredThemes(themes: Theme[], selected: Theme | undefined, customIds: string[]) {
  const presets = FEATURED.flatMap((key) => themes.filter(({ metadata }) => metadata.id === key || metadata.id === `${key}-${metadata.variant}`));
  const featured = [...new Set([...themes.filter(({ metadata }) => customIds.includes(metadata.id)), ...presets, ...themes])].slice(0, 6);
  if (selected && !featured.includes(selected)) featured[featured.length - 1] = selected;
  return featured;
}

function swatchPaint({ colors, metadata }: Theme) {
  const { surface, primary, syntax } = colors;
  const dark = metadata.variant === 'dark';
  return [
    `radial-gradient(ellipse at ${dark ? '24% 82%' : '74% 18%'}, ${primary.base}, transparent 76%)`,
    `radial-gradient(ellipse at ${dark ? '85% 0%' : '10% 95%'}, color-mix(in oklab, ${syntax.base.keyword} 46%, ${surface.muted}), transparent 72%)`,
    `linear-gradient(135deg, ${surface.muted}, ${surface.background})`,
  ].join(', ');
}
