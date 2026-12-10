import { expect, test } from "../fixtures";
import type { Page } from "@playwright/test";

// Reference implementation of the list pagination pattern (#352). The data
// is created through the UI because this flow owns the catalog form; the
// assertions only drive the list and its URL.

async function createSupply(
  page: Page,
  name: string,
  purchaseUnit = "kg",
): Promise<void> {
  await page.getByRole("button", { name: "+ Nuevo" }).click();
  await page.getByLabel("Nombre del insumo").fill(name);
  await page.getByRole("textbox", { name: "Precio de compra" }).fill("100");
  await page
    .getByRole("combobox", { name: "Unidad de medida" })
    .selectOption(purchaseUnit);
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

async function deleteSupply(
  page: Page,
  name: string,
  noun = "insumo",
): Promise<void> {
  await page.getByRole("button", { name: `Borrar ${name}` }).click();
  const dialog = page.getByRole("dialog", { name: `¿Borrar «${name}»?` });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: `Borrar ${noun}` }).click();
}

async function createPackaging(page: Page, name: string): Promise<void> {
  await page.getByRole("button", { name: "+ Nuevo" }).click();
  const dialog = page.getByRole("dialog", { name: "Nuevo packaging" });
  await dialog.getByLabel("Nombre del packaging").fill(name);
  await dialog.getByRole("textbox", { name: "Precio de compra" }).fill("100");
  await dialog.getByRole("combobox", { name: "Unidad de medida" }).selectOption("unidad");
  await dialog.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

test("los controles de página navegan por la URL y conservan los filtros", async ({
  authedPage,
}) => {
  await authedPage.goto("/supplies");
  await createSupply(authedPage, "Harina 000");
  await createSupply(authedPage, "Azúcar");

  await authedPage.goto("/supplies?page=1&pageSize=1&origen=qa");
  const pagination = authedPage.getByRole("navigation", { name: "Paginación" });
  await expect(pagination.getByText("Página 1")).toBeVisible();
  await expect(
    authedPage.getByRole("cell", { name: "Harina 000", exact: true }),
  ).toBeVisible();
  await expect(authedPage.getByRole("cell", { name: "Azúcar", exact: true })).toHaveCount(0);

  const next = pagination.getByRole("link", { name: "Siguiente" });
  await expect(next).toHaveAttribute("href", "/supplies?origen=qa&page=2&pageSize=1");
  await next.click();

  await expect(authedPage).toHaveURL("/supplies?origen=qa&page=2&pageSize=1");
  await expect(authedPage.getByRole("cell", { name: "Azúcar", exact: true })).toBeVisible();
  await expect(
    authedPage.getByRole("cell", { name: "Harina 000", exact: true }),
  ).toHaveCount(0);
  await expect(
    pagination.getByRole("link", { name: "Anterior" }),
  ).toHaveAttribute("href", "/supplies?origen=qa&page=1&pageSize=1");

  await authedPage.goBack();
  await expect(authedPage).toHaveURL("/supplies?page=1&pageSize=1&origen=qa");
  await authedPage.goForward();
  await expect(authedPage).toHaveURL("/supplies?origen=qa&page=2&pageSize=1");
});

test("la búsqueda filtra el catálogo completo, no solo la página", async ({
  authedPage,
}) => {
  await authedPage.goto("/supplies");
  await createSupply(authedPage, "Harina 000");
  await createSupply(authedPage, "Azúcar");
  await createSupply(authedPage, "Sal fina");

  // "Azúcar" sería la segunda fila sin el filtro: con q= aparece en la página 1.
  await authedPage.goto("/supplies?page=1&pageSize=1&q=azucar");
  await expect(authedPage.getByRole("cell", { name: "Azúcar", exact: true })).toBeVisible();
  await expect(
    authedPage.getByRole("cell", { name: "Harina 000", exact: true }),
  ).toHaveCount(0);
  await expect(authedPage.getByRole("navigation", { name: "Paginación" })).toHaveCount(0);

  await authedPage.getByLabel("Buscar", { exact: true }).fill("sal");
  await expect(authedPage).toHaveURL("/supplies?q=sal&page=1&pageSize=1");
  await expect(authedPage.getByRole("cell", { name: "Sal fina", exact: true })).toBeVisible();
  await expect(authedPage.getByRole("cell", { name: "Azúcar", exact: true })).toHaveCount(0);
});

test("las pestañas filtran antes de paginar y muestran los totales completos", async ({
  authedPage,
}) => {
  await authedPage.goto("/supplies");
  await createSupply(authedPage, "Harina 000");
  await createSupply(authedPage, "Azúcar");
  await authedPage.getByRole("tab", { name: /Packaging/ }).click();
  await expect(authedPage).toHaveURL(/kind=packaging/);
  await createPackaging(authedPage, "Bolsa kraft");

  await authedPage.goto("/supplies?kind=packaging&pageSize=1");
  await expect(authedPage.getByRole("tab", { name: "Insumos (2)" })).toBeVisible();
  await expect(authedPage.getByRole("tab", { name: "Packaging (1)" })).toBeVisible();
  await expect(
    authedPage.getByRole("cell", { name: "Bolsa kraft", exact: true }),
  ).toBeVisible();

  await authedPage.getByRole("tab", { name: "Insumos (2)" }).click();
  await expect(authedPage).toHaveURL("/supplies?page=1&pageSize=1");
  await expect(authedPage.getByRole("cell", { name: "Harina 000", exact: true })).toBeVisible();
  await expect(authedPage.getByRole("cell", { name: "Bolsa kraft", exact: true })).toHaveCount(0);
});

test("crear y borrar funciona con el catálogo paginado", async ({ authedPage }) => {
  await authedPage.goto("/supplies");
  await createSupply(authedPage, "Harina 000");
  await createSupply(authedPage, "Azúcar");

  await authedPage.goto("/supplies?page=2&pageSize=1");
  await createSupply(authedPage, "Sal fina");
  await expect(authedPage.getByRole("tab", { name: "Insumos (3)" })).toBeVisible();

  const pagination = authedPage.getByRole("navigation", { name: "Paginación" });
  await pagination.getByRole("link", { name: "Siguiente" }).click();
  await expect(authedPage).toHaveURL("/supplies?page=3&pageSize=1");
  await expect(authedPage.getByRole("cell", { name: "Sal fina", exact: true })).toBeVisible();

  await deleteSupply(authedPage, "Sal fina");
  await expect(authedPage.getByRole("tab", { name: "Insumos (2)" })).toBeVisible();
  await expect(authedPage.getByRole("cell", { name: "Sal fina", exact: true })).toHaveCount(0);
});

test("los parámetros inválidos caen al default sin romper el listado", async ({
  authedPage,
}) => {
  await authedPage.goto("/supplies");
  await createSupply(authedPage, "Harina 000");
  await createSupply(authedPage, "Azúcar");

  await authedPage.goto("/supplies?page=-1&pageSize=999");

  await expect(
    authedPage.getByRole("cell", { name: "Harina 000", exact: true }),
  ).toBeVisible();
  await expect(authedPage.getByRole("cell", { name: "Azúcar", exact: true })).toBeVisible();
  await expect(authedPage.getByRole("navigation", { name: "Paginación" })).toHaveCount(0);
});

test("el buscador conserva el texto escrito carácter por carácter", async ({
  authedPage,
}) => {
  await authedPage.goto("/supplies");
  await createSupply(authedPage, "Harina especial");
  await createSupply(authedPage, "Azucar");

  // Escritura secuencial: cada pulsación dispara una navegación potencial.
  const search = authedPage.getByLabel("Buscar", { exact: true });
  await search.focus();
  await authedPage.keyboard.type("Harina", { delay: 40 });

  await expect(search).toHaveValue("Harina");
  await expect(authedPage).toHaveURL("/supplies?q=Harina&page=1&pageSize=20");
  await expect(
    authedPage.getByRole("cell", { name: "Harina especial", exact: true }),
  ).toBeVisible();
  await expect(authedPage.getByRole("cell", { name: "Azucar", exact: true })).toHaveCount(0);
});

for (const { name, purchaseUnit, query } of [
  { name: "Aceite QA", purchaseUnit: "L", query: "ml" },
  { name: "Cinta QA", purchaseUnit: "cm", query: "mm" },
  { name: "Huevos QA", purchaseUnit: "docena", query: "unidad" },
]) {
  test(`la búsqueda por unidad mínima derivada encuentra ${purchaseUnit} → ${query}`, async ({
    authedPage,
  }) => {
    await authedPage.goto("/supplies");
    await createSupply(authedPage, name, purchaseUnit);
    await createSupply(authedPage, "Azucar");

    await authedPage.getByLabel("Buscar", { exact: true }).fill(query);

    await expect(authedPage).toHaveURL(new RegExp(`q=${query}`));
    await expect(
      authedPage.getByRole("cell", { name, exact: true }),
    ).toBeVisible();
    await expect(authedPage.getByRole("cell", { name: "Azucar", exact: true })).toHaveCount(0);
  });
}

test("borrar el último ítem de una página vuelve a una página válida", async ({
  authedPage,
}) => {
  await authedPage.goto("/supplies");
  await createSupply(authedPage, "Harina 000");
  await createSupply(authedPage, "Azúcar");

  await authedPage.goto("/supplies?page=2&pageSize=1&origen=qa");
  await expect(authedPage.getByRole("cell", { name: "Azúcar", exact: true })).toBeVisible();

  await deleteSupply(authedPage, "Azúcar");

  await expect(authedPage).toHaveURL("/supplies?origen=qa&page=1&pageSize=1");
  await expect(
    authedPage.getByRole("cell", { name: "Harina 000", exact: true }),
  ).toBeVisible();
  await expect(authedPage.getByText("Todavía no cargaste ningún insumo.")).toHaveCount(0);
  await expect(authedPage.getByRole("tab", { name: "Insumos (1)" })).toBeVisible();
});

test("cancelar la confirmación no ejecuta el borrado", async ({ authedPage }) => {
  await authedPage.goto("/supplies");
  await createSupply(authedPage, "Harina 000");

  await authedPage.getByRole("button", { name: "Borrar Harina 000" }).click();
  const dialog = authedPage.getByRole("dialog", { name: "¿Borrar «Harina 000»?" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Cancelar" }).click();

  await expect(dialog).toHaveCount(0);
  await expect(
    authedPage.getByRole("cell", { name: "Harina 000", exact: true }),
  ).toBeVisible();
  await expect(authedPage.getByRole("tab", { name: "Insumos (1)" })).toBeVisible();
});

test("las pestañas navegan con flechas, Home y End", async ({ authedPage }) => {
  await authedPage.goto("/supplies");
  const supplyTab = authedPage.getByRole("tab", { name: /Insumos/ });
  const packagingTab = authedPage.getByRole("tab", { name: /Packaging/ });
  const panel = authedPage.getByRole("tabpanel");

  await expect(supplyTab).toHaveAttribute("aria-selected", "true");
  await expect(supplyTab).toHaveAttribute("aria-controls", "supplies-panel");
  await expect(supplyTab).toHaveAttribute("tabindex", "0");
  await expect(packagingTab).toHaveAttribute("tabindex", "-1");
  await expect(panel).toHaveAttribute("aria-labelledby", "supplies-tab-supply");

  await supplyTab.focus();
  await authedPage.keyboard.press("ArrowRight");
  await expect(authedPage).toHaveURL(/kind=packaging/);
  await expect(packagingTab).toBeFocused();
  await expect(packagingTab).toHaveAttribute("aria-selected", "true");
  await expect(panel).toHaveAttribute("aria-labelledby", "supplies-tab-packaging");

  await authedPage.keyboard.press("Home");
  await expect(authedPage).toHaveURL("/supplies?page=1&pageSize=20");
  await expect(supplyTab).toBeFocused();

  await authedPage.keyboard.press("End");
  await expect(authedPage).toHaveURL(/kind=packaging/);
  await expect(packagingTab).toBeFocused();

  await authedPage.keyboard.press("ArrowLeft");
  await expect(authedPage).toHaveURL("/supplies?page=1&pageSize=20");
  await expect(supplyTab).toBeFocused();
});

// QA-382-01: una búsqueda pendiente no debe ganarle al cambio de pestaña.
// Sin esperas fijas: después del cambio se busca en Packaging y se espera su
// URL exacta. El debounce viejo vence antes que el nuevo, así que si siguiera
// vivo la URL final perdería `kind=packaging` o traería `q=Harina`.
const QA_SEARCH_URL = "/supplies?kind=packaging&q=Bolsa&page=1&pageSize=20";

async function searchPackagingAfterTabChange(page: Page): Promise<void> {
  await expect(page).toHaveURL("/supplies?kind=packaging&page=1&pageSize=20");
  const search = page.getByLabel("Buscar", { exact: true });
  await expect(search).toHaveValue("");
  await search.fill("Bolsa");
  await expect(page).toHaveURL(QA_SEARCH_URL);
  await expect(search).toHaveValue("Bolsa");
  await expect(page.getByRole("tab", { name: /Packaging/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByRole("cell", { name: "Bolsa kraft", exact: true })).toBeVisible();
}

test("QA-382-01A: cambiar de pestaña con clic cancela la búsqueda pendiente", async ({
  authedPage,
}) => {
  await authedPage.goto("/supplies?kind=packaging");
  await createPackaging(authedPage, "Bolsa kraft");
  await authedPage.goto("/supplies");
  await createSupply(authedPage, "Harina 000");
  await authedPage.getByLabel("Buscar", { exact: true }).fill("Harina");

  await authedPage.getByRole("tab", { name: /Packaging/ }).click();
  await searchPackagingAfterTabChange(authedPage);
});

test("QA-382-01B: cambiar de pestaña con teclado cancela la búsqueda pendiente", async ({
  authedPage,
}) => {
  await authedPage.goto("/supplies?kind=packaging");
  await createPackaging(authedPage, "Bolsa kraft");
  await authedPage.goto("/supplies");
  await createSupply(authedPage, "Harina 000");
  await authedPage.getByLabel("Buscar", { exact: true }).fill("Harina");

  await authedPage.getByRole("tab", { name: /Insumos/ }).focus();
  await authedPage.keyboard.press("ArrowRight");
  await searchPackagingAfterTabChange(authedPage);
});

test("un clic en la pestaña activa limpia la búsqueda y la lista", async ({ authedPage }) => {
  await authedPage.goto("/supplies");
  await createSupply(authedPage, "Harina 000");
  await createSupply(authedPage, "Azúcar");
  const search = authedPage.getByLabel("Buscar", { exact: true });
  await search.fill("Harina");
  await expect(authedPage).toHaveURL("/supplies?q=Harina&page=1&pageSize=20");
  await expect(authedPage.getByRole("cell", { name: "Azúcar", exact: true })).toHaveCount(0);

  await authedPage.getByRole("tab", { name: /Insumos/ }).click();

  await expect(authedPage).toHaveURL("/supplies?page=1&pageSize=20");
  await expect(search).toHaveValue("");
  await expect(authedPage.getByRole("cell", { name: "Azúcar", exact: true })).toBeVisible();
});

test("una página fuera de rango con búsqueda vuelve a la última página con resultados", async ({
  authedPage,
}) => {
  await authedPage.goto("/supplies");
  await createSupply(authedPage, "Sal fina");
  await createSupply(authedPage, "Sal gruesa");
  await createSupply(authedPage, "Harina 000");

  await authedPage.goto("/supplies?q=sal&page=9&pageSize=1");

  await expect(authedPage).toHaveURL("/supplies?q=sal&page=2&pageSize=1");
  await expect(authedPage.getByRole("cell", { name: "Sal gruesa", exact: true })).toBeVisible();
  await expect(authedPage.getByLabel("Buscar", { exact: true })).toHaveValue("sal");
});

test("una página sin resultados para la búsqueda vuelve a la primera", async ({ authedPage }) => {
  await authedPage.goto("/supplies");
  await createSupply(authedPage, "Harina 000");

  await authedPage.goto("/supplies?q=inexistente&page=3&pageSize=1");

  await expect(authedPage).toHaveURL("/supplies?q=inexistente&page=1&pageSize=1");
});
