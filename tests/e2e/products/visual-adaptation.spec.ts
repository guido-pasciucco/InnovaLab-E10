import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures";
import { openIngredients } from "../helpers/product";

// The product form owns name/yield (the capacity moved to the presentations in
// #340); the ingredient screen owns the recipe and the live cost preview. The
// engine is the same pure function.
async function createSupply(page: Page, name: string, price: string) {
  await page.goto("/supplies");
  await page.getByRole("button", { name: "+ Nuevo" }).click();
  await page.getByLabel("Nombre del insumo").fill(name);
  await page.getByRole("textbox", { name: "Precio de compra" }).fill(price);
  await page
    .getByRole("combobox", { name: "Unidad de medida" })
    .selectOption("kg");
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(page.getByRole("cell", { name, exact: true })).toBeVisible();
}

async function addIngredient(page: Page, supply: string, quantity: string) {
  await page.getByRole("button", { name: "+ Nuevo" }).click();
  const form = page.getByRole("dialog", { name: "Nuevo ingrediente" });
  await form.getByLabel("Insumo").selectOption({ label: supply });
  await form.getByLabel("Cantidad").fill(quantity);
  await form.getByLabel("Unidad", { exact: true }).selectOption("g");
  await form.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Ingrediente guardado." }),
  ).toBeVisible();
}

async function savedUnitCost(page: Page): Promise<string> {
  const result = page.getByRole("region", { name: "Costo variable calculado" });
  return ((await result.locator("p.text-2xl").textContent()) ?? "").trim();
}

test("el formulario es responsive y el costo se anticipa al editar ingredientes", async ({
  authedPage,
}) => {
  await authedPage.setViewportSize({ width: 1440, height: 1400 });
  await createSupply(authedPage, "Harina 000", "18750");
  await createSupply(authedPage, "Aceite", "2800");
  await createSupply(authedPage, "Dulce de leche", "4100");

  await authedPage.goto("/products");
  await authedPage.getByRole("button", { name: "+ Nuevo" }).click();
  const dialog = authedPage.getByRole("dialog", { name: "Nuevo producto" });

  // #340: the form never asks for a capacity, it points at the presentations
  // where it is loaded.
  await expect(
    dialog.getByLabel("¿Cuántas unidades pensás fabricar este mes?"),
  ).toHaveCount(0);
  const hint = dialog.getByText(
    "Al guardarlo, vas a poder cargar la capacidad en Presentaciones.",
  );

  // Desktop: two columns, so the pointer sits next to the name field.
  const nameBox = (await dialog.getByLabel("Nombre del producto").boundingBox())!;
  const hintBox = (await hint.boundingBox())!;
  expect(hintBox.x).toBeGreaterThan(nameBox.x + nameBox.width);

  // Incomplete form: errors are shown and nothing is saved.
  await dialog.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(dialog.getByText("Escribí el nombre de tu producto.")).toBeVisible();

  await dialog.getByLabel("Nombre del producto").fill("Alfajores");
  await dialog.getByLabel(/obtenés con esta receta/i).fill("12");

  // Mobile: one column, the pointer stacks below the name, and the modal
  // scrolls with both actions reachable.
  await authedPage.setViewportSize({ width: 390, height: 844 });
  const mName = (await dialog.getByLabel("Nombre del producto").boundingBox())!;
  const mHint = (await hint.boundingBox())!;
  expect(Math.abs(mHint.x - mName.x)).toBeLessThan(2);
  expect(mHint.y).toBeGreaterThan(mName.y + mName.height);
  await dialog.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await expect(
    dialog.getByRole("button", { name: "Guardar", exact: true }),
  ).toBeInViewport();
  await expect(dialog.getByRole("button", { name: "Cancelar" })).toBeInViewport();

  await authedPage.setViewportSize({ width: 1440, height: 1100 });
  await dialog.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    authedPage
      .getByRole("status")
      .filter({ hasText: "Producto guardado en tu catálogo." }),
  ).toBeVisible();

  await openIngredients(authedPage, "Alfajores");
  await addIngredient(authedPage, "Harina 000", "250");
  await addIngredient(authedPage, "Aceite", "120");
  await addIngredient(authedPage, "Dulce de leche", "300");

  await authedPage.goto("/products");
  await authedPage
    .getByRole("button", { name: "Ver receta de Alfajores" })
    .click();
  const detail = authedPage.getByRole("dialog", { name: "Alfajores" });
  const savedAmount = await savedUnitCost(authedPage);
  expect(savedAmount).not.toBe("");
  await authedPage.keyboard.press("Escape");
  await expect(detail).toHaveCount(0);

  // Editing an ingredient previews the new amount without saving it.
  await openIngredients(authedPage, "Alfajores");
  await authedPage.getByRole("button", { name: "Editar" }).first().click();
  const edit = authedPage.getByRole("dialog", { name: /Editar Harina 000/ });
  const preview = edit.getByRole("status");
  const before = await preview.textContent();
  await edit.getByLabel("Cantidad").fill("500");
  await expect(preview).not.toHaveText(before ?? "");

  await edit.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    authedPage.getByRole("status").filter({ hasText: "Ingrediente actualizado." }),
  ).toBeVisible();
  await authedPage.goto("/products");
  await authedPage
    .getByRole("button", { name: "Ver receta de Alfajores" })
    .click();
  expect(await savedUnitCost(authedPage)).not.toBe(savedAmount);
});

test("el rendimiento se edita en el producto y el costo se recalcula en ingredientes", async ({
  authedPage,
}) => {
  await authedPage.setViewportSize({ width: 1440, height: 1100 });
  await createSupply(authedPage, "Harina de prueba", "10000");

  await authedPage.goto("/products");
  await authedPage.getByRole("button", { name: "+ Nuevo" }).click();
  const create = authedPage.getByRole("dialog", { name: "Nuevo producto" });
  await create.getByLabel("Nombre del producto").fill("Pan de prueba");
  await create.getByLabel(/obtenés con esta receta/i).fill("10");
  await create.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    authedPage
      .getByRole("status")
      .filter({ hasText: "Producto guardado en tu catálogo." }),
  ).toBeVisible();

  await openIngredients(authedPage, "Pan de prueba");
  await addIngredient(authedPage, "Harina de prueba", "250");
  const before = await savedUnitCost(authedPage);

  await authedPage.goto("/products");
  await authedPage.getByRole("button", { name: "Editar Pan de prueba" }).click();
  const edit = authedPage.getByRole("dialog", { name: "Editar producto" });
  await edit.getByLabel(/obtenés con esta receta/i).fill("20");
  await edit.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    authedPage.getByRole("status").filter({ hasText: "Producto actualizado." }),
  ).toBeVisible();

  await openIngredients(authedPage, "Pan de prueba");
  expect(await savedUnitCost(authedPage)).not.toBe(before);
});
