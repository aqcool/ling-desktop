import { waitForDefaultWorkspaceReady } from "#e2e/helpers/desktop-app";

describe("Pi marketplace navigation", () => {
  it("keeps search across keyboard tab changes and separates package actions", async () => {
    await waitForDefaultWorkspaceReady();
    await $('[data-testid="plugin-store-sidebar-open"]').click();
    const explore = $('[data-testid="pi-store-explore"]');
    await explore.waitForDisplayed();
    const search = $('[data-testid="pi-store-query"]');
    await search.setValue("pi");
    await explore.click();
    await browser.keys("ArrowRight");
    await browser.waitUntil(
      async () =>
        (await $('[data-testid="pi-store-installed"]').getAttribute("aria-selected")) === "true",
    );
    expect(await search.getValue()).toBe("pi");
    await browser.keys("ArrowLeft");
    await browser.waitUntil(async () => (await explore.getAttribute("aria-selected")) === "true");
    // 使用真实市场的可安装包，检查两个焦点目标，不触发安装。
    await $('[data-testid="pi-store-install"]').waitForExist({ timeout: 60000 });
    expect(
      await browser.execute(() => {
        const install = document.querySelector('[data-testid="pi-store-install"]')!;
        const details = install
          .closest("article")
          ?.querySelector('[data-testid="pi-store-details"]');
        return (
          details instanceof HTMLButtonElement &&
          !install.parentElement?.closest('button,[role="button"]')
        );
      }),
    ).toBe(true);
  });
});
