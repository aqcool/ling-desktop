import { afterEach, describe, expect, it, vi } from "vitest";
import type { ModelRequestAdmission } from "@ling/contracts";
import { readAdmissionRetryCooldownMs } from "../src/model/request-admission.js";
import {
  applyAdmissionRetryCooldown,
  retryDelayWithAdmissionCooldown,
} from "../src/model/runner-retry.js";
describe("applyAdmissionRetryCooldown / readAdmissionRetryCooldownMs", () => {
  it("冷却只会拉长等待，冷却部分封顶 5 分钟；本地退避本身不受影响", () => {
    expect(applyAdmissionRetryCooldown(2_000, 0)).toBe(2_000);
    expect(applyAdmissionRetryCooldown(2_000, 500)).toBe(2_000);
    expect(applyAdmissionRetryCooldown(2_000, 9_000)).toBe(9_000);
    expect(applyAdmissionRetryCooldown(2_000, 60 * 60_000)).toBe(5 * 60_000);
    expect(applyAdmissionRetryCooldown(2_000, Number.NaN)).toBe(2_000);
  });

  it("端口不实现、报负数或非有限值时按 0 算", () => {
    const model = { providerId: "p", modelId: "m" };
    const port = (value: number): ModelRequestAdmission => ({
      acquire: () => Promise.reject(new Error("not used")),
      retryCooldownMs: () => value,
    });
    expect(readAdmissionRetryCooldownMs(undefined, model)).toBe(0);
    expect(
      readAdmissionRetryCooldownMs(
        {
          acquire: async () => {
            throw new Error("unused");
          },
        },
        model,
      ),
    ).toBe(0);
    expect(readAdmissionRetryCooldownMs(port(-5), model)).toBe(0);
    expect(readAdmissionRetryCooldownMs(port(Number.POSITIVE_INFINITY), model)).toBe(0);
    expect(readAdmissionRetryCooldownMs(port(1_500), model)).toBe(1_500);
  });
});

describe("retryDelayWithAdmissionCooldown — 冷却拉长等待时的正向抖动", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });
  const statusContext = { providerId: "p", modelId: "m" } as never;
  const port = (cooldownMs: number): ModelRequestAdmission => ({
    acquire: () => Promise.reject(new Error("not used")),
    retryCooldownMs: () => cooldownMs,
  });

  it("冷却拉长了等待且开了 jitter：往后加最多 20%、不超过 5 秒的抖动，绝不早于冷却", () => {
    const random = vi.spyOn(Math, "random");
    random.mockReturnValue(1);
    expect(
      retryDelayWithAdmissionCooldown({
        admission: port(10_000),
        backoffMs: 2_000,
        jitter: true,
        statusContext,
      }),
    ).toEqual({ admissionCooldownMs: 10_000, backoffMs: 2_000, delayMs: 12_000 });
    // 档位封顶 5 秒：60s 冷却最多加 5s。
    expect(
      retryDelayWithAdmissionCooldown({
        admission: port(60_000),
        backoffMs: 0,
        jitter: true,
        statusContext,
      }).delayMs,
    ).toBe(65_000);
    random.mockReturnValue(0);
    expect(
      retryDelayWithAdmissionCooldown({
        admission: port(10_000),
        backoffMs: 2_000,
        jitter: true,
        statusContext,
      }).delayMs,
    ).toBe(10_000);
  });

  it("加了抖动的总等待仍不超过 5 分钟", () => {
    vi.spyOn(Math, "random").mockReturnValue(1);
    expect(
      retryDelayWithAdmissionCooldown({
        admission: port(4 * 60_000 + 58_000),
        backoffMs: 0,
        jitter: true,
        statusContext,
      }).delayMs,
    ).toBe(5 * 60_000);
    expect(
      retryDelayWithAdmissionCooldown({
        admission: port(60 * 60_000),
        backoffMs: 0,
        jitter: true,
        statusContext,
      }).delayMs,
    ).toBe(5 * 60_000);
  });

  it("冷却没有拉长等待、或关了 jitter、或端口不报冷却：等待就是本地退避，不叠加抖动", () => {
    const random = vi.spyOn(Math, "random").mockReturnValue(1);
    expect(
      retryDelayWithAdmissionCooldown({
        admission: port(1_000),
        backoffMs: 2_000,
        jitter: true,
        statusContext,
      }).delayMs,
    ).toBe(2_000);
    expect(
      retryDelayWithAdmissionCooldown({
        admission: port(0),
        backoffMs: 2_000,
        jitter: true,
        statusContext,
      }).delayMs,
    ).toBe(2_000);
    expect(
      retryDelayWithAdmissionCooldown({
        admission: {
          acquire: async () => {
            throw new Error("unused");
          },
        },
        backoffMs: 2_000,
        jitter: true,
        statusContext,
      }).delayMs,
    ).toBe(2_000);
    expect(
      retryDelayWithAdmissionCooldown({
        admission: port(10_000),
        backoffMs: 2_000,
        jitter: false,
        statusContext,
      }).delayMs,
    ).toBe(10_000);
    // 以上分支都不该抽随机数（退避自己的抖动在 calculateRetryDelay 里已经抽过）。
    expect(random).not.toHaveBeenCalled();
  });
});
