import { expect, test } from "../fixtures";

const LAUNCHER_NAME = "Abrir ayuda de Mora";
const PUBLIC_ROUTES = ["/", "/login", "/signup", "/reset-password"] as const;

for (const viewport of [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844 },
] as const) {
  test.describe(`QA-M10 ${viewport.name}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test("does not mount Mora on public routes without a session", async ({ page }) => {
      for (const route of PUBLIC_ROUTES) {
        await page.goto(route);
        await expect(page.getByRole("button", { name: LAUNCHER_NAME })).toHaveCount(0);
      }
    });

    test("mounts Mora only in the entrepreneur shell for a persistent session", async ({
      page,
      user,
      loginPage,
    }) => {
      await loginPage.goto();
      await expect(page.getByRole("button", { name: LAUNCHER_NAME })).toHaveCount(0);

      // Front-door login is intentional: Mora must appear immediately after
      // the Server Action navigates into the authenticated business layout.
      await loginPage.logIn(user);
      await expect(page).toHaveURL("/inicio");
      await expect(page.getByRole("button", { name: LAUNCHER_NAME })).toBeVisible();
      await expect(page.getByRole("button", { name: LAUNCHER_NAME })).toHaveCount(1);

      await page.goto("/products");
      await expect(page.getByRole("button", { name: LAUNCHER_NAME })).toBeVisible();
      await expect(page.getByRole("button", { name: LAUNCHER_NAME })).toHaveCount(1);

      // A valid session must not leak the private assistant into the public homepage.
      await page.goto("/");
      await expect(page.getByRole("button", { name: LAUNCHER_NAME })).toHaveCount(0);

      await page.goto("/inicio");
      const launcher = page.getByRole("button", { name: LAUNCHER_NAME });
      await expect(launcher).toBeVisible();
      await launcher.click();
      await expect(page.getByRole("region", { name: /^Mora, asistente de Numora/ })).toBeVisible();

      await page.getByRole("button", { name: "Cerrar sesión" }).click();
      await expect(page).toHaveURL("/login");
      await expect(page.getByRole("button", { name: LAUNCHER_NAME })).toHaveCount(0);
      await expect(page.getByRole("region", { name: /^Mora, asistente de Numora/ })).toHaveCount(0);
    });
  });
}
