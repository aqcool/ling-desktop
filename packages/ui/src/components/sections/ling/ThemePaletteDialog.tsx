import React from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useThemeSystem } from '@/contexts/useThemeSystem';
import { useI18n } from '@/lib/i18n';
import { captureRuntimeInstance } from '@/lib/runtime-switch';
import { toHexColor } from '@/lib/theme/color';
import { requireTheme, themeSchema } from '@/lib/theme/definition';
import { ThemeImportError } from '@/lib/theme/importErrors';
import { copyTheme, createThemeFile, inspectThemePackage, readThemeForEditing } from '@/lib/theme/themePackage';
import type { Theme } from '@/types/theme';
import { ThemeSchematic } from './ThemeSchematic';
import { themePackageErrorKey } from './useThemePackageInstaller';

type Draft = Awaited<ReturnType<typeof readThemeForEditing>>;

export function ThemePaletteDialog({ theme, custom, edit, onClose }: {
  theme: Theme;
  custom: boolean;
  edit: boolean;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { importTheme } = useThemeSystem();
  const [isCurrent] = React.useState(captureRuntimeInstance);
  const [draft, setDraft] = React.useState<Draft | null>(() => custom ? null : { source: copyTheme(theme), assets: {}, replace: null });
  const [name, setName] = React.useState(edit ? theme.metadata.name : `${theme.metadata.name} (2)`);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<ThemeImportError | null>(null);
  const preview = React.useMemo(() => draft ? requireTheme(draft.source) : theme, [draft, theme]);

  React.useEffect(() => {
    if (!custom) return;
    let cancelled = false;
    void readThemeForEditing(theme, edit).then((loaded) => {
      if (cancelled || !isCurrent()) return;
      if (edit) setName(loaded.replace ? loaded.source.metadata.name : `${loaded.source.metadata.name} (2)`);
      setDraft(loaded);
    }).catch((reason) => {
      if (!cancelled) setError(reason instanceof ThemeImportError ? reason : new ThemeImportError('download'));
    });
    return () => { cancelled = true; };
  }, [custom, edit, isCurrent, theme]);

  const save = async () => {
    if (!draft || saving || !name.trim() || !isCurrent()) return;
    setSaving(true);
    setError(null);
    try {
      const { source, assets, replace } = draft;
      const file = await createThemeFile({ ...source, metadata: { ...source.metadata, name: name.trim() } }, assets);
      if (!isCurrent()) return;
      const { conflict, digest, theme: inspected } = await inspectThemePackage(file);
      if (!themeSchema.safeParse(inspected).success) throw new ThemeImportError('invalid');
      if (!isCurrent()) return;
      if (conflict?.locked || conflict?.id !== replace?.id || conflict?.revision !== replace?.revision) {
        throw new ThemeImportError('changed');
      }
      const result = await importTheme({ package: file, digest, replace }, { activate: replace ? false : 'preference' });
      toast.success(t('settings.themePackage.success', { name: result.metadata.name }));
      onClose();
    } catch (reason) {
      setError(reason instanceof ThemeImportError ? reason : new ThemeImportError('save'));
    } finally {
      setSaving(false);
    }
  };

  const colors = draft?.source.colors;
  const syntax = preview.colors.syntax.base;
  const field = (label: string, value: string, change: (next: string) => void) => (
    <label key={label} className="flex min-w-0 cursor-pointer items-center justify-between gap-2 typography-ui-label">
      {label}
      <span className="relative flex shrink-0 items-center gap-2 rounded-lg border border-edge px-2 py-1 focus-within:ring-2 focus-within:ring-ring">
        <span className="size-4 rounded-full ring-1 ring-edge" style={{ backgroundColor: value }} />
        <span dir="ltr" className="max-w-20 truncate font-mono typography-meta">{toHexColor(value) ?? value}</span>
        <input type="color" aria-label={label} value={toHexColor(value)?.slice(0, 7)} disabled={saving}
          className="absolute inset-0 size-full cursor-pointer opacity-0" onChange={(event) => change(event.target.value)} />
      </span>
    </label>
  );
  const update = (patch: Partial<NonNullable<typeof colors>>) => {
    if (!draft) return;
    setDraft({ ...draft, source: { ...draft.source, colors: { ...draft.source.colors, ...patch } } });
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose(); }}>
      <DialogContent className="max-w-xl" showCloseButton={!saving}>
        <DialogHeader>
          <DialogTitle>{t((draft ? draft.replace : edit) ? 'settings.themeEditor.edit' : 'settings.themeEditor.create')}</DialogTitle>
          <DialogDescription>
            {t(theme.metadata.variant === 'light' ? 'settings.ling.visual.field.lightTheme' : 'settings.ling.visual.field.darkTheme')}
            {' · '}{theme.metadata.name}
          </DialogDescription>
        </DialogHeader>
        {colors && (
          <>
            <div className="flex items-center gap-4">
              <ThemeSchematic layout="desktop" theme={preview} className="w-1/3 rounded-lg border border-edge" />
              <label className="min-w-0 flex-1 space-y-2 typography-ui-label">
                {t('settings.themeEditor.name')}
                <Input value={name} disabled={saving} onChange={(event) => setName(event.target.value)} />
              </label>
            </div>
            <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {field(t('settings.themeEditor.accent'), colors.primary.base, (base) => update({ primary: { ...colors.primary, base } }))}
              {(['background', 'muted', 'foreground', 'mutedForeground'] as const).map((key) =>
                field(t(`settings.themeEditor.${key}`), colors.surface[key], (value) => update({ surface: { ...colors.surface, [key]: value } })))}
              {field(t('settings.themeEditor.border'), colors.interactive.border, (border) => update({ interactive: { ...colors.interactive, border } }))}
            </div>
            <h3 className="border-t border-edge pt-4 typography-ui-label font-medium">{t('settings.themeEditor.syntax')}</h3>
            <code dir="ltr" className="rounded-lg px-3 py-2 typography-meta" style={{ background: syntax.background, color: syntax.foreground }}>
              <span style={{ color: syntax.keyword }}>const</span> theme = <span style={{ color: syntax.string }}>"ling"</span> <span style={{ color: syntax.comment }}>// {name}</span>
            </code>
            <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {(['keyword', 'string', 'comment'] as const).map((key) =>
                field(t(`settings.themeEditor.${key}`), syntax[key], (value) => update({
                  syntax: { ...colors.syntax, base: { ...colors.syntax.base, [key]: value } },
                })))}
            </div>
          </>
        )}
        {error && <p role="alert" className="typography-ui-label text-destructive">{t(error.code === 'changed' ? 'settings.themeEditor.changed' : themePackageErrorKey(error.code))}</p>}
        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={onClose}>{t('settings.common.actions.cancel')}</Button>
          <Button disabled={saving || !draft || !name.trim()} onClick={() => void save()}>
            {t(saving ? 'settings.common.actions.saving' : 'settings.common.actions.saveChanges')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
