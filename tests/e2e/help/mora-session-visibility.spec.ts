import { isHelpConfigurationValid } from "@/lib/help/config-validation";
import { expect, test } from "../fixtures";

const LAUNCHER_NAME = "Abrir ayuda de Mora";
const PUBLIC_ROUTES = ["/", "/login", "/signup", "/reset-password"] as const;

// Production builds ignore preview. The expectation uses the same pure
// validation as the server without importing its server-only module.
const helpExpected = isHelpConfigurationValid(process.env);

for (const viewport of [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844 },
] as const) {
  test.describe(`QA-M10 ${viewport.name}`, () => {
    test.use({
      viewport: {
        width: viewport.width,
        height: viewport.height,
      },
    });

    test("does not mount Mora on public routes without a session", async ({ page }) => {
      for (const route of PUBLIC_ROUTES) {
        await page.goto(route);
        await expect(
          page.getByRole("button", { name: LAUNCHER_NAME }),
        ).toHaveCount(0);
      }
    });

    test("respects session, route and feature availability", async ({
      page,
      user,
      loginPage,
    }) => {
      const launcher = page.getByRole("button", {
        name: LAUNCHER_NAME,
      });
      const panel = page.getByRole("region", {
        name: /^Mora, asistente de Numora/,
      });

      await page.route("**/api/help", (route) => route.abort());

      await loginPage.goto();
      await expect(launcher).toHaveCount(0);

      await loginPage.logIn(user);
      await expect(page).toHaveURL("/inicio");
      await expect(launcher).toHaveCount(helpExpected ? 1 : 0);

      if (helpExpected) {
        await expect(launcher).toBeVisible();
      }

      await page.goto("/products");
      await expect(page).toHaveURL("/products");
      await expect(launcher).toHaveCount(helpExpected ? 1 : 0);

      if (helpExpected) {
        await expect(launcher).toBeVisible();
      }

      await page.goto("/");
      await expect(launcher).toHaveCount(0);

      await page.goto("/inicio");
      await expect(page).toHaveURL("/inicio");
      await expect(launcher).toHaveCount(helpExpected ? 1 : 0);

      if (helpExpected) {
        await expect(launcher).toBeVisible();
        await launcher.click();
        await expect(panel).toBeVisible();
      }

      await page.getByRole("button", {
        name: "Cerrar sesión",
      }).click();

      await expect(page).toHaveURL("/login");
      await expect(launcher).toHaveCount(0);
      await expect(panel).toHaveCount(0);
    });
  });
}
