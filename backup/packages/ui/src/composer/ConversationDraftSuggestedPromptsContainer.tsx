import { useSettings } from "@/hooks/useSettingService.js";
import { useOnboardingRecordService } from "@/hooks/useOnboardingRecordService.js";
import {
  advanceRecommendedPromptPane,
  getRecommendedPromptsForPane,
  getRecommendedPromptsRevision,
  registerRecommendedPromptPane,
  subscribeRecommendedPrompts,
  unregisterRecommendedPromptPane,
} from "@/composer/featureSuggestedPromptRotation.js";
import { useEffect, useId, useMemo, useState, useSyncExternalStore } from "react";

import { toast } from "@/components/ui/toast.js";

import { useLingIntl } from "@/i18n/IntlProvider.js";
import { logger } from "@/logger.js";

import { useLingSessionStore } from "@/store/lingSessionStore.js";
import { ConversationDraftSuggestedPrompts } from "@/composer/ConversationDraftSuggestedPrompts.js";
import { resolveDraftSuggestedPromptText } from "@/composer/draftSuggestedPromptItems.js";
import { DRAFT_SUGGESTED_PROMPT_NAVIGATE_AUTOMATIONS } from "@/composer/draftSuggestedPromptItems.js";

type Props = {
  className?: string;
  workspacePath: string;
  workspaceIdentity?: string;
  remoteSessionId?: string;
  isDesktop?: boolean;
  isWebRemoteControl?: boolean;
};

export function ConversationDraftSuggestedPromptsContainer({
  className,
  workspacePath,
  workspaceIdentity,
}: Props) {
  const { intl, locale } = useLingIntl();

  const { update } = useSettings();
  const onboardingRecordService = useOnboardingRecordService();
  const recommendationPaneId = useId();
  useSyncExternalStore(subscribeRecommendedPrompts, getRecommendedPromptsRevision);
  useEffect(() => {
    registerRecommendedPromptPane(recommendationPaneId);
    return () => unregisterRecommendedPromptPane(recommendationPaneId);
  }, [recommendationPaneId]);
  const recommendedItems = getRecommendedPromptsForPane(recommendationPaneId);
  const [closing, setClosing] = useState(false);
  const closeRecommendations = async () => {
    setClosing(true);
    try {
      // 关闭按钮与引导、设置页共用持久化设置，避免另一份本地开关重新显示推荐。
      await update({ proactiveSuggestionsEnabled: false });
      // 手动修改反向回写 record，换号同步时不会把已关闭的推荐复活；失败不阻塞关闭流程。
      await onboardingRecordService
        ?.updateRecordPreferences({ proactiveSuggestionsEnabled: false })
        .catch((cause: unknown) => {
          logger.warn("[suggested-prompts] 回写引导记录失败", { error: String(cause) });
        });
    } catch (error) {
      logger.warn("[suggested-prompts] 关闭推荐失败", { error: String(error) });
      toast(intl.formatMessage({ id: "chat.officeSuggestions.closeError" }));
    } finally {
      setClosing(false);
    }
  };
  const items = useMemo(
    () =>
      recommendedItems.filter(
        (item) =>
          !item.plugin && !item.actions?.includes(DRAFT_SUGGESTED_PROMPT_NAVIGATE_AUTOMATIONS),
      ),
    [recommendedItems],
  );

  return (
    <div data-v4-draft-suggested-prompts-slot="true" className={className}>
      <ConversationDraftSuggestedPrompts
        items={items}
        layout="list"
        onSelect={(item) => {
          useLingSessionStore
            .getState()
            .requestComposerTextInsert(
              workspacePath,
              resolveDraftSuggestedPromptText(item.prompt, locale),
              workspaceIdentity,
            );
        }}
        onRefresh={() => advanceRecommendedPromptPane(recommendationPaneId)}
        onClose={closeRecommendations}
        disabled={closing}
      />
    </div>
  );
}
