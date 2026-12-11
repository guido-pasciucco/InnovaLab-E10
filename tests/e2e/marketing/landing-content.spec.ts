import { expect, test } from "../fixtures";

const landings = [
  {
    path: "/",
    destination: "/inicio",
    cta: "Empezar gratis",
  },
  {
    path: "/calculadora-de-costos",
    destination: "/inicio",
    cta: "Calcular mis costos",
  },
  {
    path: "/licitaciones-de-insumos",
    destination: "/licitaciones",
    cta: "Publicar una compra",
  },
  {
    path: "/asistente-ia",
    destination: "/chat-datos",
    cta: "Preguntarle a mis datos",
  },
] as const;

const viewports = [
  { width: 375, height: 812 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
] as const;

// QA397-02: integridad del contenido y responsive de las cuatro landings.
for (const landing of landings) {
  for (const viewport of viewports) {
    test(`${landing.path} conserva su contenido a ${viewport.width}px`, async ({
      page,
    }) => {
      const pageErrors: string[] = [];

      page.on("pageerror", (error) => {
        pageErrors.push(error.message);
      });

      await page.setViewportSize(viewport);
      await page.goto(landing.path);

      const main = page.getByRole("main");

      await expect(
        main.getByRole("heading", { level: 1 }),
      ).toHaveCount(1);

      await expect(
        main.getByRole("heading", { level: 1 }),
      ).toBeVisible();

      const testimonials = main.locator("#testimonios");

      await expect(testimonials).toHaveCount(1);
      await expect(testimonials).toBeVisible();

      await expect(
        testimonials.getByText("Testimonios · Ejemplo ilustrativo", {
          exact: true,
        }),
      ).toBeVisible();

      await expect(
        testimonials.locator("figure"),
      ).toHaveCount(3);

      const faq = main.locator("#preguntas");

      await expect(faq).toHaveCount(1);
      await expect(faq).toBeVisible();

      const firstQuestion = faq.locator("details").first();
      const trigger = firstQuestion.locator("summary");
      const answer = firstQuestion.locator("p");

      await expect(answer).toBeHidden();

      await trigger.focus();
      await expect(trigger).toBeFocused();
      await trigger.press("Enter");

      await expect(answer).toBeVisible();

      await trigger.press("Enter");
      await expect(answer).toBeHidden();

      const finalCta = main.locator(
        'section[aria-labelledby="cta-title"]',
      );

      await expect(finalCta).toBeVisible();

      const link = finalCta.getByRole("link", {
        name: landing.cta,
        exact: true,
      });

      await expect(link).toBeVisible();

      await expect(link).toHaveAttribute(
        "href",
        `/login?next=${encodeURIComponent(landing.destination)}`,
      );

      const dimensions = await page.evaluate(() => ({
        content: document.documentElement.scrollWidth,
        viewport: document.documentElement.clientWidth,
      }));

      expect(dimensions.content).toBe(dimensions.viewport);
      expect(pageErrors).toEqual([]);
    });
  }
}
