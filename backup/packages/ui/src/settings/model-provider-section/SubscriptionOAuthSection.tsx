import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, RefreshCw } from "lucide-react";
import type { SubscriptionOAuthVendor } from "@ling/provider";
import type { SubscriptionOAuthLoginStatus } from "@ling/services";
import { Button } from "@/components/ui/button.js";
import { Input } from "@/components/ui/input.js";
import { Progress } from "@/components/ui/progress.js";
import { usePlatform } from "@/hooks/usePlatform.js";
import { useServices } from "@/hooks/useServices.js";
import { useSubscriptionUsage } from "@/hooks/useSubscriptionUsage.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";

function formatQuotaResetTime(params: {
  locale: string;
  value: number | null | undefined;
  format: "dateTime" | "date" | "adaptive";
  compactToday?: boolean;
}): string | undefined {
  if (!params.value) return undefined;
  const resetAt = new Date(params.value);
  if (Number.isNaN(resetAt.getTime())) return undefined;
  const now = new Date();
  const isToday =
    resetAt.getFullYear() === now.getFullYear() &&
    resetAt.getMonth() === now.getMonth() &&
    resetAt.getDate() === now.getDate();
  if (params.format === "date" || (params.format === "adaptive" && !isToday)) {
    return new Intl.DateTimeFormat(params.locale, { month: "short", day: "numeric" }).format(
      resetAt,
    );
  }
  if (params.format === "adaptive") {
    return new Intl.DateTimeFormat(params.locale, {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(resetAt);
  }
  return new Intl.DateTimeFormat(params.locale, {
    ...(params.compactToday && isToday ? {} : { month: "short", day: "numeric" }),
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(resetAt);
}

const USAGE_URLS = {
  anthropic: "https://claude.ai/settings/usage",
  xai: "https://grok.com/dashboard",
};
export function SubscriptionOAuthSection({
  providerId,
  vendor,
  label,
  hasKey,
  usingOAuth,
}: {
  providerId: string;
  vendor?: SubscriptionOAuthVendor;
  label?: string;
  hasKey?: boolean;
  usingOAuth?: boolean;
}) {
  const { intl } = useLingIntl();
  const platform = usePlatform();
  const { providerSettingsService } = useServices();
  const [status, setStatus] = useState<SubscriptionOAuthLoginStatus | null>(null);

  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  useEffect(() => {
    const current = ++generation.current;
    let disposed = false;
    setStatus(null);
    setBusy(false);
    void providerSettingsService.getSubscriptionOAuthStatus(providerId).then(
      (next) => {
        if (!disposed && generation.current === current) setStatus(next);
      },
      () => {
        if (!disposed && generation.current === current)
          setStatus({ status: "failed", message: "failed" });
      },
    );
    return () => {
      disposed = true;
    };
  }, [providerId, providerSettingsService, usingOAuth]);

  // 串行轮询。提交、取消和切换环境时废弃旧请求，避免旧提示遮盖下一步。
  useEffect(() => {
    if (status?.status !== "waiting" || busy) return;
    const current = generation.current;
    let disposed = false;
    let timer: number;
    const poll = async () => {
      try {
        const next = await providerSettingsService.getSubscriptionOAuthStatus(providerId);
        if (disposed || generation.current !== current) return;
        setStatus(next);
        if (next.status === "waiting") timer = window.setTimeout(poll, 500);
      } catch {
        if (!disposed && generation.current === current)
          setStatus({ status: "failed", message: "failed" });
      }
    };
    timer = window.setTimeout(poll, 500);
    return () => {
      disposed = true;
      window.clearTimeout(timer);
    };
  }, [providerId, providerSettingsService, status?.status, busy]);

  async function run(action: () => Promise<SubscriptionOAuthLoginStatus>) {
    const current = ++generation.current;
    setBusy(true);
    try {
      const next = await action();
      if (generation.current === current) setStatus(next);
    } catch {
      if (generation.current === current) setStatus({ status: "failed", message: "failed" });
    } finally {
      if (generation.current === current) setBusy(false);
    }
  }
  if (!status) return null;
  const prompt = status.status === "waiting" ? status.prompt : undefined;
  const authUrl = status.status === "waiting" ? status.verificationUrl : undefined;
  const usage = vendor === "anthropic" || vendor === "xai" ? USAGE_URLS[vendor] : undefined;
  return (
    <div
      data-testid={"pi-auth-" + providerId}
      className="space-y-3 rounded-xl border border-border bg-surface p-4 text-ui-sm"
    >
      {label ? <p className="font-medium text-foreground">{label}</p> : null}
      {status.status === "signed-in" ? (
        <>
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-ui-sm leading-6 text-foreground">
              <span className="size-2 shrink-0 rounded-full bg-success" aria-hidden="true" />
              {intl.formatMessage({ id: "settings.modelProvider.subscriptionOAuth.signedIn" })}
            </p>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              data-testid="pi-logout"
              onClick={() => {
                void run(() => providerSettingsService.signOutSubscriptionOAuth(providerId));
              }}
            >
              {intl.formatMessage({ id: "settings.modelProvider.subscriptionOAuth.signOut" })}
            </Button>
          </div>
          {vendor === "openai-chatgpt" || providerId === "openai-codex" ? (
            <SubscriptionUsage providerId={providerId} />
          ) : usage ? (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3">
              <Button
                className="px-0"
                type="button"
                variant="link"
                onClick={() => platform.openExternal(usage)}
              >
                {intl.formatMessage({ id: "settings.modelProvider.subscriptionUsage.openUsage" })}
                <ArrowUpRight aria-hidden="true" />
              </Button>
            </div>
          ) : null}
        </>
      ) : status.status === "waiting" ? (
        <>
          {status.message ? (
            <p className="whitespace-pre-wrap break-words text-muted-foreground">
              {status.message}
            </p>
          ) : null}
          {status.links?.map((link) => (
            <Button
              key={link.url}
              type="button"
              variant="link"
              onClick={() => platform.openExternal(link.url)}
            >
              {link.label ?? link.url}
              <ArrowUpRight aria-hidden="true" />
            </Button>
          ))}
          {status.userCode ? (
            <p>
              {intl.formatMessage({ id: "settings.modelProvider.subscriptionOAuth.deviceCode" })}{" "}
              <span className="select-all font-mono text-ui-base">{status.userCode}</span>
            </p>
          ) : null}
          {authUrl ? (
            <Button type="button" variant="outline" onClick={() => platform.openExternal(authUrl)}>
              {intl.formatMessage({ id: "settings.modelProvider.subscriptionOAuth.open" })}
              <ArrowUpRight aria-hidden="true" />
            </Button>
          ) : null}
          {prompt ? (
            <div className="space-y-2" key={prompt.id}>
              <p className="whitespace-pre-wrap break-words">{prompt.message}</p>
              {prompt.type === "select" ? (
                <div data-testid="pi-select" className="flex flex-wrap gap-2">
                  {prompt.options?.map((option) => (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy}
                      key={option.id}
                      title={option.description}
                      onClick={() =>
                        void run(() =>
                          providerSettingsService.submitSubscriptionOAuthCode(
                            providerId,
                            option.id,
                            prompt.id,
                          ),
                        )
                      }
                    >
                      {option.label}
                    </Button>
                  ))}
                </div>
              ) : (
                <form
                  className="flex gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const value = String(new FormData(event.currentTarget).get("answer") ?? "");
                    void run(() =>
                      providerSettingsService.submitSubscriptionOAuthCode(
                        providerId,
                        value,
                        prompt.id,
                      ),
                    );
                  }}
                >
                  <Input
                    name="answer"
                    aria-label={prompt.message}
                    data-testid={"pi-" + prompt.type}
                    type={prompt.type === "text" ? "text" : "password"}
                    autoComplete="off"
                    spellCheck={false}
                    disabled={busy}
                    required={prompt.type !== "text"}
                    placeholder={prompt.placeholder}
                  />
                  <Button type="submit" variant="outline" disabled={busy}>
                    {intl.formatMessage({
                      id: "settings.modelProvider.subscriptionOAuth.continue",
                    })}
                  </Button>
                </form>
              )}
            </div>
          ) : !status.message ? (
            <p role="status">
              {intl.formatMessage({ id: "settings.modelProvider.subscriptionOAuth.progress" })}
            </p>
          ) : null}
          <Button
            type="button"
            data-testid="pi-cancel"
            variant="ghost"
            disabled={busy}
            onClick={() =>
              void run(() => providerSettingsService.cancelSubscriptionOAuth(providerId))
            }
          >
            {intl.formatMessage({ id: "settings.modelProvider.subscriptionOAuth.cancel" })}
          </Button>
        </>
      ) : (
        <>
          <Button
            data-testid="pi-login"
            type="button"
            variant="outline"
            disabled={busy || hasKey}
            onClick={() =>
              void run(() => providerSettingsService.startSubscriptionOAuth(providerId))
            }
          >
            {intl.formatMessage({ id: "settings.modelProvider.subscriptionOAuth.action" })}
          </Button>
          {hasKey ? (
            <p className="text-muted-foreground">
              {intl.formatMessage({ id: "settings.modelProvider.subscriptionOAuth.clearKey" })}
            </p>
          ) : null}
          {status.status === "failed" ? (
            <p role="alert" className="text-destructive">
              {intl.formatMessage({
                id:
                  status.message === "timeout"
                    ? "settings.modelProvider.subscriptionOAuth.timeout"
                    : "settings.modelProvider.subscriptionOAuth.failed",
              })}
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}

function SubscriptionUsage({ providerId }: { providerId: string }) {
  const { intl, locale } = useLingIntl();
  const { state, refresh } = useSubscriptionUsage(providerId);
  const refreshLabel = intl.formatMessage({ id: "common.refresh" });
  const loading = state.status === "loading";
  const usage = state.status === "ready" ? state.usage : undefined;
  const percentFormat = new Intl.NumberFormat(locale, { style: "percent" });

  return (
    <div className="mt-3 space-y-2">
      <div className="flex items-center justify-between gap-3">
        <p className="text-ui-sm font-medium">
          {intl.formatMessage({ id: "settings.modelProvider.subscriptionUsage.title" })}
        </p>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={loading}
          aria-label={refreshLabel}
          title={refreshLabel}
          onClick={refresh}
        >
          <RefreshCw aria-hidden="true" />
        </Button>
      </div>
      <div className="space-y-3" aria-live="polite">
        {usage?.windows.length ? (
          usage.windows.map(({ windowSeconds, usedPercent, resetsAt }) => {
            const label =
              windowSeconds === 604_800
                ? intl.formatMessage({ id: "settings.modelProvider.subscriptionUsage.weekly" })
                : intl.formatMessage(
                    { id: "settings.modelProvider.subscriptionUsage.window" },
                    { duration: formatQuotaDuration(locale, windowSeconds) },
                  );
            const used = intl.formatMessage(
              { id: "settings.modelProvider.subscriptionUsage.used" },
              { percent: percentFormat.format(usedPercent / 100) },
            );
            const resetTime = formatQuotaResetTime({
              locale,
              value: resetsAt,
              format: "dateTime",
              compactToday: true,
            });
            const time =
              resetTime && new Date(resetsAt).toDateString() === new Date().toDateString()
                ? `${new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(0, "day")} ${resetTime}`
                : resetTime;
            const progressValue = Math.min(usedPercent, 100);
            return (
              <div className="space-y-1.5" key={windowSeconds}>
                <div className="flex items-baseline justify-between gap-3 text-ui-sm">
                  <span>{label}</span>
                  <span className="text-muted-foreground tabular-nums">{used}</span>
                </div>
                <Progress
                  value={progressValue}
                  className="h-1.5"
                  indicatorClassName="bg-success"
                  aria-label={label}
                  aria-valuenow={progressValue}
                  aria-valuetext={used}
                />
                {time ? (
                  <p className="text-ui-xs text-muted-foreground">
                    {intl.formatMessage(
                      { id: "settings.modelProvider.subscriptionUsage.resetAt" },
                      { time },
                    )}
                  </p>
                ) : null}
              </div>
            );
          })
        ) : (
          <p className="text-ui-sm text-muted-foreground">
            {intl.formatMessage({
              id: loading
                ? "common.loading"
                : state.status === "unavailable"
                  ? "settings.modelProvider.subscriptionUsage.unavailable"
                  : "settings.modelProvider.subscriptionUsage.empty",
            })}
          </p>
        )}
      </div>
    </div>
  );
}

function formatQuotaDuration(locale: string, seconds: number): string {
  const [unit, unitSeconds] = (
    [
      ["day", 86_400],
      ["hour", 3_600],
      ["minute", 60],
    ] as const
  ).find(([, duration]) => seconds % duration === 0) ?? ["second", 1];
  return new Intl.NumberFormat(locale, { style: "unit", unit, unitDisplay: "long" }).format(
    seconds / unitSeconds,
  );
}
