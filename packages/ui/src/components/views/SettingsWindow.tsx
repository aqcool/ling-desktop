import React from 'react';
import { createPortal } from 'react-dom';
import { hasOpenDropdown } from '@/hooks/keyboard-shortcut-dom';
import { useI18n } from '@/lib/i18n';
import { registerCloseTabTarget } from '@/lib/closeTabTarget';
import { cn } from '@/lib/utils';
import { SettingsView } from './SettingsView';
import { useSettingsOverlayContainer } from './settingsOverlayContainer';

interface SettingsWindowProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const SettingsWindow: React.FC<SettingsWindowProps> = ({ open, onOpenChange }) => {
  const { t } = useI18n();
  const pageRef = React.useRef<HTMLElement>(null);
  const container = useSettingsOverlayContainer((state) => state.container);

  React.useLayoutEffect(() => {
    if (!open) {
      useSettingsOverlayContainer.setState({ container: null });
      return;
    }
    const previous = document.activeElement;
    const page = pageRef.current;
    (page?.querySelector<HTMLElement>('[data-settings-search]') ?? page)?.focus({ preventScroll: true });
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    return registerCloseTabTarget(() => {
      if (!hasOpenDropdown()) onOpenChange(false);
    }, pageRef, 1);
  }, [onOpenChange, open]);

  if (!open) return null;
  const page = (
    <main
      ref={pageRef}
      tabIndex={-1}
      aria-label={t('settings.view.home.title')}
      data-page-scroll-lock="true"
      className={cn('oc-workspace min-w-0 flex-1 overflow-hidden outline-none', container && 'fixed inset-0 z-50 pointer-events-auto')}
    >
      <SettingsView onClose={() => onOpenChange(false)} isWindowed />
    </main>
  );
  return container ? createPortal(page, container) : page;
};
