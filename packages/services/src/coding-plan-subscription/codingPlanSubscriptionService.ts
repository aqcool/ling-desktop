import type { OAuthAccountMaterial } from "#src/oauth/repo/oauthCredentialRepo.js";
import type { ApiClient } from "@ling/shared";
import type { ICredentialService } from "../credential/credential.js";
import type { ICodingPlanSubscriptionService } from "./codingPlanSubscription.js";

interface CodingPlanSubscriptionServiceDependencies {
  apiClient: ApiClient;
  loadOAuthAccountMaterial: (family: "zai" | "bigmodel") => Promise<OAuthAccountMaterial | null>;
  credentialService: Pick<ICredentialService, "load">;
}

const retired = async (): Promise<never> => {
  throw new Error("Coding Plan subscription service has been retired.");
};

/** 商业化套餐/支付后端已退役；保留极简空壳以兼容既有服务注册与只读查询。 */
export function createCodingPlanSubscriptionService(
  _dependencies: CodingPlanSubscriptionServiceDependencies,
): ICodingPlanSubscriptionService {
  return {
    batchPreview: async () => ({
      productList: [],
      isSubscribed: false,
      isAuthenticated: false,
    }),
    getStaticProducts: async () => ({}),
    getStaticTeamProducts: async () => ({}),
    getStartPlanPreview: async () => null,
    getManualClaimPlanPreviews: async () => ({ plans: [] }),
    claimManualPlan: retired,
    getModelContextBudgetStrategy: async () => "preflight-v1",
    getBillingDiscount: async () => undefined,
    getRequestVerificationConfig: async () => null,
    getForceUpdateConfig: async () => null,
    productInfo: retired,
    preview: retired,
    createSign: retired,
    updateSign: retired,
    checkPayment: retired,
    checkPendingOrders: async () => ({ hasPendingOrders: false }),
    queryStripeCards: async () => [],
    bindStripeCard: retired,
    unbindStripeCard: retired,
    payStripe: retired,
    checkPaypalSupport: async () => ({ isSupport: false }) as never,
    createPaypalSetupToken: retired,
    subscribePaypal: retired,
    getEnterprisePricing: async () => ({ items: [] }) as never,
    getEnterpriseBalance: retired,
    calculateEnterpriseOrder: retired,
    createEnterpriseOrder: retired,
    getEnterprisePendingOrders: async () => [],
    cancelEnterpriseOrder: retired,
    continueEnterpriseOrderPayment: retired,
    checkEnterpriseOrderStatus: retired,
  };
}
