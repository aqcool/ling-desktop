/**
 * 草稿态空态问候：时间问候语与工作台背景。
 * 自旧版 ChatView/ChatViewEmptyState.tsx 恢复（该组件随旧 ChatView 删除，
 * i18n key `chat.empty.greeting.*` 一直保留）；边界时刻自动换档逻辑保真。
 * 手机远控使用紧凑标题，桌面问候按可用宽度适配。
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import BackgroundPaths from "@/components/kokonutui/background-paths.js";
import { cn } from "@/components/lib/utils.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";

const GREETING_BOUNDARY_HOURS = [5, 9, 12, 14, 18, 23] as const;

export type ChatEmptyGreetingMessageId =
  | "chat.empty.greeting.morningEarly"
  | "chat.empty.greeting.morning"
  | "chat.empty.greeting.noon"
  | "chat.empty.greeting.afternoon"
  | "chat.empty.greeting.evening"
  | "chat.empty.greeting.lateNight";

export function getChatEmptyGreetingMessageId(date: Date = new Date()): ChatEmptyGreetingMessageId {
  const hour = date.getHours();

  if (hour >= 5 && hour < 9) return "chat.empty.greeting.morningEarly";
  if (hour >= 9 && hour < 12) return "chat.empty.greeting.morning";
  if (hour >= 12 && hour < 14) return "chat.empty.greeting.noon";
  if (hour >= 14 && hour < 18) return "chat.empty.greeting.afternoon";
  if (hour >= 18 && hour < 23) return "chat.empty.greeting.evening";

  return "chat.empty.greeting.lateNight";
}

export function getNextChatEmptyGreetingDelayMs(date: Date = new Date()) {
  const candidates = GREETING_BOUNDARY_HOURS.map((hour) => {
    const boundary = new Date(date);
    boundary.setHours(hour, 0, 0, 0);
    return boundary;
  });
  const tomorrowFirstBoundary = new Date(date);
  tomorrowFirstBoundary.setDate(tomorrowFirstBoundary.getDate() + 1);
  tomorrowFirstBoundary.setHours(GREETING_BOUNDARY_HOURS[0], 0, 0, 0);

  const nextBoundary =
    candidates.find((candidate) => candidate.getTime() > date.getTime()) ?? tomorrowFirstBoundary;

  return Math.max(1, nextBoundary.getTime() - date.getTime());
}

export function ConversationDraftEmptyState({
  className,
  compactForRemoteControl = false,
}: {
  className?: string;
  compactForRemoteControl?: boolean;
}) {
  const { intl } = useLingIntl();
  const [greetingDate, setGreetingDate] = useState(() => new Date());
  const greetingContainerRef = useRef<HTMLParagraphElement | null>(null);
  const greetingMeasurementRef = useRef<HTMLSpanElement | null>(null);
  const greeting = intl.formatMessage({
    id: getChatEmptyGreetingMessageId(greetingDate),
  });

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setGreetingDate(new Date());
    }, getNextChatEmptyGreetingDelayMs(greetingDate));

    return () => {
      window.clearTimeout(timeout);
    };
  }, [greetingDate]);

  useLayoutEffect(() => {
    if (compactForRemoteControl) {
      return;
    }
    const container = greetingContainerRef.current;
    const measurement = greetingMeasurementRef.current;
    if (!container || !measurement) {
      return;
    }

    const measure = () => {
      const containerStyle = window.getComputedStyle(container);
      const horizontalPaddingPx =
        Number.parseFloat(containerStyle.paddingLeft) +
        Number.parseFloat(containerStyle.paddingRight);
      const availableWidthPx = Math.max(
        0,
        container.getBoundingClientRect().width - horizontalPaddingPx,
      );
      const naturalTextWidthPx = measurement.getBoundingClientRect().width;
      if (availableWidthPx <= 0 || naturalTextWidthPx <= 0) return;
      // 固定字号会脱离界面偏好。这里只记录宽度比例，CSS 用同一套标题字号限制缩放。
      const scale = String(Math.min(1, availableWidthPx / naturalTextWidthPx));
      if (container.style.getPropertyValue("--greeting-scale") !== scale) {
        container.style.setProperty("--greeting-scale", scale);
      }
    };

    measure();

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => {
        window.removeEventListener("resize", measure);
      };
    }

    // 标题字号曾直接绑定整个视口宽度，最小窗口里文字两侧仍有大量空间却被
    // 强制缩小。分别观察标题容器和原始文案，只在两者真实相撞时缩小。
    const observer = new ResizeObserver(measure);
    // 可见标题的高度会随字号改变；观察它会让同步适配反过来触发 RO 循环。
    // 隐藏测量区字号固定，分别提供可用宽度和原始文案宽度，不受适配结果影响。
    observer.observe(measurement.parentElement!);
    observer.observe(measurement);
    return () => {
      observer.disconnect();
    };
  }, [compactForRemoteControl, greeting]);

  return (
    <div
      className={cn(
        "relative mb-5 flex w-full max-w-2xl flex-col items-center justify-center text-foreground sm:mb-6",
        className,
      )}
    >
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none relative mb-2 flex w-full items-center justify-center",
          compactForRemoteControl ? "h-12" : "h-20 [@media(max-height:600px)]:h-12",
        )}
      >
        <BackgroundPaths />
        <svg
          data-ling-wordmark=""
          viewBox="0 0 108 56"
          className="relative h-11 w-auto text-brand"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M6 22C13 26 35 13 32 6C29 0 20 8 17 20C14 33 10 38 5 37C1 35 8 31 15 34C23 37 29 41 37 34" />
          <path d="M43 20C39 28 32 44 46 34L53 26M56 20L49 36C55 27 62 18 66 20C71 23 54 47 74 30" />
          <circle cx="47" cy="11" r="2.7" fill="currentColor" stroke="none" />
          <path d="M91 23C87 13 70 29 74 35C78 40 88 28 93 20L84 43C78 59 66 53 75 45C82 39 98 34 104 27" />
        </svg>
      </div>
      <p
        ref={greetingContainerRef}
        data-v4-draft-greeting="true"
        className={cn(
          "relative z-10 w-full px-4 text-center font-normal text-foreground",
          compactForRemoteControl ? "text-ui-settings-title" : "text-ui-greeting",
        )}
      >
        {/* 只裁剪不可见的测量区，避免窄窗下较长的英文问候撑出横向滚动条。 */}
        <span
          aria-hidden="true"
          className="pointer-events-none invisible absolute inset-x-4 overflow-hidden whitespace-nowrap text-ui-settings-title-lg"
        >
          <span ref={greetingMeasurementRef} className="inline-block">
            {greeting}
          </span>
        </span>
        <span>{greeting}</span>
      </p>
    </div>
  );
}
