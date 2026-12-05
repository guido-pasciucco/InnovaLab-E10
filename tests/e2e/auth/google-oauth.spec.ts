import type { Locator, Page } from "@playwright/test";
import { expect, test } from "../fixtures";
import { LoginPage } from "../pages/login.page";
import { SignupPage } from "../pages/signup.page";

type AuthPage = {
  goto(): Promise<void>;
  readonly submitButton: Locator;
  readonly googleButton: Locator;
  readonly googleIcon: Locator;
  readonly authMethodDivider: Locator;
  readonly googleErrorAlert: Locator;
};

const screens = [
  { name: "login", path: "/login", create: (page: Page) => new LoginPage(page) },
  { name: "signup", path: "/signup", create: (page: Page) => new SignupPage(page) },
] as const;

const viewports = [
  { name: "desktop", width: 1440, height: 1000 },
  { name: "mobile", width: 390, height: 844 },
] as const;

async function expectGoogleControls(page: Page, authPage: AuthPage): Promise<void> {
  await expect(authPage.googleButton).toBeVisible();
  await expect(authPage.googleButton).toBeEnabled();
  await expect(authPage.googleIcon).toBeVisible();
  await expect(authPage.googleIcon.locator("path")).toHaveCount(4);
  await expect(authPage.authMethodDivider).toBeVisible();

  const submitBox = await authPage.submitButton.boundingBox();
  const googleBox = await authPage.googleButton.boundingBox();
  expect(submitBox).not.toBeNull();
  expect(googleBox).not.toBeNull();
  expect(Math.abs(submitBox!.x - googleBox!.x)).toBeLessThan(2);
  expect(Math.abs(submitBox!.width - googleBox!.width)).toBeLessThan(2);

  const hasHorizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(hasHorizontalOverflow).toBe(false);
}

async function tabTo(page: Page, target: Locator): Promise<void> {
  await page.locator("body").focus();
  for (let step = 0; step < 12; step += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((element) => element === document.activeElement)) return;
  }
  await expect(target).toBeFocused();
}

for (const screen of screens) {
  for (const viewport of viewports) {
    test(`${screen.name} shows the Google method without overflow on ${viewport.name}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      const authPage = screen.create(page);

      await authPage.goto();

      await expectGoogleControls(page, authPage);
    });
  }

  test(`${screen.name} activates Google with Enter and recovers from a connection failure`, async ({ page }) => {
    const authPage = screen.create(page);
    let actionRequests = 0;
    await page.route(`**${screen.path}`, async (route) => {
      const request = route.request();
      if (request.method() === "POST" && request.headers()["next-action"]) {
        actionRequests += 1;
        await route.abort("failed");
        return;
      }
      await route.continue();
    });
    await authPage.goto();

    try {
      await tabTo(page, authPage.googleButton);
      await expect(authPage.googleButton).toBeFocused();
      await page.keyboard.press("Enter");

      await expect(authPage.googleErrorAlert).toBeVisible();
      await expect(authPage.googleButton).toBeEnabled();
      await expect.poll(() => actionRequests).toBe(1);

      await authPage.googleButton.click();
      await expect.poll(() => actionRequests).toBe(2);
      await expect(authPage.googleButton).toBeEnabled();
    } finally {
      if (!page.isClosed()) await page.unrouteAll({ behavior: "wait" });
    }
  });
}

test("a local test session survives reload and a second tab", async ({ authedPage, user }) => {
  await authedPage.goto("/inicio");
  await expect(authedPage.getByRole("complementary").getByText(user.email)).toBeVisible();

  await authedPage.reload();
  await expect(authedPage).toHaveURL("/inicio");
  await expect(authedPage.getByRole("complementary").getByText(user.email)).toBeVisible();

  const secondTab = await authedPage.context().newPage();
  try {
    await secondTab.goto("/inicio");
    await expect(secondTab).toHaveURL("/inicio");
    await expect(secondTab.getByRole("complementary").getByText(user.email)).toBeVisible();
  } finally {
    await secondTab.close();
  }
});
