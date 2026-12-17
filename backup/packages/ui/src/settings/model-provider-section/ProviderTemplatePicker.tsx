import type { ProviderSettingsView } from "@ling/services";
import {
  ArrowLeftIcon,
  CheckIcon,
  ChevronRightIcon,
  KeyRoundIcon,
  OrbitIcon,
  PlusIcon,
  UserRoundIcon,
} from "lucide-react";
import { resolveProviderTemplateName } from "@ling/provider";
import { toZhOrEnLocale } from "@ling/shared";
import { useState, type ReactNode } from "react";
import {
  TID_MODEL_PROVIDER_TEMPLATE_BACK_BUTTON,
  TID_MODEL_PROVIDER_TEMPLATE_ITEM,
  TID_MODEL_PROVIDER_TEMPLATE_PICKER,
  testId,
} from "@ling/shared/test-ids";
import { ActionButton, Button } from "@/components/ui/button.js";
import { SettingsSearchInput } from "../SettingsSearchInput.js";
import { cn } from "@/components/lib/utils.js";
import { fuzzyMatch } from "./utils.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import { logger } from "@/logger.js";
import { ProviderLogo } from "./ProviderLogo.js";
import { useProviderDetailFeedback } from "./ProviderDetailFeedback.js";

export type ProviderLoginMethod = "oauth" | "api-key";
type Template = ProviderSettingsView["providerTemplates"][number];
function authOf({ config }: Template) {
  return config.access?.type === "api-key" ? config.access.piAuth : undefined;
}

// Pi 的登录菜单优先展示 Radius 和 OpenRouter，其余供应商按显示名排列。
function rank({ templateId }: Template) {
  return templateId === "radius" ? 0 : templateId === "openrouter" ? 1 : 2;
}

type ProviderTemplateCreate = (templateId: string, method: ProviderLoginMethod) => Promise<void>;
type CustomProviderCreate = (label: string) => Promise<void>;

