import * as React from 'react';
import { Checkbox as BaseCheckbox } from '@base-ui/react/checkbox';
import { cn } from '@/lib/utils';
import { Icon } from "@/components/icon/Icon";

interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  indeterminate?: boolean;
  ariaLabel?: string;
  className?: string;
  iconClassName?: string;
  size?: 'sm' | 'default';
}

function checkboxClassName(isOn: boolean, className?: string) {
  return cn(
    'group/checkbox relative flex shrink-0 self-center items-center justify-center rounded-xs border outline-none',
    'size-3.5 min-h-3.5 min-w-3.5',
    '[--choice-border:color-mix(in_srgb,var(--foreground)_40%,var(--interactive-border))]',
    'transition-[background-color,border-color,box-shadow] duration-200 ease-out',
    isOn
      ? 'border-[color:color-mix(in_srgb,var(--foreground)_60%,var(--interactive-border))] bg-transparent shadow-none hover:bg-[var(--interactive-hover)]'
      : 'border-[var(--choice-border)] bg-transparent shadow-none hover:bg-[var(--interactive-hover)] hover:border-[var(--choice-border)]',
    'focus-visible:ring-2 focus-visible:ring-[var(--interactive-focus-ring)] focus-visible:ring-offset-1 focus-visible:ring-offset-transparent',
    'disabled:cursor-not-allowed disabled:opacity-50',
    className,
  );
}

export function CheckboxMark({ checked }: { checked: boolean }) {
  return (
    <span aria-hidden className={checkboxClassName(checked)}>
      {checked && <Icon name="check" className="size-2.5 text-foreground" />}
    </span>
  );
}

export const Checkbox = React.memo<CheckboxProps>(function Checkbox({
  checked,
  onChange,
  disabled = false,
  indeterminate,
  ariaLabel,
  className,
  iconClassName,
}) {
  const iconSize = 'size-2.5 min-h-2.5 min-w-2.5';
  const isOn = checked || Boolean(indeterminate);
  return (
    <span className="contents" onClick={(event) => event.stopPropagation()}>
      <BaseCheckbox.Root
        checked={checked}
        onCheckedChange={(next) => onChange(Boolean(next))}
        disabled={disabled}
        indeterminate={indeterminate}
        aria-label={ariaLabel}
        className={checkboxClassName(isOn, className)}
      >
        <BaseCheckbox.Indicator
          keepMounted
          className={cn(
            'flex items-center justify-center text-foreground',
            'data-[unchecked]:hidden',
            iconClassName,
          )}
        >
          {indeterminate ? (
            <Icon name="subtract" className={iconSize} />
          ) : (
            <Icon name="check" className={iconSize} />
          )}
        </BaseCheckbox.Indicator>
      </BaseCheckbox.Root>
    </span>
  );
});
