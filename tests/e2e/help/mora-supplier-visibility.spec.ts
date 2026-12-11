import { isHelpConfigurationValid } from "@/lib/help/config-validation";
import { createUser } from "../../support/factories/user";
import { expect, signInContext, test } from "../fixtures";
import { registerSignedInSupplier } from "../helpers/supplier-registration";
import { LoginPage } from "../pages/login.page";

test("Mora stays outside the authenticated supplier portal", async ({
  authedPage,
  browser,
  cleanup,
  baseURL,
}) => {
  const helpExpected = isHelpConfigurationValid(process.env);

  // Control: verify the actual business shell first.
  await authedPage.goto("/inicio");
  await expect(authedPage).toHaveURL("/inicio");

  const businessLauncher = authedPage.getByRole("button", {
    name: "Abrir ayuda de Mora",
  });

  await expect(businessLauncher).toHaveCount(helpExpected ? 1 : 0);

  if (helpExpected) {
    await expect(businessLauncher).toBeVisible();
  }

  const supplier = await createUser();
  cleanup.trackUserEmail(supplier.email);

  const registration = await browser.newContext();
  try {
    await signInContext(registration, supplier, baseURL!);
    const registrationPage = await registration.newPage();
    await registerSignedInSupplier(registrationPage, "Molino San José");
  } finally {
    await registration.close();
  }

  const loginContext = await browser.newContext();

  try {
    const page = await loginContext.newPage();
    const loginPage = new LoginPage(page);

    await loginPage.goto();
    await loginPage.logIn(supplier);

    await expect(page).toHaveURL("/proveedor");

    await expect(
      page.getByRole("button", { name: "Abrir ayuda de Mora" }),
    ).toHaveCount(0);

    await expect(
      page.getByRole("region", { name: /^Mora, asistente de Numora/ }),
    ).toHaveCount(0);
  } finally {
    await loginContext.close();
  }
});
