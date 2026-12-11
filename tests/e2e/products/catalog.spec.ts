import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures";
import { createProductWithIngredient } from "../helpers/product";

// QA412: simulate a rejected Server Action on the current page.
async function simulateDelete503(page: Page) {
  const current = new URL(page.url());
  const matches = (url: URL) =>
    url.origin === current.origin &&
    url.pathname === current.pathname;

  let failures = 0;

  await page.route(matches, async (route) => {
    const request = route.request();

    if (
      request.method() === "POST" &&
      request.headers()["next-action"]
    ) {
      failures += 1;
      await route.fulfill({
        status: 503,
        contentType: "text/plain",
        body: "Service unavailable",
      });
      return;
    }

    await route.fallback();
  });

  return async () => {
    await page.unroute(matches);
    expect(failures).toBe(1);
  };
}



test("el catálogo de productos comparte el patrón de insumos", async ({
  authedPage,
}) => {
  await authedPage.goto("/products");

  await expect(
    authedPage.getByRole("heading", { name: /^Productos \(/ }),
  ).toBeVisible();
  await expect(
    authedPage.getByLabel("Buscar", { exact: true }),
  ).toHaveCount(0);
  await expect(
    authedPage.getByText("Todavía no cargaste ningún producto."),
  ).toBeVisible();

  await authedPage.getByRole("button", { name: "+ Nuevo" }).click();

  const dialog = authedPage.getByRole("dialog", { name: "Nuevo producto" });
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByLabel("Nombre del producto"),
  ).toBeVisible();

  await dialog.getByRole("button", { name: "Cancelar" }).click();
  await expect(dialog).toHaveCount(0);
});

test("busca productos por nombre y por insumo de la receta", async ({
  authedPage,
}) => {
  // Arrange: un insumo y dos productos con recetas distintas.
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

  await authedPage.goto("/supplies");
  await authedPage.getByRole("button", { name: "+ Nuevo" }).click();
  await authedPage.getByLabel("Nombre del insumo").fill("Sal fina");
  await authedPage
    .getByRole("textbox", { name: "Precio de compra" })
    .fill("1000");
  await authedPage
    .getByRole("combobox", { name: "Unidad de medida" })
    .selectOption("kg");
  await authedPage.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    authedPage.getByRole("cell", { name: "Sal fina", exact: true }),
  ).toBeVisible();

  async function createProduct(name: string, supply: string) {
    await createProductWithIngredient(authedPage, { name, supply, quantity: "100", unit: "g" });
  }

  await createProduct("Pan flauta", "Harina 000");
  await createProduct("Pizza rústica", "Sal fina");

  // Búsqueda por nombre de producto, sin distinguir mayúsculas.
  await authedPage.goto("/products");
  const search = authedPage.getByLabel("Buscar");
  await search.fill("pan");
  await expect(
    authedPage.getByRole("cell", { name: "Pan flauta", exact: true }),
  ).toBeVisible();
  await expect(
    authedPage.getByRole("cell", { name: "Pizza rústica", exact: true }),
  ).toHaveCount(0);
  await expect(
    authedPage.getByRole("heading", { name: "Productos (1)" }),
  ).toBeVisible();

  // Búsqueda sin acentos sobre un nombre con tilde.
  await search.fill("rustica");
  await expect(
    authedPage.getByRole("cell", { name: "Pizza rústica", exact: true }),
  ).toBeVisible();
  await expect(
    authedPage.getByRole("cell", { name: "Pan flauta", exact: true }),
  ).toHaveCount(0);

  // Búsqueda por insumo de la receta.
  await search.fill("sal");
  await expect(
    authedPage.getByRole("cell", { name: "Pizza rústica", exact: true }),
  ).toBeVisible();
  await expect(
    authedPage.getByRole("cell", { name: "Pan flauta", exact: true }),
  ).toHaveCount(0);

  // Sin resultados.
  await search.fill("zzzz");
  await expect(
    authedPage.getByText("No encontramos productos con esa búsqueda."),
  ).toBeVisible();
  await expect(
    authedPage.getByRole("heading", { name: "Productos (0)" }),
  ).toBeVisible();
});

