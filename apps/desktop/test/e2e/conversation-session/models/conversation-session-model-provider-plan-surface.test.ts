import { reloadElectronSessionPreservingBrowserProfile } from "#e2e/helpers/e2e-electron-reload";
import { skipOccupationOnboardingIfPresent } from "#e2e/helpers/occupation-onboarding";

import { encodeCustomModelValue } from "@ling/shared";
import {
  TID_CHAT_MODEL_SELECT_GROUP,
  TID_CHAT_MODEL_SELECT_ITEM,
  TID_CHAT_MODEL_SELECT_TRIGGER,
  testId,
} from "@ling/shared/test-ids";
import {
  DEFAULT_WORKSPACE,
  clearAppData,
  clickTestIdByDom,
  clickTestIdByWebDriver,
} from "#e2e/helpers/desktop-app";
import {
  E2E_BIGMODEL_PLAN_PROVIDER_ID,
  E2E_PLAN_DEFAULT_MODEL,
  E2E_PLAN_NON_DEFAULT_MODEL,
  seedBigModelOAuthCredential,
  seedBigModelConnectionSelection,
  seedReplayProvider,
  waitForSelectedModel,
} from "#e2e/helpers/model-provider-restart";
import {
  prepareV4ConversationE2E,
  setV4ComposerText,
  waitForV4Pane,
} from "#e2e/helpers/v4-conversation";
import { openWorkspaceDraftFromSidebar } from "#e2e/helpers/workspace-agent-warmup";
import { sel } from "#e2e/helpers/selectors";

const PLAN_PROVIDER_ID = E2E_BIGMODEL_PLAN_PROVIDER_ID;
const PLAN_MODEL = "GLM-5.2";

/**
 * 定时任务的模型选择是 task-local 记录，不能因为聊天默认计划改变而被重写。
 * 这里用服务端下发的 BigModel Coding/Start Plan provider，并从只读任务索引对账
 * 完整 providerId/modelId；运行时请求由已有 Cron E2E 覆盖。
 */
describe("Automation 在 Start/Coding Plan 间保存模型身份 E2E", () => {
  afterEach(async () => {
    await setCatalogMode("full").catch(() => undefined);
  });

  after(async () => {
    await browser.electron.restoreAllMocks();
    await clearAppData();
  });

  it("F-PLAN-005: 套餐目录暂时不可用时保留当前选择，恢复后仍可继续使用", async function () {
    this.timeout(220000);
    await prepareBigModelCatalogWorkspace(E2E_PLAN_DEFAULT_MODEL);
    await setCatalogMode("unavailable");
    await restartCatalogWorkspace();
    await prepareV4ConversationE2E({ skipProvider: true });
    await waitForSelectedModel(E2E_BIGMODEL_PLAN_PROVIDER_ID, PLAN_MODEL);

    // 目录不可用期间只保留当前选择，不把草稿静默改成 上游；目录恢复后
    // 再重启一次，验证同一个选择仍可继续作为下一次发送的初始配置。
    await setCatalogMode("full");
    await restartCatalogWorkspace();
    await prepareV4ConversationE2E({ skipProvider: true });
    await waitForSelectedModel(E2E_BIGMODEL_PLAN_PROVIDER_ID, PLAN_MODEL);
  });

  it("F-PLAN-006: 服务端只返回部分目录时不覆盖已有模型事实", async function () {
    this.timeout(220000);
    await prepareBigModelCatalogWorkspace(E2E_PLAN_NON_DEFAULT_MODEL);
    await waitForSelectedModel(E2E_BIGMODEL_PLAN_PROVIDER_ID, E2E_PLAN_NON_DEFAULT_MODEL);
    await setCatalogMode("partial");
    await restartCatalogWorkspace();
    await prepareV4ConversationE2E({ skipProvider: true });
    await waitForSelectedModel(E2E_BIGMODEL_PLAN_PROVIDER_ID, E2E_PLAN_NON_DEFAULT_MODEL);
  });
});

