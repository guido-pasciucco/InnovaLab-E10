import { expect, test } from "../fixtures";

// Flow 1 navbar: the section menu opens with the Argentina month and switches
// to tenders; the sidebar follows the section and keeps the eight business
// pages. The label is computed here the same way the server computes it, so
// the test does not depend on a hard-coded month.
function currentMonthLabel(): string {
  const month = new Intl.DateTimeFormat("es-AR", {
    month: "long",
    timeZone: "America/Argentina/Buenos_Aires",
  }).format(new Date());
  return month.charAt(0).toUpperCase() + month.slice(1);
}

test("el navbar cambia a licitaciones y el sidebar muestra sus páginas", async ({ authedPage }) => {
  await authedPage.goto("/supplies");
  const sections = authedPage.getByRole("navigation", { name: "Secciones" });
  const sidebar = authedPage.getByRole("navigation", { name: "Principal" });

  await sections.getByRole("link", { name: "Licitaciones" }).click();

  await expect(authedPage).toHaveURL("/licitaciones");
  await expect(authedPage.getByRole("heading", { name: "Licitaciones", level: 1 })).toBeVisible();
  await expect(sections.getByRole("link", { name: "Licitaciones" })).toHaveAttribute("aria-current", "page");
  await expect(sidebar.getByRole("link", { name: "Insumos" })).toHaveCount(0);

  await sidebar.getByRole("link", { name: "Proveedores" }).click();
  await expect(authedPage).toHaveURL("/proveedores");

  const monthTab = sections.getByRole("link", { name: currentMonthLabel() });
  await monthTab.click();
  await expect(authedPage).toHaveURL("/inicio");
  await expect(monthTab).toHaveAttribute("aria-current", "page");
  await expect(sidebar.getByRole("link")).toHaveCount(9);

  const expectedRoutes = [
    "/inicio",
    "/supplies",
    "/products",
    "/period-costs",
    "/total-costs",
    "/precios",
    "/equilibrio",
    "/versiones",
    "/licitaciones",
  ];

  for (const href of expectedRoutes) {
    await expect(sidebar.locator(`a[href="${href}"]`)).toHaveCount(1);
  }
  await expect(sidebar.getByRole("link", { name: "Productos" })).toBeVisible();
});

// QA384-03: la navegación mensual conserva sus estados al usar el historial.
for (const viewport of [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
]) {
  test(`navegación mensual y estados activos en ${viewport.width}px`, async ({
    authedPage,
  }) => {
    await authedPage.setViewportSize(viewport);
    await authedPage.goto("/inicio");

    const sections = authedPage.getByRole("navigation", {
      name: "Secciones",
    });

    const sidebar = authedPage.getByRole("navigation", {
      name: "Principal",
    });

    const month = sections.getByRole("link", {
      name: currentMonthLabel(),
      exact: true,
    });

    const tenders = sections.getByRole("link", {
      name: "Licitaciones",
      exact: true,
    });

    const supplies = sidebar.getByRole("link", {
      name: "Insumos",
      exact: true,
    });

    await expect(month).toHaveAttribute("aria-current", "page");

    await expect(
      sidebar.getByRole("link", { name: "Inicio", exact: true }),
    ).toHaveAttribute("aria-current", "page");

    // Navegación por teclado.
    await supplies.focus();
    await expect(supplies).toBeFocused();
    await authedPage.keyboard.press("Enter");

    await expect(authedPage).toHaveURL("/supplies");
    await expect(supplies).toHaveAttribute("aria-current", "page");
    await expect(month).toHaveAttribute("aria-current", "page");

    await tenders.click();

    await expect(authedPage).toHaveURL("/licitaciones");
    await expect(tenders).toHaveAttribute("aria-current", "page");

    // Atrás.
    await authedPage.goBack();

    await expect(authedPage).toHaveURL("/supplies");
    await expect(month).toHaveAttribute("aria-current", "page");
    await expect(supplies).toHaveAttribute("aria-current", "page");

    // Adelante.
    await authedPage.goForward();

    await expect(authedPage).toHaveURL("/licitaciones");
    await expect(tenders).toHaveAttribute("aria-current", "page");

    // Regreso a Inicio.
    await month.click();

    await expect(authedPage).toHaveURL("/inicio");
    await expect(month).toHaveAttribute("aria-current", "page");

    await expect(
      sidebar.locator('[aria-current="page"]'),
    ).toHaveCount(1);

    await expect(
      sections.locator('[aria-current="page"]'),
    ).toHaveCount(1);

    // Los controles de sesión siguen accesibles.
    await expect(
      authedPage.getByRole("button", { name: "Mi perfil" }),
    ).toBeVisible();

    await expect(
      authedPage.getByRole("button", { name: "Cerrar sesión" }),
    ).toBeVisible();
  });
}
