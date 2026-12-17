import { useOptionalServices } from "./useServices.js";

/**
 * Onboarding 完成记录服务（本地持久化，后续上传服务器）。
 * 旧测试 double / 不支持的 host 未注册该服务时返回 null，调用方需判空降级。
 * 无 ServiceProvider 的纯渲染测试（该服务与被测行为无关）也返回 null 而不是抛错——
 * 通过可选上下文读取，避免捕获其他渲染错误。
 */
export function useOnboardingRecordService() {
  return useOptionalServices()?.onboardingRecordService ?? null;
}