async function prepareBigModelCatalogWorkspace(model: string): Promise<void> {
  await prepareV4ConversationE2E({ skipProvider: true });
  // 目录冷恢复验证项目偏好；上一用例结束于全局草稿，先通过真实项目入口选定范围。
  await openWorkspaceDraftFromSidebar(DEFAULT_WORKSPACE);
  await seedBigModelOAuthCredential();
  await seedBigModelConnectionSelection({
    kind: "team-coding-plan",
    productId: "product-team-a",
    organizationId: "org-team-a",
    projectId: "proj-team-a",
  });
  await seedReplayProvider({
    id: E2E_BIGMODEL_PLAN_PROVIDER_ID,
    models: [PLAN_MODEL, E2E_PLAN_NON_DEFAULT_MODEL],
    name: "BigModel Coding Plan E2E",
  });

  await setCatalogMode("full");
  await restartCatalogWorkspace();
  await prepareV4ConversationE2E({ skipProvider: true });
  await selectAutomationModel(encodeCustomModelValue(E2E_BIGMODEL_PLAN_PROVIDER_ID, model));
  // 当前合同只持久化有正文的项目草稿；旧 workspace Recent 键不再是此入口权威。
  // 经真实 Composer 写入正文，再只读核对草稿已落盘，冷启时不补写任何模型状态。
  const text = "E2E_PLAN_CATALOG_DRAFT";
  await setV4ComposerText(text);
  await browser.waitUntil(
    async () =>
      browser.execute(
        (expectedText, providerId, modelId) => {
          return Object.entries(localStorage).some(([key, raw]) => {
            if (!key.startsWith("ling-v4-composer-project-drafts:v1:")) return false;
            const value = JSON.parse(raw) as {
              scopes?: Record<
                string,
                {
                  text?: string;
                  modelSelection?: { providerId?: string; modelId?: string };
                }
              >;
            };
            return Object.values(value.scopes ?? {}).some(
              (draft) =>
                draft.text === expectedText &&
                draft.modelSelection?.providerId === providerId &&
                draft.modelSelection.modelId === modelId,
            );
          });
        },
        text,
        E2E_BIGMODEL_PLAN_PROVIDER_ID,
        model,
      ),
    {
      timeout: 15000,
      timeoutMsg: "项目草稿的正文和模型未持久化",
    },
  );
}

async function restartCatalogWorkspace(): Promise<void> {
  // 启动后的默认界面是全局草稿；目录恢复覆盖指定项目的偏好，不依赖旧的活动 tab 自动恢复。
  await reloadElectronSessionPreservingBrowserProfile(browser);
  await skipOccupationOnboardingIfPresent();
  await waitForV4Pane(
    (snapshot) => snapshot.sessionId === "draft" || Boolean(snapshot.sessionId),
    "目录冷启动后主 pane 未就绪",
  );
  await openWorkspaceDraftFromSidebar(DEFAULT_WORKSPACE);
}

async function setCatalogMode(mode: "full" | "partial" | "unavailable"): Promise<void> {
  const baseUrl = process.env.LING_CODING_PLAN_TEAM_MOCK_BASE_URL?.trim();
  if (!baseUrl) throw new Error("Coding Plan mock URL 未配置，无法切换模型目录状态");
  const response = await fetch(`${baseUrl}/__e2e/coding-plan/catalog-mode`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ mode }),
  });
  if (!response.ok) throw new Error(`模型目录状态切换失败：${response.status}`);
}

