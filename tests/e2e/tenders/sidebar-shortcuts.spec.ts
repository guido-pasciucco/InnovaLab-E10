import { expect, test } from "../fixtures";

// QA409-02: acceso transversal a Licitaciones desde el sidebar.
for (const viewport of [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
]) {
  test(`acceso directo a Licitaciones en ${viewport.width}px`, async ({
    authedPage,
  }) => {
    await authedPage.setViewportSize(viewport);
    await authedPage.goto("/supplies");

    const sidebar = authedPage.getByRole("navigation", {
      name: "Principal",
    });

    const shortcut = sidebar.getByRole("link", {
      name: "Licitaciones",
      exact: true,
    });

    const originalRoutes = [
      "/inicio",
      "/supplies",
      "/products",
      "/period-costs",
      "/total-costs",
      "/precios",
      "/equilibrio",
      "/versiones",
    ];

    for (const href of originalRoutes) {
      await expect(
        sidebar.locator(`a[href="${href}"]`),
      ).toHaveCount(1);
    }

    await expect(shortcut).toHaveCount(1);
    await expect(shortcut).toBeVisible();
    await expect(shortcut).not.toHaveAttribute("aria-current", "page");

    // El acceso permanece disponible al cambiar de pantalla.
    await sidebar.getByRole("link", {
      name: "Productos",
      exact: true,
    }).click();

    await expect(authedPage).toHaveURL("/products");
    await expect(shortcut).toHaveCount(1);

    // Acceso directo sin utilizar el navbar.
    await shortcut.click();

    await expect(authedPage).toHaveURL("/licitaciones");
    await expect(shortcut).toHaveCount(1);
    await expect(shortcut).toHaveAttribute("aria-current", "page");

    const suppliers = sidebar.getByRole("link", {
      name: "Proveedores",
      exact: true,
    });

    await suppliers.click();

    await expect(authedPage).toHaveURL("/proveedores");
    await expect(suppliers).toHaveAttribute("aria-current", "page");
    await expect(shortcut).toHaveCount(1);
    await expect(shortcut).not.toHaveAttribute("aria-current", "page");

    await shortcut.click();

    await expect(authedPage).toHaveURL("/licitaciones");
    await expect(shortcut).toHaveAttribute("aria-current", "page");

    await expect(
      sidebar.locator('[aria-current="page"]'),
    ).toHaveCount(1);
  });
}