test("edita y borra un producto desde las acciones de la fila", async ({
  authedPage,
}) => {
  // Arrange: un insumo y un producto con receta.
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

  await createProductWithIngredient(authedPage, {
    name: "Pan flauta",
    supply: "Harina 000",
    quantity: "100",
    unit: "g",
  });

  // Editar desde la fila: el modal abre con los datos y reemplaza la fila.
  await authedPage.getByRole("button", { name: "Editar Pan flauta" }).click();
  const edit = authedPage.getByRole("dialog", { name: "Editar producto" });
  await expect(edit.getByLabel("Nombre del producto")).toHaveValue(
    "Pan flauta",
  );
  await edit.getByLabel("Nombre del producto").fill("Pan de campo");
  await edit.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(edit).toHaveCount(0);
  await expect(
    authedPage.getByRole("status").filter({ hasText: "Producto actualizado." }),
  ).toBeVisible();
  await expect(
    authedPage.getByRole("cell", { name: "Pan de campo", exact: true }),
  ).toBeVisible();
  await expect(
    authedPage.getByRole("cell", { name: "Pan flauta", exact: true }),
  ).toHaveCount(0);

  // Cerrar el detalle con backdrop devuelve el foco al disparador.
  const viewRecipe = authedPage.getByRole("button", { name: "Ver receta de Pan de campo" });
  await viewRecipe.click();
  const recipeDialog = authedPage.getByRole("dialog", { name: "Pan de campo" });
  await expect(recipeDialog).toBeVisible();
  await recipeDialog.locator("..").click({ position: { x: 5, y: 5 } });
  await expect(authedPage.getByRole("dialog")).toHaveCount(0);
  await expect(viewRecipe).toBeFocused();

  // "Editar receta" desde el detalle pasa al formulario de edición.
  await viewRecipe.click();
  await authedPage.getByRole("button", { name: "Editar receta" }).click();
  const editFromDetail = authedPage.getByRole("dialog", {
    name: "Editar producto",
  });
  await expect(editFromDetail).toBeVisible();
  await expect(
    editFromDetail.getByLabel("Nombre del producto"),
  ).toHaveValue("Pan de campo");
  await editFromDetail.getByRole("button", { name: "Cancelar" }).click();
  await expect(authedPage.getByRole("dialog")).toHaveCount(0);

  // Borrar desde la fila: abre la confirmación en modal, confirma, avisa y
  // vuelve al estado vacío.
  await authedPage.getByRole("button", { name: "Borrar Pan de campo" }).click();
  const deleteDialog = authedPage.getByRole("dialog", {
    name: "¿Borrar «Pan de campo»?",
  });
  await expect(deleteDialog).toBeVisible();

  const restoreProductNetwork = await simulateDelete503(authedPage);

  await deleteDialog.getByRole("button", {
    name: "Borrar producto",
    exact: true,
  }).click();

  await expect(
    authedPage.getByRole("alert").filter({
      hasText: "No pudimos borrar el producto.",
    }),
  ).toBeVisible();

  await expect(
    authedPage.getByRole("cell", {
      name: "Pan de campo",
      exact: true,
    }),
  ).toBeVisible();

  await expect(
    authedPage.getByRole("status").filter({
      hasText: "se borró del catálogo",
    }),
  ).toHaveCount(0);

  await restoreProductNetwork();

  const retryProduct = authedPage.getByRole("button", {
    name: "Borrar Pan de campo",
  });

  await expect(retryProduct).toBeEnabled();
  await retryProduct.click();
  await expect(deleteDialog).toBeVisible();

  await deleteDialog.getByRole("button", { name: "Borrar producto", exact: true }).click();
  await expect(deleteDialog).toHaveCount(0);
  await expect(
    authedPage.getByRole("status").filter({ hasText: "se borró del catálogo" }),
  ).toBeVisible();
  await expect(
    authedPage.getByText("Todavía no cargaste ningún producto."),
  ).toBeVisible();
});

