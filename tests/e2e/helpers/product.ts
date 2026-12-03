import { expect, type Page } from "@playwright/test";

type CreateProductOptions = {
  name: string;
  supply: string;
  quantity?: string;
  unit?: string;
  yieldQuantity?: string;
  capacity?: string;
};

// The ingredients link is a client-side navigation, and /products and the
// ingredients screen both have "+ Nuevo" and "Editar" buttons. Wait for the
// destination heading so the next action never lands on the catalog page.
export async function openIngredients(page: Page, productName: string) {
  await page.getByRole("link", { name: `Ingredientes de ${productName}` }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: `Ingredientes de ${productName}` }),
  ).toBeVisible();
}

// The product and its recipe are saved in two steps now. Leaves the browser on
// /products so callers can assert the catalog row.
export async function createProductWithIngredient(page: Page, options: CreateProductOptions) {
  const {
    name,
    supply,
    quantity = "250",
    unit = "g",
    yieldQuantity = "12",
    capacity,
  } = options;

  await page.goto("/products");
  await page.getByRole("button", { name: "+ Nuevo" }).click();
  const dialog = page.getByRole("dialog", { name: "Nuevo producto" });
  await dialog.getByLabel("Nombre del producto").fill(name);
  await dialog.getByLabel(/obtenés con esta receta/i).fill(yieldQuantity);
  if (capacity !== undefined) {
    await dialog.getByLabel("¿Cuántas unidades pensás fabricar este mes?").fill(capacity);
  }
  await dialog.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Producto guardado en tu catálogo." }),
  ).toBeVisible();

  await openIngredients(page, name);
  await page.getByRole("button", { name: "+ Nuevo" }).click();
  const form = page.getByRole("dialog", { name: "Nuevo ingrediente" });
  await form.getByLabel("Insumo").selectOption({ label: supply });
  await form.getByLabel("Cantidad").fill(quantity);
  await form.getByLabel("Unidad", { exact: true }).selectOption(unit);
  await form.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Ingrediente guardado." }),
  ).toBeVisible();

  await page.goto("/products");
}
