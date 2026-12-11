import type { Locator } from "@playwright/test";
import { destinationHref, headerCta } from "@/components/home/navigation";
import { expect, test } from "../fixtures";
import { LoginPage } from "../pages/login.page";

async function boundingBoxes(locators: Locator[]) {
  return Promise.all(locators.map((locator) => locator.boundingBox()));
}

function expectSingleRowWithoutOverlap(
  boxes: Awaited<ReturnType<typeof boundingBoxes>>,
  viewportWidth: number,
) {
  const presentBoxes = boxes.map((box) => {
    expect(box).not.toBeNull();
    if (!box) throw new Error("Expected a visible header control");
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewportWidth);
    return box;
  });

  const firstCenter = presentBoxes[0].y + presentBoxes[0].height / 2;
  for (const [index, box] of presentBoxes.entries()) {
    expect(Math.abs(box.y + box.height / 2 - firstCenter)).toBeLessThanOrEqual(1);
    if (index > 0) {
      const previous = presentBoxes[index - 1];
      expect(previous.x + previous.width).toBeLessThanOrEqual(box.x);
    }
  }

  return presentBoxes;
}

const publicPages = [
  "/",
  "/calculadora-de-costos",
  "/licitaciones-de-insumos",
  "/asistente-ia",
] as const;

const forbiddenText = [
  "escenario",
  "pdf",
  "tu trabajo y costos indirectos",
  "celular funda",
  "un cálculo por cada producto",
  "8 pasos",
] as const;

for (const path of publicPages) {
  test(`${path} loads without a session and shows the shared header and footer`, async ({ page }) => {
    await page.goto(path);

    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("banner")).toBeVisible();
    await expect(page.getByRole("contentinfo")).toBeVisible();

    for (const dropdown of ["Calculadora de costos", "Licitaciones", "Asistente IA"]) {
      await expect(page.getByRole("button", { name: dropdown })).toBeVisible();
    }

    const text = (await page.locator("body").innerText()).toLowerCase();
    for (const banned of forbiddenText) {
      expect(text, `forbidden copy on ${path}`).not.toContain(banned);
    }
  });
}