async function selectAutomationModel(modelValue: string): Promise<void> {
  const decoded = decodeModelValue(modelValue);
  const trigger = $(sel(TID_CHAT_MODEL_SELECT_TRIGGER));
  await trigger.waitForClickable({ timeout: 15000 });
  // 当前模型不会重复出现在菜单项里；Automation 新建表单继承聊天默认模型时，
  // 已命中目标就是有效的用户态结果，不应把“菜单里没有当前项”误判成失败。
  if ((await trigger.getAttribute("data-model-current-value")) === modelValue) {
    return;
  }
  if ((await trigger.getAttribute("aria-expanded")) !== "true") {
    await clickTestIdByWebDriver(TID_CHAT_MODEL_SELECT_TRIGGER, {
      timeout: 15000,
      timeoutMsg: "Automation 表单没有模型选择器",
    });
  }
  const itemTestId = testId(TID_CHAT_MODEL_SELECT_ITEM, modelValue);
  // Automation 使用 Registry 分组；Composer 的团队分组另含账号范围。
  // 两个入口都只定位同一 Provider，最终仍严格校验完整 model value。
  const groupTestIds = [
    testId(TID_CHAT_MODEL_SELECT_GROUP, `registry-provider:${decoded.providerId}`),
  ];
  if (decoded.providerId === PLAN_PROVIDER_ID) {
    groupTestIds.push(
      testId(
        TID_CHAT_MODEL_SELECT_GROUP,
        JSON.stringify([
          "bigmodel",
          "team-coding-plan",
          "product-team-a",
          "org-team-a",
          "proj-team-a",
        ]),
      ),
    );
  }
  let visibleGroup: string | undefined;
  try {
    await browser.waitUntil(
      async () => {
        if ((await trigger.getAttribute("data-model-current-value")) === modelValue) return true;
        const visibleIds = await browser.execute(
          (itemId, groupIds) =>
            Array.from(document.querySelectorAll<HTMLElement>("[data-testid]"))
              .filter(
                (element) =>
                  element.getClientRects().length > 0 &&
                  (element.dataset.testid === itemId ||
                    groupIds.includes(element.dataset.testid ?? "")),
              )
              .map((element) => element.dataset.testid),
          itemTestId,
          groupTestIds,
        );
        visibleGroup = groupTestIds.find((id) => visibleIds.includes(id));
        return visibleIds.length > 0;
      },
      { timeout: 30000, timeoutMsg: `模型菜单没有出现 ${modelValue}` },
    );
  } catch (error) {
    const menu = await browser.execute(() =>
      Array.from(document.querySelectorAll<HTMLElement>('[data-testid^="chat-model-select-"]'))
        .filter((element) => element.getClientRects().length > 0)
        .map((element) => ({
          id: element.dataset.testid,
          text: element.innerText,
          value: element.getAttribute("data-model-current-value"),
        })),
    );
    throw new Error(`模型菜单没有出现 ${modelValue}; menu=${JSON.stringify(menu)}`, {
      cause: error,
    });
  }
  // 水合可能在菜单打开后完成；当前项被移出候选列表时不重复选择。
  if ((await trigger.getAttribute("data-model-current-value")) === modelValue) {
    await closeComposerModelPanelByEscape();
    return;
  }
  if (!(await $(sel(itemTestId)).isDisplayed()) && visibleGroup) {
    await clickTestIdByDom(visibleGroup);
    await $(sel(itemTestId)).waitForDisplayed({ timeout: 15000 });
  }
  await $(sel(itemTestId)).click();
  await browser.waitUntil(
    async () =>
      (await $(sel(TID_CHAT_MODEL_SELECT_TRIGGER)).getAttribute("data-model-current-value")) ===
      modelValue,
    { timeout: 15000, timeoutMsg: `Automation 模型没有切换到 ${modelValue}` },
  );
  // Composer 选模型后保留弹层以继续选档位；下一次独立选择前显式结束这一交互。
  await closeComposerModelPanelByEscape();
  await browser.waitUntil(async () => (await trigger.getAttribute("aria-expanded")) !== "true", {
    timeout: 15000,
    timeoutMsg: "模型选择结束后弹层未关闭",
  });
}

async function closeComposerModelPanelByEscape(): Promise<void> {
  await browser.keys("Escape");
}

function decodeModelValue(value: string): { providerId: string } {
  const encoded = value.slice("custom:".length);
  const separator = encoded.indexOf(":");
  return { providerId: decodeURIComponent(separator < 0 ? encoded : encoded.slice(0, separator)) };
}
