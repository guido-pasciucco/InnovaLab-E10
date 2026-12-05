import { expect, test } from "../fixtures";
import type { Page } from "@playwright/test";

// Reference implementation of the list pagination pattern (#352). The data
// is created through the UI because this flow owns the catalog form; the
// assertions only drive the list and its URL.

async function createSupply(page: Page, name: string): Promise<void> {
  await page.getByRole("button", { name: "+ Nuevo" }).click();
  await page.getByLabel("Nombre del insumo").fill(name);
  await page.getByRole("textbox", { name: "Precio de compra" }).fill("100");
  await page.getByRole("combobox", { name: "Unidad de medida" }).selectOption("kg");
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(page.getByRole("cell", { name, exact: true })).toBeVisible();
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
