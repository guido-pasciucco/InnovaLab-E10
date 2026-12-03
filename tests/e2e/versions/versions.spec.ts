import { expect, test } from "../fixtures";

// Phase 2: the user generates a version explicitly and reads it back from the
// saved-versions screen. Results are recomputed on display, not frozen.

test("saves a version with a button and shows it in the user view", async ({ authedPage }) => {
  await authedPage.goto("/supplies");
  await authedPage.getByRole("button", { name: "+ Nuevo" }).click();
  await authedPage.getByLabel("Nombre del insumo").fill("Harina");
  await authedPage.getByRole("textbox", { name: "Precio de compra" }).fill("1000");
  await authedPage.getByRole("combobox", { name: "Unidad de medida" }).selectOption("kg");
  await authedPage.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(authedPage.getByRole("cell", { name: "Harina", exact: true })).toBeVisible();

  await authedPage.goto("/versiones");
  await authedPage.getByRole("button", { name: "Generar versión" }).click();

  const versionLink = authedPage.getByRole("link", { name: "Versión 1" });
  await expect(versionLink).toBeVisible();
  await versionLink.click();

  await expect(
    authedPage.getByRole("heading", { name: "Versión 1", exact: true }),
  ).toBeVisible();
  await expect(authedPage.getByText("Harina", { exact: true }).first()).toBeVisible();
});
