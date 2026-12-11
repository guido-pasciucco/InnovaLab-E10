import { expect, test } from "../fixtures";
import { createProductWithIngredient } from "../helpers/product";
import { PeriodCostsPage } from "../pages/period-costs.page";

// P07: the home page summarizes how far the account is from the dashboard.
function argentinaMonth(offset = 0): { period: string; label: string } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const date = new Date(Date.UTC(year, month - 1 + offset, 1));
  const period = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
  const label = new Intl.DateTimeFormat("es-AR", {
    month: "long",
    timeZone: "UTC",
  }).format(date);
  return { period, label: label.charAt(0).toUpperCase() + label.slice(1) };
}

test("the monthly panel opens on the current Argentina month and can query another one", async ({ authedPage }) => {
  const current = argentinaMonth();
  const previous = argentinaMonth(-1);

  await authedPage.goto("/inicio");

  await expect(authedPage.getByText("Mes actual", { exact: true })).toBeVisible();
  await expect(
    authedPage.getByRole("heading", { name: `Actividad de ${current.label} de ${current.period.slice(0, 4)}` }),
  ).toBeVisible();

  await authedPage
    .getByRole("navigation", { name: "Consultar otro mes" })
    .getByRole("link", { name: `${previous.label} de ${previous.period.slice(0, 4)}` })
    .click();

  await expect(authedPage).toHaveURL(`/inicio?period=${previous.period}`);
  await expect(authedPage.getByText("Historial", { exact: true })).toBeVisible();
});

test("an empty account sees its first pending tasks and a pending dashboard", async ({ authedPage }) => {
  await authedPage.goto("/inicio");

  const tasks = authedPage.getByRole("region", { name: "Tareas pendientes" });
  await expect(tasks.getByRole("link", { name: "Cargar tus insumos y packaging" })).toBeVisible();
  await expect(tasks.getByRole("link", { name: "Crear tu primer producto y su receta" })).toBeVisible();
  await expect(authedPage.getByRole("region", { name: "Tu negocio hoy" }).getByText("Pendiente", { exact: true })).toBeVisible();
});

test("loading a supply removes its pending task and counts it", async ({ authedPage }) => {
  await authedPage.goto("/supplies");
  await authedPage.getByRole("button", { name: "+ Nuevo" }).click();
  await authedPage.getByLabel("Nombre del insumo").fill("Harina 000");
  await authedPage.getByRole("textbox", { name: "Precio de compra" }).fill("18750");
  await authedPage.getByRole("combobox", { name: "Unidad de medida" }).selectOption("kg");
  await authedPage.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(authedPage.getByRole("cell", { name: "Harina 000", exact: true })).toBeVisible();

  await authedPage.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Inicio" }).click();

  await expect(authedPage).toHaveURL("/inicio");
  const tasks = authedPage.getByRole("region", { name: "Tareas pendientes" });
  await expect(tasks.getByRole("link", { name: "Cargar tus insumos y packaging" })).toHaveCount(0);
  await expect(tasks.getByRole("link", { name: "Crear tu primer producto y su receta" })).toBeVisible();
});

test("the period costs shortcut opens its screen inside the app shell", async ({ authedPage }) => {
  await authedPage.goto("/inicio");

  await authedPage.getByRole("link", { name: /Cargar gastos del período/ }).click();

  await expect(authedPage).toHaveURL("/period-costs");
  await expect(authedPage.getByRole("navigation", { name: "Principal" })).toBeVisible();
});

// #319: steps 3 and 4 of the validation table. Capacity and expenses are
// loaded but the markup is not; after saving it, the card shows the same
// figure as /equilibrio.
async function arrangePricedProduct(authedPage: import("@playwright/test").Page) {
  await authedPage.goto("/supplies");
  await authedPage.getByRole("button", { name: "+ Nuevo" }).click();
  await authedPage.getByLabel("Nombre del insumo").fill("Harina 000");
  await authedPage.getByRole("textbox", { name: "Precio de compra" }).fill("18750");
  await authedPage.getByRole("combobox", { name: "Unidad de medida" }).selectOption("kg");
  await authedPage.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(authedPage.getByRole("cell", { name: "Harina 000", exact: true })).toBeVisible();

  await createProductWithIngredient(authedPage, {
    name: "Pan flauta", supply: "Harina 000", capacity: "200",
  });
  await expect(authedPage.getByRole("cell", { name: "Pan flauta", exact: true })).toBeVisible();

  const periodCosts = new PeriodCostsPage(authedPage);
  await periodCosts.goto();
  await periodCosts.addLine("Alquiler", "150000");
}

