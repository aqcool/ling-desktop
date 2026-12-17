import type { Locale } from "@ling/shared";
import zhCN from "./locales/zh-CN.js";
import enUS from "./locales/en-US.js";

/** 语言 → 翻译消息映射。IntlProvider 与 ErrorBoundary 共用这一份。 */
export const LOCALE_MESSAGES: Record<Locale, Record<string, string>> = {
  "zh-CN": zhCN,
  "en-US": enUS,
};