test("confirma el borrado sin permitir quitar la ultima presentacion", async ({
  authedPage,
}) => {
  await authedPage.goto("/products");
  await authedPage.getByRole("button", { name: "+ Nuevo" }).click();

  const create = authedPage.getByRole("dialog", {
    name: "Nuevo producto",
  });

  await create.getByLabel("Nombre del producto").fill("Producto QA399");
  await create.getByLabel(/obtenés con esta receta/i).fill("12");
  await create.getByRole("button", { name: "Guardar", exact: true }).click();

  await expect(
    authedPage.getByRole("status").filter({
      hasText: "Producto guardado en tu catálogo.",
    }),
  ).toBeVisible();

  await authedPage.getByRole("link", {
    name: "Presentaciones de Producto QA399",
  }).click();

  await expect(
    authedPage.getByRole("heading", {
      level: 1,
      name: "Presentaciones de Producto QA399",
    }),
  ).toBeVisible();

  const unit = authedPage.getByRole("cell", {
    name: "Unidad",
    exact: true,
  });

  await expect(unit).toBeVisible();

  await authedPage.getByRole("button", {
    name: "Quitar Unidad",
    exact: true,
  }).click();

  const last = authedPage.getByRole("dialog", {
    name: "¿Quitar «Unidad»?",
  });

  await expect(last).toBeVisible();
  await last.getByRole("button", {
    name: "Quitar presentación",
    exact: true,
  }).click();

  await expect(last).toHaveCount(0);

  await expect(
    authedPage.getByRole("alert").filter({
      hasText: "Un producto necesita al menos una presentación.",
    }),
  ).toBeVisible();

  await expect(unit).toBeVisible();

  await authedPage.getByRole("button", { name: "+ Nueva" }).click();

  const form = authedPage.getByRole("dialog", {
    name: "Nueva presentación",
  });

  await form.getByLabel("Nombre de la presentación").fill("Caja x6");
  await form.getByLabel("Unidades que contiene").fill("6");

  await form.getByRole("button", {
    name: "Guardar",
    exact: true,
  }).click();

  await expect(
    authedPage.getByRole("status").filter({
      hasText: "Presentación guardada.",
    }),
  ).toBeVisible();

  const box = authedPage.getByRole("cell", {
    name: "Caja x6",
    exact: true,
  });

  await expect(box).toBeVisible();

  const remove = authedPage.getByRole("button", {
    name: "Quitar Caja x6",
    exact: true,
  });

  const confirmation = authedPage.getByRole("dialog", {
    name: "¿Quitar «Caja x6»?",
  });

  await remove.click();
  await expect(confirmation).toBeVisible();

  await confirmation.getByRole("button", {
    name: "Cancelar",
    exact: true,
  }).click();

  await expect(confirmation).toHaveCount(0);
  await expect(box).toBeVisible();

  await remove.click();

  const restorePresentationNetwork = await simulateDelete503(authedPage);

  await confirmation.getByRole("button", {
    name: "Quitar presentación",
    exact: true,
  }).click();

  await expect(
    authedPage.getByRole("alert").filter({
      hasText: "No pudimos quitar la presentación.",
    }),
  ).toBeVisible();

  await expect(box).toBeVisible();
  await expect(unit).toBeVisible();

  await expect(
    authedPage.getByRole("status").filter({
      hasText: "«Caja x6» se quitó.",
    }),
  ).toHaveCount(0);

  await restorePresentationNetwork();

  await expect(remove).toBeEnabled();
  await remove.click();

  await confirmation.getByRole("button", {
    name: "Quitar presentación",
    exact: true,
  }).click();

  await expect(
    authedPage.getByRole("status").filter({
      hasText: "«Caja x6» se quitó.",
    }),
  ).toBeVisible();

  await expect(box).toHaveCount(0);
  await expect(unit).toBeVisible();

  await authedPage.reload();

  await expect(box).toHaveCount(0);
  await expect(unit).toBeVisible();
});
