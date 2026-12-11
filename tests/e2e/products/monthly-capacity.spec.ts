import { expect, test } from "../fixtures";

// Issue #340 (update of #269): the monthly capacity is no longer a product
// field. It is loaded on each presentation, and the catalog shows the total
// it derives from them — never a stored number, never an assumed 0.
test("la capacidad se carga en las presentaciones y el catálogo muestra el total", async ({
  authedPage,
}) => {
  await authedPage.goto("/supplies");
  await authedPage.getByRole("button", { name: "+ Nuevo" }).click();
  await authedPage.getByLabel("Nombre del insumo").fill("Harina 000");
  await authedPage
    .getByRole("textbox", { name: "Precio de compra" })
    .fill("18750");
  await authedPage
    .getByRole("combobox", { name: "Unidad de medida" })
    .selectOption("kg");
  await authedPage.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    authedPage.getByRole("cell", { name: "Harina 000", exact: true }),
  ).toBeVisible();

  await authedPage.goto("/products");
  await authedPage.getByRole("button", { name: "+ Nuevo" }).click();
  const dialog = authedPage.getByRole("dialog", { name: "Nuevo producto" });

  // Option B of #340: the form never asks for a capacity, it points at the
  // presentations where it is loaded.
  await expect(
    dialog.getByLabel("¿Cuántas unidades pensás fabricar este mes?"),
  ).toHaveCount(0);
  await expect(
    dialog.getByText("Al guardarlo, vas a poder cargar la capacidad en Presentaciones."),
  ).toBeVisible();

  await dialog.getByLabel("Nombre del producto").fill("Pan flauta");
  await dialog.getByLabel(/obtenés con esta receta/i).fill("12");
  await dialog.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    authedPage.getByRole("status").filter({
      hasText: "Producto guardado en tu catálogo.",
    }),
  ).toBeVisible();

  // Born with the default "Unidad" presentation, capacity not loaded: the
  // catalog says "Sin cargar", never 0.
  await expect(
    authedPage.getByRole("cell", { name: "Sin cargar", exact: true }),
  ).toBeVisible();
  await expect(
    authedPage.getByRole("cell", { name: "Unidad", exact: true }),
  ).toBeVisible();

  await authedPage.getByRole("link", { name: "Presentaciones de Pan flauta" }).click();
  await expect(
    authedPage.getByRole("heading", { level: 1, name: "Presentaciones de Pan flauta" }),
  ).toBeVisible();
  await expect(authedPage.getByRole("cell", { name: "Unidad", exact: true })).toBeVisible();
  await expect(
    authedPage.getByRole("cell", { name: "Sin cargar", exact: true }),
  ).toBeVisible();

  // Loading it on the presentation is what moves the catalog total.
  await authedPage.getByRole("button", { name: "Editar Unidad" }).click();
  const unit = authedPage.getByRole("dialog", { name: "Editar presentación" });
  await expect(unit.getByLabel("Capacidad mensual")).toHaveValue("");
  await unit.getByLabel("Capacidad mensual").fill("120");
  await unit.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    authedPage.getByRole("status").filter({ hasText: "Presentación actualizada." }),
  ).toBeVisible();

  await authedPage.goto("/products");
  await expect(
    authedPage.getByRole("cell", { name: "120 unidades", exact: true }),
  ).toBeVisible();

  // A second presentation without capacity makes the total partial and the
  // catalog says how many presentations are pending instead of assuming 0.
  await authedPage.getByRole("link", { name: "Presentaciones de Pan flauta" }).click();
  await authedPage.getByRole("button", { name: "+ Nueva" }).click();
  const box = authedPage.getByRole("dialog", { name: "Nueva presentación" });
  await box.getByLabel("Nombre de la presentación").fill("Caja x6");
  await box.getByLabel("Unidades que contiene").fill("6");
  await box.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    authedPage.getByRole("status").filter({ hasText: "Presentación guardada." }),
  ).toBeVisible();

  await authedPage.goto("/products");
  await expect(
    authedPage.getByRole("cell", {
      name: "120 unidades · falta cargar 1 presentación",
      exact: true,
    }),
  ).toBeVisible();

  // The total multiplies capacity × units per presentation: 50 cajas × 6 = 300
  // units on top of the 120 already loaded.
  await authedPage.getByRole("link", { name: "Presentaciones de Pan flauta" }).click();
  await authedPage.getByRole("button", { name: "Editar Caja x6" }).click();
  const boxEdit = authedPage.getByRole("dialog", { name: "Editar presentación" });
  await boxEdit.getByLabel("Capacidad mensual").fill("50");
  await boxEdit.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    authedPage.getByRole("status").filter({ hasText: "Presentación actualizada." }),
  ).toBeVisible();

  await authedPage.goto("/products");
  await expect(
    authedPage.getByRole("cell", { name: "420 unidades", exact: true }),
  ).toBeVisible();

  // Clearing a capacity saves NULL (not 0) and the total goes back to being
  // partial: 50 × 6 = 300, with "Unidad" pending.
  await authedPage.getByRole("link", { name: "Presentaciones de Pan flauta" }).click();
  await authedPage.getByRole("button", { name: "Editar Unidad" }).click();
  const clear = authedPage.getByRole("dialog", { name: "Editar presentación" });
  await expect(clear.getByLabel("Capacidad mensual")).toHaveValue("120");
  await clear.getByLabel("Capacidad mensual").fill("");
  await clear.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    authedPage.getByRole("status").filter({ hasText: "Presentación actualizada." }),
  ).toBeVisible();

  await authedPage.goto("/products");
  await expect(
    authedPage.getByRole("cell", {
      name: "300 unidades · falta cargar 1 presentación",
      exact: true,
    }),
  ).toBeVisible();

  // The product edit form has no capacity field either (#340).
  await authedPage.getByRole("button", { name: "Editar Pan flauta" }).click();
  const edit = authedPage.getByRole("dialog", { name: "Editar producto" });
  await expect(
    edit.getByLabel("¿Cuántas unidades pensás fabricar este mes?"),
  ).toHaveCount(0);
  await expect(
    edit.getByText("La capacidad se carga en cada presentación."),
  ).toBeVisible();
});
