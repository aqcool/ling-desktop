'use dom';
import type { DOMProps } from 'expo/dom';

type Control =
  | { type: 'date' | 'datetime-local' }
  | { type: 'range'; min: number; max: number; step: number; unit?: string };
export default function ChatValue({
  control,
  label,
  value,
  dark,
  change,
}: {
  dom?: DOMProps;
  control: Control;
  label: string;
  value: string;
  dark: boolean;
  change: (value: string) => Promise<void>;
}) {
  const color = dark ? 'white' : 'black';
  return (
    <label style={{ display: 'grid', gap: 6, font: '16px system-ui', color, colorScheme: dark ? 'dark' : 'light' }}>
      <span>
        {label}
        {control.type === 'range' ? ' · ' + value + (control.unit ?? '') : ''}
      </span>
      <input
        style={{ width: '100%', boxSizing: 'border-box', height: 40, font: 'inherit', accentColor: color }}
        type={control.type}
        {...(control.type === 'range' ? { min: control.min, max: control.max, step: control.step } : {})}
        defaultValue={value}
        onChange={(e) => {
          if (e.currentTarget.validity.valid) void change(e.currentTarget.value);
        }}
      />
    </label>
  );
}
