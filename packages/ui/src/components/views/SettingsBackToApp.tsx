import { Icon } from '@/components/icon/Icon';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export const SettingsBackToApp = ({ onClick, inTitlebar }: { onClick: () => void; inTitlebar: boolean }) => {
  const { t } = useI18n();
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'mx-2 flex h-8 shrink-0 items-center gap-2 rounded-lg px-2 typography-ui-label font-medium text-foreground hover:bg-interactive-hover focus-visible:ring-2 focus-visible:ring-ring',
        inTitlebar && 'app-region-no-drag absolute inset-s-0 top-[calc(var(--oc-header-height)/2)] z-40 -translate-y-1/2',
      )}
    >
      <Icon name="arrow-left" className="size-4 rtl:rotate-180" />
      {t('settings.view.actions.backToApp')}
    </button>
  );
};
