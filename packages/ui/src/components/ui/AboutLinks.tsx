import React from 'react';
import { Icon } from '@/components/icon/Icon';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import { openExternalUrl } from '@/lib/url';

const REPOSITORY_URL = 'https://github.com/aqcool/ling-desktop';

export const AboutLinks: React.FC = () => {
  const { t } = useI18n();

  return (
    <div className="flex flex-wrap items-center justify-center gap-1">
      <Button type="button" variant="ghost" size="sm" onClick={() => void openExternalUrl(REPOSITORY_URL)}>
        <Icon name="github" className="size-4" />
        {t('aboutDialog.actions.repository')}
      </Button>
      <Button type="button" variant="ghost" size="sm" onClick={() => void openExternalUrl(`${REPOSITORY_URL}/issues`)}>
        <Icon name="external-link" className="size-4" />
        {t('aboutDialog.actions.feedback')}
      </Button>
    </div>
  );
};
