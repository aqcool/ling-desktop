import { NumberInput } from '@/components/ui/number-input';

export function SettingsAmount({ label, value, unit, min, max, step, onChange, live }: {
  label: string;
  value: number;
  unit?: '%' | '×';
  live?: boolean;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  const percent = unit === '%';
  const scale = percent ? 100 : 1;
  const update = (next: number) => onChange(next / scale);
  return (
    <div className="flex shrink-0 items-center gap-2">
      <NumberInput
        hideDesktopButtons
        deferExternalValueWhileFocused
        aria-label={unit ? `${label} (${unit})` : label}
        inputMode={percent ? 'numeric' : 'decimal'}
        value={percent ? Number((value * 100).toFixed(2)) : value}
        min={min * scale}
        max={max * scale}
        step={step * scale}
        onValueChange={update}
        onValuePreview={live ? update : undefined}
        className="w-16 typography-ui-label"
      />
      <span className="typography-meta w-4 text-end tabular-nums text-muted-foreground" aria-hidden="true">{unit}</span>
    </div>
  );
}
