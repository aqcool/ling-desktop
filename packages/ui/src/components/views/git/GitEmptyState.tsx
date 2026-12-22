import React from 'react';
import { Button } from '@/components/ui/button';
import { ContentState } from '@/components/ui/content-state';
import { Icon } from "@/components/icon/Icon";
import { useI18n } from '@/lib/i18n';
import { useGitCleanLine } from './useGitCleanLine';

interface GitEmptyStateProps {
  onOpenStashes?: () => void;
}

export const GitEmptyState: React.FC<GitEmptyStateProps> = ({ onOpenStashes }) => {
  const { t } = useI18n();
  const description = useGitCleanLine(t('gitView.empty.cleanDescription'));
  return (
    <ContentState
      className="h-auto flex-none px-4 py-10"
      icon={<Icon name="git-commit" className="size-10 text-muted-foreground/70" />}
      title={t('gitView.empty.cleanTitle')}
      description={description}
      actions={onOpenStashes ? (
        <Button variant="outline" size="sm" onClick={onOpenStashes}>
          <Icon name="archive-stack" className="size-4" />
          {t('gitView.stashes.title')}
        </Button>
      ) : null}
    />
  );
};