test("the keyboard opens a dropdown and reaches the calculator break-even section", async ({ page }) => {
  await page.goto("/");

  const trigger = page.getByRole("button", { name: "Calculadora de costos" });
  await trigger.focus();
  await trigger.press("ArrowDown");
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("link", { name: "Ver todo" })).toBeFocused();

  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("link", { name: "Punto de equilibrio" })).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(/\/calculadora-de-costos#equilibrio$/);
  await expect(page.locator("#equilibrio h2")).toBeVisible();

  // Choosing an item closes the menu; reopen it to check the current-page mark.
  await trigger.click();
  await expect(page.getByRole("link", { name: "Ver todo" })).toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("Escape closes the dropdown and returns focus to its trigger", async ({ page }) => {
  await page.goto("/calculadora-de-costos");

  const trigger = page.getByRole("button", { name: "Licitaciones" });
  await trigger.click();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");

  await trigger.press("Escape");

  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(trigger).toBeFocused();
});

test("only one dropdown stays open at a time", async ({ page }) => {
  await page.goto("/");

  const calculator = page.getByRole("button", { name: "Calculadora de costos" });
  const tenders = page.getByRole("button", { name: "Licitaciones" });
  await calculator.click();
  await tenders.click();

  await expect(calculator).toHaveAttribute("aria-expanded", "false");
  await expect(tenders).toHaveAttribute("aria-expanded", "true");
});

test("the mobile menu opens an accordion and navigates to a section", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  await page.getByRole("button", { name: "Menú" }).click();
  const accordion = page.getByRole("button", { name: "Licitaciones" }).last();
  await accordion.click();
  await expect(accordion).toHaveAttribute("aria-expanded", "true");

  await page.getByRole("link", { name: "Qué es" }).click();

  await expect(page).toHaveURL(/\/licitaciones-de-insumos#que-es$/);
  await expect(page.locator("#que-es h2")).toBeVisible();
});

for (const width of [320, 360, 375, 390, 430]) {
  test(`the landing header fits all controls at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");

    const header = page.getByRole("banner");
    const logo = header.getByRole("link", { name: "Numora, ir al inicio" });
    const cta = header.getByRole("link", { name: "Empezar", exact: true });
    const menu = header.getByRole("button", { name: "Menú" });

    await expect(logo).toBeVisible();
    await expect(cta).toBeVisible();
    await expect(menu).toBeVisible();

    const controls = expectSingleRowWithoutOverlap(
      await boundingBoxes([logo, cta, menu]),
      width,
    );
    const metrics = await header.evaluate((element) => {
      const logoImage = element.querySelector<HTMLImageElement>(
        'a[aria-label="Numora, ir al inicio"] img',
      );

      return {
        documentWidth: document.documentElement.scrollWidth,
        viewportWidth: document.documentElement.clientWidth,
        logoComplete: logoImage?.complete ?? false,
        logoNaturalWidth: logoImage?.naturalWidth ?? 0,
        logoNaturalHeight: logoImage?.naturalHeight ?? 0,
        logoObjectFit: logoImage ? getComputedStyle(logoImage).objectFit : null,
      };
    });

    for (const button of controls.slice(1)) {
      expect(button.width).toBeGreaterThanOrEqual(44);
      expect(button.height).toBeGreaterThanOrEqual(44);
    }
    expect(controls[0].width).toBeCloseTo(
      Math.min(144, Math.max(96, width * 0.32)),
      0,
    );
    expect(metrics.documentWidth).toBe(metrics.viewportWidth);
    expect(metrics.logoComplete).toBe(true);
    expect(metrics.logoNaturalWidth).toBeGreaterThan(0);
    expect(metrics.logoNaturalHeight).toBeGreaterThan(0);
    expect(metrics.logoNaturalWidth / metrics.logoNaturalHeight).toBeCloseTo(1696 / 356, 1);
    expect(metrics.logoObjectFit).toBe("contain");

    await menu.click();
    await expect(menu).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByRole("navigation", { name: "Navegación de secciones" })).toBeVisible();
    await expect(cta).toHaveAttribute(
      "href",
      destinationHref(headerCta("/").destination, false),
    );
  });
}

for (const width of [639, 640, 767, 768, 1023, 1024, 1440]) {
  test(`the landing header keeps its responsive layout at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");

    const header = page.getByRole("banner");
    const logo = header.getByRole("link", { name: "Numora, ir al inicio" });
    const cta = header.getByRole("link", {
      name: width >= 1024 ? headerCta("/").label : "Empezar",
    });
    const controls: Locator[] = [logo];

    if (width < 1024) {
      const menu = header.getByRole("button", { name: "Menú" });
      await expect(menu).toBeVisible();
      controls.push(cta, menu);
    } else {
      await expect(header.getByRole("button", { name: "Menú" })).toBeHidden();
      for (const name of ["Calculadora de costos", "Licitaciones", "Asistente IA"]) {
        controls.push(header.getByRole("button", { name }));
      }
      controls.push(header.getByRole("link", { name: "Iniciar sesión" }), cta);
    }

    for (const control of controls) await expect(control).toBeVisible();
    const boxes = expectSingleRowWithoutOverlap(await boundingBoxes(controls), width);
    for (const control of boxes.slice(1)) {
      expect(control.width).toBeGreaterThanOrEqual(44);
      expect(control.height).toBeGreaterThanOrEqual(44);
    }
    await expect(cta).toHaveAttribute(
      "href",
      destinationHref(headerCta("/").destination, false),
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  });
}

test("a public CTA sends an anonymous visitor through login and back to the destination", async ({
  page,
  user,
}) => {
  await page.goto("/calculadora-de-costos");
  await page.getByRole("link", { name: "Calcular mis costos" }).first().click();

  await expect(page).toHaveURL(/\/login\?next=/);

  const loginPage = new LoginPage(page);
  await loginPage.logIn(user);

  await expect(page).toHaveURL("/inicio");
});

// QA397-01: el CTA responsive debe conservar el destino de cada producto.
for (const { path, destination } of [
  { path: "/calculadora-de-costos", destination: "/inicio" },
  { path: "/licitaciones-de-insumos", destination: "/licitaciones" },
  { path: "/asistente-ia", destination: "/chat-datos" },
]) {
  for (const width of [320, 375]) {
    test(`${path} conserva el header y su CTA a ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(path);

      const header = page.getByRole("banner");

      const logo = header.getByRole("link", {
        name: "Numora, ir al inicio",
      });

      const cta = header.getByRole("link", {
        name: "Empezar",
        exact: true,
      });

      const menu = header.getByRole("button", {
        name: "Menú",
      });

      await expect(logo).toBeVisible();
      await expect(cta).toBeVisible();
      await expect(menu).toBeVisible();

      const controls = expectSingleRowWithoutOverlap(
        await boundingBoxes([logo, cta, menu]),
        width,
      );

      for (const control of controls.slice(1)) {
        expect(control.width).toBeGreaterThanOrEqual(44);
        expect(control.height).toBeGreaterThanOrEqual(44);
      }

      await expect(cta).toHaveAttribute(
        "href",
        `/login?next=${encodeURIComponent(destination)}`,
      );

      await cta.click();

      await expect(page).toHaveURL(
        `/login?next=${encodeURIComponent(destination)}`,
      );
    });
  }
}
