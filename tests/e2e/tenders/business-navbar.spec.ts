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
  await expect(sidebar.getByRole("link")).toHaveCount(8);
  await expect(sidebar.getByRole("link", { name: "Productos" })).toBeVisible();
});
