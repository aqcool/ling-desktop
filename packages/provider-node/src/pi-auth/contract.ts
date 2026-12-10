import type { SubscriptionOAuthVendor } from "@zcode/provider";

export interface PiSubscriptionOptions {
  readonly providerId: string;
  readonly vendor: SubscriptionOAuthVendor;
  readonly fetch: typeof globalThis.fetch;
  readonly lockDirectory: string;
  readonly storage: {
    load(key: string): Promise<string | null>;
    updateMany(
      changes: Record<string, string | null>,
      options: {
        expected: Record<string, string | null>;
        assertCurrent?: () => void;
      },
    ): Promise<boolean>;
  };
}
