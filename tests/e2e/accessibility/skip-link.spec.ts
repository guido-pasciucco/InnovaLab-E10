import type { Page } from "@playwright/test";

import { expect, test } from "../fixtures";

// #385 QA-385-01A/B: activating the skip-link must move keyboard focus into
// the page's <main>, after the header/sidebar navigation.
async function expectSkipLinkReachesMain(page: Page) {
  const skipLink = page.getByRole("link", { name: "Saltar al contenido principal" });

  await page.keyboard.press("Tab");
  await expect(skipLink).toBeFocused();

  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");

  const result = await page.evaluate(() => {
    const active = document.activeElement as HTMLElement | null;
    const main = document.querySelector("main");
    const mainTargets = document.querySelectorAll("#main-content");
    return {
      tag: active?.tagName ?? null,
      insideMain: Boolean(main && active && main.contains(active)),
      mainTargets: mainTargets.length,
      mainIsTarget: main?.id === "main-content",
    };
  });

  expect(result.mainTargets).toBe(1);
  expect(result.mainIsTarget).toBe(true);
  expect(result.insideMain).toBe(true);
  expect(result.tag).not.toBe("BODY");
}

test("el skip-link lleva el foco al contenido principal en la home pública", async ({ page }) => {
  await page.goto("/");
  await expectSkipLinkReachesMain(page);
});

test("el skip-link lleva el foco al contenido principal en una página autenticada", async ({ authedPage }) => {
  await authedPage.goto("/supplies");
  await expectSkipLinkReachesMain(authedPage);
});
