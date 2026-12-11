import { describe, expect, it } from "vitest";

import {
  CHAT_DATOS_SECTION,
  NAV_SECTIONS,
  SIDEBAR_SHORTCUTS,
  isActivePath,
  navLinkClassName,
  navSections,
  sectionFromPathname,
  sidebarShortcuts,
} from "./nav-sections";

describe("NAV_SECTIONS", () => {
  it("opens the catalog sidebar with the home page", () => {
    const catalog = NAV_SECTIONS.find((section) => section.id === "catalogo");

    expect(catalog?.items[0]).toEqual(expect.objectContaining({ href: "/inicio", label: "Inicio" }));
  });

  it("lists period costs in the catalog sidebar items", () => {
    const catalog = NAV_SECTIONS.find((section) => section.id === "catalogo");

    expect(catalog?.items).toContainEqual(
      expect.objectContaining({ href: "/period-costs", label: "Gastos del período" }),
    );
  });

  it("lists the total cost per product after the period costs", () => {
    const catalog = NAV_SECTIONS.find((section) => section.id === "catalogo");
    const hrefs = catalog?.items.map((item) => item.href);

    expect(catalog?.items).toContainEqual(
      expect.objectContaining({ href: "/total-costs", label: "Costo total" }),
    );
    expect(hrefs?.indexOf("/total-costs")).toBeGreaterThan(hrefs?.indexOf("/period-costs") ?? Infinity);
  });

  it("lists pricing right after the total cost", () => {
    const catalog = NAV_SECTIONS.find((section) => section.id === "catalogo");
    const hrefs = catalog?.items.map((item) => item.href);

    expect(catalog?.items).toContainEqual(expect.objectContaining({ href: "/precios", label: "Precios" }));
    expect(hrefs?.indexOf("/precios")).toBe((hrefs?.indexOf("/total-costs") ?? -2) + 1);
  });

  it("lists versions right after the break-even", () => {
    const catalog = NAV_SECTIONS.find((section) => section.id === "catalogo");
    const hrefs = catalog?.items.map((item) => item.href);

    expect(catalog?.items).toContainEqual(
      expect.objectContaining({ href: "/versiones", label: "Versiones" }),
    );
    expect(hrefs?.indexOf("/versiones")).toBe((hrefs?.indexOf("/equilibrio") ?? -2) + 1);
  });

  it("lists the break-even right after pricing", () => {
    const catalog = NAV_SECTIONS.find((section) => section.id === "catalogo");
    const hrefs = catalog?.items.map((item) => item.href);

    expect(catalog?.items).toContainEqual(
      expect.objectContaining({ href: "/equilibrio", label: "Punto de Equilibrio" }),
    );
    expect(hrefs?.indexOf("/equilibrio")).toBe((hrefs?.indexOf("/precios") ?? -2) + 1);
  });
});

describe("navSections", () => {
  it("labels the first tab with the month computed on the server", () => {
    const sections = navSections({ chatDatosEnabled: false, currentMonthLabel: "Diciembre" });

    expect(sections[0].label).toBe("Diciembre");
    expect(sections[0].href).toBe("/inicio");
    expect(sections[0].items).toHaveLength(8);
    expect(sections[1].label).toBe("Licitaciones");
  });

  it("never shows the old catalog label", () => {
    const sections = navSections({ chatDatosEnabled: false });

    expect(sections.some((section) => section.label === "Catálogo")).toBe(false);
  });

  it("has no chat tab while the feature is off", () => {
    const sections = navSections({ chatDatosEnabled: false });

    expect(sections.map((section) => section.id)).toEqual(["catalogo", "licitaciones"]);
    expect(sections.some((section) => section.href === "/chat-datos")).toBe(false);
  });

  it("adds the chat tab last when the feature is on", () => {
    const sections = navSections({ chatDatosEnabled: true });

    expect(sections.map((section) => section.id)).toEqual(["catalogo", "licitaciones", "chat-datos"]);
    expect(sections[2]).toBe(CHAT_DATOS_SECTION);
    expect(CHAT_DATOS_SECTION.label).toBe("Chateá con tus datos");
  });

  it("does not change the base sections", () => {
    navSections({ chatDatosEnabled: true });

    expect(NAV_SECTIONS).toHaveLength(2);
  });
});