export function ProviderTemplatePicker({
  templates,
  onBack,
  onCreateFromTemplate,
  onCreateCustom,
  creating,
}: {
  templates: ProviderSettingsView["providerTemplates"];
  onBack: () => void;
  onCreateFromTemplate: ProviderTemplateCreate;
  onCreateCustom: CustomProviderCreate;
  creating: boolean;
}) {
  const { intl, locale } = useLingIntl();
  const { dismissFeedback, showFeedback } = useProviderDetailFeedback();
  const customLabel = intl.formatMessage({ id: "settings.modelProvider.newProviderName" });
  const createWithFeedback = async (create: () => Promise<void>) => {
    const feedbackKey = "provider-template-create";
    dismissFeedback(feedbackKey);
    try {
      await create();
    } catch (error) {
      // Template 创建失败过去只写日志，用户留在选择页却看不到任何结果。
      // 失败继续留在当前页，并复用详情栏底部反馈横幅提供同一次创建的重试入口。
      // 完整 Schema issues 只进入统一 UI 日志；横幅保持可读摘要，避免原始数组撑满详情区。
      logger.error("[ProviderTemplatePicker] 创建供应商失败", error);
      const retry = () => void createWithFeedback(create);
      showFeedback({
        key: feedbackKey,
        state: "failure",
        message: intl.formatMessage({ id: "settings.modelProvider.templateCreateFailed" }),
        actionLabel: intl.formatMessage({ id: "settings.modelProvider.templateCreateRetry" }),
        onAction: retry,
        dismissible: true,
      });
    }
  };
  const [method, setMethod] = useState<ProviderLoginMethod | null>(null);
  const [query, setQuery] = useState("");
  const radius = templates.find((t) => t.templateId === "radius" && authOf(t)?.oauthLabel);
  const back = () => {
    if (!method) return onBack();
    setMethod(null);
    setQuery("");
  };
  const select = (id: string, via: ProviderLoginMethod) =>
    void createWithFeedback(() => onCreateFromTemplate(id, via));
  const accountLabel = intl.formatMessage({ id: "settings.modelProvider.accountLogin" });
  const keyLabel = intl.formatMessage({ id: "settings.modelProvider.keyLogin" });
  const searchLabel = intl.formatMessage({ id: "settings.modelProvider.searchProviders" });
  const matches = method
    ? templates
        .filter((t) => (method === "oauth" ? authOf(t)?.oauthLabel : authOf(t)?.apiKey))
        .map((template) => ({
          template,
          name: resolveProviderTemplateName(template.templateId, template, toZhOrEnLocale(locale)),
        }))
        .filter(
          ({ template, name }) => fuzzyMatch(name, query) || fuzzyMatch(template.templateId, query),
        )
        .sort((a, b) => rank(a.template) - rank(b.template) || a.name.localeCompare(b.name))
    : [];

  const status = (template: Template, via: ProviderLoginMethod) => {
    const auth = authOf(template);
    if (!auth) return null;
    const configured = auth.configured ?? (auth.usingOAuth || auth.storedKey);
    const sameMethod = auth.usingOAuth === (via === "oauth");
    const label = !configured
      ? auth.storedKey
        ? "keyUnavailable"
        : "notConfigured"
      : sameMethod
        ? "configured"
        : auth.usingOAuth
          ? "hasAccount"
          : "hasKey";
    return (
      <span
        className={cn(
          "flex shrink-0 items-center gap-1 text-ui-sm text-foreground-subtle",
          configured && sameMethod && "text-success",
        )}
      >
        {configured && sameMethod && <CheckIcon aria-hidden="true" className="size-3.5" />}
        {intl.formatMessage({ id: `settings.modelProvider.${label}` })}
      </span>
    );
  };

  return (
    <section
      className="space-y-4"
      data-testid={TID_MODEL_PROVIDER_TEMPLATE_PICKER}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === "Escape") {
          event.stopPropagation();
          event.preventDefault();
          back();
          return;
        }
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
        const rows = Array.from(
          event.currentTarget.querySelectorAll<HTMLButtonElement>("[data-provider-option]:enabled"),
        );
        if (!rows.length) return;
        event.preventDefault();
        const index = rows.findIndex((row) => row === event.target);
        const next =
          event.key === "ArrowDown" ? index + 1 : index <= 0 ? rows.length - 1 : index - 1;
        rows[next % rows.length]?.focus();
      }}
    >
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          data-testid={TID_MODEL_PROVIDER_TEMPLATE_BACK_BUTTON}
          aria-label={intl.formatMessage({
            id: method ? "common.back" : "settings.modelProvider.templatePickerBack",
          })}
          onClick={back}
        >
          <ArrowLeftIcon className="size-4" aria-hidden="true" />
        </Button>
        <h2 className="text-ui-lg font-semibold text-foreground">
          {method === "oauth"
            ? accountLabel
            : method === "api-key"
              ? keyLabel
              : intl.formatMessage({ id: "settings.modelProvider.templatePickerTitle" })}
        </h2>
      </div>
      {!method ? (
        <div className="divide-y divide-border overflow-hidden rounded-xl border border-border [&>button]:rounded-none">
          <ProviderRow
            autoFocus
            testId="model-provider-auth-oauth"
            icon={<UserRoundIcon />}
            label={accountLabel}
            onClick={() => setMethod("oauth")}
          />
          <ProviderRow
            testId="model-provider-auth-api-key"
            icon={<KeyRoundIcon />}
            label={keyLabel}
            onClick={() => setMethod("api-key")}
          />
          {radius && (
            <ProviderRow
              testId="model-provider-auth-radius"
              icon={<OrbitIcon />}
              label={intl.formatMessage({ id: "settings.modelProvider.radiusLogin" })}
              disabled={creating}
              status={status(radius, "oauth")}
              onClick={() => select(radius.templateId, "oauth")}
            />
          )}
        </div>
      ) : (
        <>
          <SettingsSearchInput
            autoFocus
            aria-label={searchLabel}
            placeholder={searchLabel}
            value={query}
            trailingAction={
              <span className="px-2 text-ui-sm tabular-nums text-foreground-subtle">
                {matches.length}
              </span>
            }
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.nativeEvent.isComposing || creating) return;
              event.preventDefault();
              if (matches[0]) select(matches[0].template.templateId, method);
            }}
            onChange={(event) => setQuery(event.target.value)}
          />
          <div className="max-h-[min(50vh,24rem)] overflow-y-auto">
            {matches.map(({ template, name }) => (
              <ProviderRow
                key={template.templateId}
                label={name}
                disabled={creating}
                testId={testId(TID_MODEL_PROVIDER_TEMPLATE_ITEM, template.templateId)}
                icon={
                  template.templateId === "radius" ? (
                    <OrbitIcon />
                  ) : (
                    <ProviderLogo logo={template.config.logo} className="size-5" />
                  )
                }
                status={status(template, method)}
                onClick={() => select(template.templateId, method)}
              />
            ))}
            {!matches.length && (
              <p className="py-6 text-center text-ui-sm text-foreground-subtle">
                {intl.formatMessage({ id: "settings.modelProvider.noMatchingProviders" })}
              </p>
            )}
          </div>
          {method === "api-key" && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={creating}
              data-testid={testId(TID_MODEL_PROVIDER_TEMPLATE_ITEM, "custom")}
              onClick={() => void createWithFeedback(() => onCreateCustom(customLabel))}
            >
              <PlusIcon aria-hidden="true" />
              {intl.formatMessage({ id: "settings.modelProvider.createCustomProvider" })}
            </Button>
          )}
        </>
      )}
    </section>
  );
}

function ProviderRow({
  autoFocus,
  label,
  disabled,
  testId,
  icon,
  status,
  onClick,
}: {
  autoFocus?: boolean;
  label: string;
  disabled?: boolean;
  testId: string;
  icon: ReactNode;
  status?: ReactNode;
  onClick: () => void;
}) {
  return (
    <ActionButton
      type="button"
      data-testid={testId}
      data-provider-option
      autoFocus={autoFocus}
      disabled={disabled}
      onClick={onClick}
      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-3 text-left text-ui-base transition-colors hover:bg-hover focus-visible:bg-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:opacity-60"
    >
      <span className="flex size-5 shrink-0 items-center justify-center" aria-hidden="true">
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <span className="min-w-0 break-words font-medium">{label}</span>
        {status}
      </span>
      <ChevronRightIcon className="size-4 shrink-0 text-foreground-subtlest" aria-hidden="true" />
    </ActionButton>
  );
}
