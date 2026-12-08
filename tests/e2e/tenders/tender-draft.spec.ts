import { expect, test } from "../fixtures";

// Tender drafts: an emprendedor without suppliers loads the supplies to
// publish, saves the draft, and finds it again from the tender list.
test("sin proveedores se cargan los insumos, se guarda el borrador y se retoma", async ({ authedPage }) => {
  // Arrange: one catalog supply and no supplier.
  await authedPage.goto("/supplies");
  await authedPage.getByRole("button", { name: "+ Nuevo" }).click();
  await authedPage.getByLabel("Nombre del insumo").fill("Harina 000");
  await authedPage.getByRole("textbox", { name: "Precio de compra" }).fill("18750");
  await authedPage.getByRole("combobox", { name: "Unidad de medida" }).selectOption("kg");
  await authedPage.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(authedPage.getByRole("cell", { name: "Harina 000", exact: true })).toBeVisible();

  // Act: the form is available; publishing waits for a supplier.
  await authedPage.goto("/licitaciones/nueva");
  await expect(authedPage.getByRole("button", { name: "Publicar licitación" })).toBeDisabled();
  await expect(
    authedPage.getByText("Para publicar necesitás al menos un proveedor registrado con vos."),
  ).toBeVisible();

  await authedPage.getByLabel("Duración de cada ronda").fill("1");
  await authedPage.getByLabel("Cantidad de rondas").fill("3");
  await authedPage.getByLabel("% de baja por ronda").fill("5");
  await authedPage.getByRole("checkbox", { name: /Harina 000/ }).check();
  await authedPage.getByLabel("Cantidad (kg)").fill("40");
  await authedPage.getByLabel("Precio de partida por kg").fill("700");
  await authedPage.getByRole("button", { name: "Guardar borrador" }).click();
  await expect(authedPage.getByText("Borrador guardado.", { exact: false })).toBeVisible();

  // Assert: the list offers to continue, and the form reopens with the values.
  await authedPage.goto("/licitaciones");
  await authedPage.getByRole("link", { name: "Continuar", exact: true }).click();
  await expect(authedPage).toHaveURL("/licitaciones/nueva");
  await expect(authedPage.getByLabel("Duración de cada ronda")).toHaveValue("1");
  await expect(authedPage.getByLabel("Cantidad de rondas")).toHaveValue("3");
  await expect(authedPage.getByLabel("% de baja por ronda")).toHaveValue("5");
  await expect(authedPage.getByRole("checkbox", { name: /Harina 000/ })).toBeChecked();
  await expect(authedPage.getByLabel("Cantidad (kg)")).toHaveValue("40");
  await expect(authedPage.getByLabel("Precio de partida por kg")).toHaveValue("700");

  // Discarding asks first, then goes back to the list, without the draft.
  await authedPage.getByRole("button", { name: "Descartar borrador" }).click();
  await expect(authedPage.getByRole("button", { name: "Sí, descartar" })).toBeVisible();
  await authedPage.getByRole("button", { name: "Sí, descartar" }).click();
  await expect(authedPage).toHaveURL("/licitaciones");
  await expect(authedPage.getByRole("link", { name: "Continuar", exact: true })).toHaveCount(0);
  await expect(authedPage.getByRole("link", { name: "Nueva licitación" })).toBeVisible();
});