describe("navLinkClassName", () => {
  it("shares the active style between the navbar and the sidebar", () => {
    expect(navLinkClassName(true)).toContain("bg-brand-green-50 text-brand-green-700");
    expect(navLinkClassName(false)).toContain("text-fg-muted hover:bg-brand-green-50");
  });
});

describe("sectionFromPathname", () => {
  it.each([
    { path: "/inicio", section: "catalogo" },
    { path: "/supplies", section: "catalogo" },
    { path: "/products", section: "catalogo" },
    { path: "/period-costs", section: "catalogo" },
    { path: "/total-costs", section: "catalogo" },
    { path: "/precios", section: "catalogo" },
    { path: "/equilibrio", section: "catalogo" },
    { path: "/licitaciones", section: "licitaciones" },
    { path: "/proveedores", section: "licitaciones" },
  ])("selects the $section section for $path", ({ path, section }) => {
    expect(sectionFromPathname(path).id).toBe(section);
  });

  it("finds the chat section under its path", () => {
    const sections = navSections({ chatDatosEnabled: true });

    expect(sectionFromPathname("/chat-datos", sections).id).toBe("chat-datos");
    expect(sectionFromPathname("/products", sections).id).toBe("catalogo");
  });

  it("falls back to the first section when the chat is off", () => {
    const sections = navSections({ chatDatosEnabled: false });

    expect(sectionFromPathname("/chat-datos", sections).id).toBe("catalogo");
  });

  it("keeps working without the sections argument", () => {
    expect(sectionFromPathname("/licitaciones").id).toBe("licitaciones");
  });
});

describe("SIDEBAR_SHORTCUTS", () => {
  it("keeps Licitaciones within reach from the catalog", () => {
    expect(SIDEBAR_SHORTCUTS).toContainEqual(
      expect.objectContaining({ href: "/licitaciones", label: "Licitaciones" }),
    );
  });

  it("does not repeat a shortcut already present in the current section", () => {
    const licitaciones = NAV_SECTIONS.find((section) => section.id === "licitaciones");
    const catalogo = NAV_SECTIONS.find((section) => section.id === "catalogo");

    expect(licitaciones && sidebarShortcuts(licitaciones)).toEqual([]);
    expect(catalogo && sidebarShortcuts(catalogo)).toContainEqual(
      expect.objectContaining({ href: "/licitaciones" }),
    );
  });
});


// QA409-01: cobertura del acceso transversal en todas las secciones.
describe("accesos transversales del sidebar", () => {
  it("mantiene Licitaciones disponible desde Chat con tus datos", () => {
    const sections = navSections({ chatDatosEnabled: true });
    const chat = sectionFromPathname("/chat-datos", sections);

    expect(chat.id).toBe("chat-datos");
    expect(sidebarShortcuts(chat)).toEqual([
      expect.objectContaining({
        href: "/licitaciones",
        label: "Licitaciones",
      }),
    ]);
  });

  it.each([true, false])(
    "conserva las rutas originales sin duplicados con chat habilitado=%s",
    (chatDatosEnabled) => {
      for (const section of navSections({ chatDatosEnabled })) {
        const items = [...section.items, ...sidebarShortcuts(section)];
        const hrefs = items.map((item) => item.href);

        expect(new Set(hrefs).size).toBe(hrefs.length);

        expect(
          hrefs.filter((href) => href === "/licitaciones"),
        ).toHaveLength(1);

        expect(hrefs.slice(0, section.items.length)).toEqual(
          section.items.map((item) => item.href),
        );
      }
    },
  );

  it.each([
    ["/licitaciones", true],
    ["/licitaciones/nueva", true],
    ["/licitaciones/123", true],
    ["/proveedores", false],
    ["/licitaciones-otra", false],
    ["/chat-datos", false],
  ] as const)(
    "determina el estado activo de Licitaciones desde %s",
    (pathname, active) => {
      expect(isActivePath(pathname, "/licitaciones")).toBe(active);
    },
  );
});