test("asks for the markup, then shows the break-even figure from the engine", async ({ authedPage }) => {
  await arrangePricedProduct(authedPage);
  await authedPage.goto("/inicio");

  const summary = authedPage.getByRole("region", { name: "Tu negocio hoy" });
  const tasks = authedPage.getByRole("region", { name: "Tareas pendientes" });
  await expect(tasks.getByRole("link", { name: "Cargar el recargo de 1 producto" })).toBeVisible();
  await expect(summary.getByText("Pendiente", { exact: true })).toBeVisible();
  await expect(authedPage.getByRole("link", { name: /Ver precios/ })).toBeVisible();
  await expect(authedPage.getByRole("link", { name: /Ver el equilibrio/ })).toBeVisible();

  await authedPage.goto("/precios");
  await authedPage.getByLabel("Recargo por defecto del negocio").fill("30");
  await authedPage.getByRole("button", { name: "Guardar recargo por defecto" }).click();
  await expect(authedPage.getByRole("status")).toContainText("Recargo guardado.");

  await authedPage.goto("/equilibrio");
  const sales = await authedPage.getByText("Equilibrio en ventas").locator("..").locator("dd").innerText();

  await authedPage.goto("/inicio");
  await expect(tasks.getByRole("link", { name: "Cargar el recargo de 1 producto" })).toHaveCount(0);
  await expect(authedPage.getByText("Todo listo para ver el equilibrio.")).toBeVisible();
  const card = summary.getByRole("link", { name: /Equilibrio/ });
  await expect(card).toContainText(sales);
  await expect(card).toContainText("ventas por mes para cubrir los gastos");
  await expect(card).toHaveAttribute("href", "/equilibrio");
  await card.click();
  await expect(authedPage).toHaveURL("/equilibrio");
});

test("el historial no altera los gastos ni las tareas actuales", async ({
  authedPage,
}) => {
  await arrangePricedProduct(authedPage);

  const previous = argentinaMonth(-1);

  await authedPage.goto(`/inicio?period=${previous.period}`);

  await expect(
    authedPage.getByText("Historial", { exact: true }),
  ).toBeVisible();

  const activity = authedPage.getByRole("region", {
    name: /^Actividad de /,
  });

  await expect(
    activity.getByText("Gastos del mes", { exact: true }).locator(".."),
  ).toContainText("0 gastos registrados");

  const summary = authedPage.getByRole("region", {
    name: "Tu negocio hoy",
  });

  await expect(
    summary.getByText("Gastos del período", { exact: true }).locator(".."),
  ).toContainText("$ 150.000,00");

  const tasks = authedPage.getByRole("region", {
    name: "Tareas pendientes",
    exact: true,
  });

  await expect(
    tasks.getByRole("link", { name: "Cargar los gastos del período" }),
  ).toHaveCount(0);

  await authedPage.getByRole("link", {
    name: "Volver al mes actual",
  }).click();

  await expect(authedPage).toHaveURL("/inicio");

  await expect(
    activity.getByText("Gastos del mes", { exact: true }).locator(".."),
  ).toContainText("$ 150.000,00");
});

// QA384-02: los períodos inválidos deben recuperar el mes actual.
for (const { scenario, query } of [
  { scenario: "texto inválido", query: "period=invalido" },
  { scenario: "mes inexistente", query: "period=2026-13" },
  { scenario: "valor vacío", query: "period=" },
  {
    scenario: "parámetros duplicados",
    query: "period=2025-01&period=2025-02",
  },
]) {
  test(`Inicio recupera el mes actual ante ${scenario}`, async ({
    authedPage,
  }) => {
    const current = argentinaMonth();
    const label = `${current.label} de ${current.period.slice(0, 4)}`;

    await authedPage.goto(`/inicio?${query}`);

    await expect(
      authedPage.getByRole("heading", {
        name: `Actividad de ${label}`,
        exact: true,
      }),
    ).toBeVisible();

    await expect(
      authedPage.getByText("Mes actual", { exact: true }),
    ).toBeVisible();

    const selector = authedPage.getByRole("navigation", {
      name: "Consultar otro mes",
    });

    await expect(
      selector.getByRole("link", { name: label, exact: true }),
    ).toHaveAttribute("aria-current", "page");

    await expect(
      selector.locator('[aria-current="page"]'),
    ).toHaveCount(1);

    await expect(
      authedPage.getByRole("link", { name: "Volver al mes actual" }),
    ).toHaveCount(0);
  });
}
