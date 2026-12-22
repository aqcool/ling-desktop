import React from 'react';
import { ActivityOrb } from '@/components/activity/ActivityOrb';
import { ComposerBeam } from '@/components/activity/ComposerBeam';
import { SessionBeam } from '@/components/activity/SessionBeam';
import { colors } from '@/components/activity/animation';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import { defaultVisuals, palettes, rowStyles, useActivityVisuals, type Palette } from '@/stores/useActivityVisuals';
import { SettingsAmount } from '../shared/SettingsAmount';
import {
  SettingsCheckboxRow, SettingsChipGroup, SettingsFieldRow, SettingsSection,
} from '../shared/SettingsSection';

const phases = ['thinking', 'search', 'working', 'composing', 'delegate'] as const;

function EffectAmount({ kind, value, onChange }: {
  kind: 'speed' | 'glow' | 'thickness';
  value: number;
  onChange: (value: number) => void;
}) {
  const { t } = useI18n();
  const label = t(`activityVisuals.${kind}`);
  const glow = kind === 'glow';
  return (
    <SettingsFieldRow label={label}>
      <SettingsAmount
        live
        label={label}
        value={value}
        unit={glow ? '%' : '×'}
        min={glow ? 0 : kind === 'speed' ? 0.25 : 0.5}
        max={glow ? 1 : 2}
        step={glow ? 0.05 : 0.25}
        onChange={onChange}
      />
    </SettingsFieldRow>
  );
}

function PalettePicker<T extends 'sync' | 'theme' | Palette>({ value, options, onChange }: {
  value: T; options: readonly T[]; onChange: (next: T) => void;
}) {
  const { t } = useI18n();
  const renderPalette = (id: 'sync' | 'theme' | Palette) => (
    <span className="inline-flex items-center gap-1.5">
      {id !== 'sync' && id !== 'theme' && (
        <span aria-hidden className="h-2 w-4 shrink-0 rounded-full text-primary"
          style={{ background: 'linear-gradient(90deg, ' + colors[id].join(', ') + ')' }} />
      )}
      {id === 'gemini' ? 'Gemini' : t(`activityVisuals.${id}`)}
    </span>
  );
  const label = t('activityVisuals.palette');
  return (
    <SettingsFieldRow label={label} controlClassName="@xl:max-w-[85%]">
      <SettingsChipGroup<T>
        aria-label={label}
        value={value}
        onChange={onChange}
        options={options.map((id) => ({ value: id, label: renderPalette(id) }))}
      />
    </SettingsFieldRow>
  );
}

export function ActivityVisualSettings({ composer }: { composer: boolean }) {
  const { t } = useI18n();
  const s = useActivityVisuals();
  const set = useActivityVisuals.setState;
  const group = (id: 'sidebar' | 'orb' | 'composer', content: React.ReactNode) => (
    <SettingsSection settingsItem={`appearance.activity-${id}`} contentClassName="flex flex-col gap-2">
      <SettingsCheckboxRow checked={s[id]} onChange={(checked) => set({ [id]: checked })} label={t(`activityVisuals.${id}`)} />
      {s[id] && content}
    </SettingsSection>
  );
  return (
    <>
      {group('sidebar', <>
        <div className="typography-meta relative my-2 rounded-md bg-foreground/5 px-3 py-2">
          {t('chat.workStatus.subagent.working')}
          <SessionBeam waiting={false} />
        </div>
        <SettingsFieldRow label={t('activityVisuals.style')}>
          <SettingsChipGroup
            aria-label={t('activityVisuals.style')}
            value={s.rowStyle}
            options={rowStyles.map((value) => ({ value, label: t(`activityVisuals.${value}`) }))}
            onChange={(rowStyle) => set({ rowStyle })}
          />
        </SettingsFieldRow>
        <PalettePicker value={s.rowPalette} options={['sync', ...palettes] as const} onChange={(rowPalette) => set({ rowPalette })} />
        <EffectAmount kind="speed" value={s.rowSpeed} onChange={(rowSpeed) => set({ rowSpeed })} />
        <EffectAmount kind="glow" value={s.rowGlow} onChange={(rowGlow) => set({ rowGlow })} />
      </>)}
      {group('orb', <>
        <div className="flex flex-wrap justify-evenly gap-3 py-3">
          {phases.map((phase) => (
            <div key={phase} className="typography-meta flex flex-col items-center gap-2 text-muted-foreground">
              <ActivityOrb phase={phase} />
              {t(`activityVisuals.${phase}`)}
            </div>
          ))}
        </div>
        <PalettePicker value={s.orbPalette} options={['theme', ...palettes] as const} onChange={(orbPalette) => set({ orbPalette })} />
        <EffectAmount kind="speed" value={s.orbSpeed} onChange={(orbSpeed) => set({ orbSpeed })} />
      </>)}
      {composer && group('composer', <>
        <div className="oc-composer-frame my-2">
          <div className="oc-composer-surface oc-composer-sheen typography-meta relative rounded-[var(--oc-composer-radius)] bg-background px-4 py-5 text-muted-foreground">
            {t('chat.chatInput.placeholder.chatCompact')}
            <ComposerBeam active waiting={false} />
          </div>
        </div>
        <PalettePicker value={s.palette} options={palettes} onChange={(palette) => set({ palette })} />
        <EffectAmount kind="speed" value={s.speed} onChange={(speed) => set({ speed })} />
        <EffectAmount kind="thickness" value={s.thickness} onChange={(thickness) => set({ thickness })} />
        <EffectAmount kind="glow" value={s.glow} onChange={(glow) => set({ glow })} />
      </>)}
      <div className="flex justify-end">
        <Button type="button" variant="ghost" size="sm" onClick={() => set(defaultVisuals)}>{t('activityVisuals.reset')}</Button>
      </div>
    </>
  );
}
