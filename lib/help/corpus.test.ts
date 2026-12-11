import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { readHelpCorpus, readHelpContext } from "./corpus";
import {
  HELP_CONTEXT_MAX_CHARS,
  HELP_TOPIC_RULES,
  normalizeHelpText,
  splitHelpSections,
} from "./sections";

vi.mock("node:fs", async () => {
  const actual = await vi.importActual<typeof import("node:fs")>("node:fs");
  return {
    ...actual,
    readFileSync: (path: string, ...args: unknown[]) => {
      if (
        process.env.TEST_MISSING_DOC === "1" &&
        String(path).endsWith("glosario-ayuda.md")
      ) {
        throw new Error("ENOENT: glosario-ayuda.md");
      }
      const fn = actual.readFileSync as (p: string, ...a: unknown[]) => string;
      return fn(path, ...args);
    },
  };
});

const CONTENT_PATH = join(process.cwd(), "content", "ayuda");

function readAyuda(file: string): string {
  return readFileSync(join(CONTENT_PATH, file), "utf8");
}

function ask(question: string): unknown {
  return { messages: [{ role: "user", content: question }] };
}

const everyKeyword = HELP_TOPIC_RULES.flatMap((rule) => rule.keywords).join(" ");

// Editorial and internal notes that belong to the documents and never to the
// prompt: the preambles carry them, and no rule points at the sections that
// repeat them.
const INTERNAL_NOTES = [
  "23/11/2026",
  "Regla para Mora",
  "revisión funcional pendiente",
  "READ-ONLY",
  "<!--",
  "Advertencias editoriales",
  "Validación pendiente",
  "Hugo",
  "Ariel",
  "Alejandro",
  "Malena",
];

describe("readHelpCorpus", () => {
  it("returns the base product document", () => {
    expect(readHelpCorpus()).toContain("# Ayuda de Numora");
  });
});

describe("readHelpContext", () => {
  it("keeps the three curated documents in the content folder", () => {
    expect(readAyuda("producto.md")).toContain("# Ayuda de Numora");
    expect(readAyuda("glosario-ayuda.md")).toContain("# Mora — Glosario");
    expect(readAyuda("navegacion-ayuda.md")).toContain("# Mora — Guía de navegación");
  });

  it("returns the base document when the question is out of the help scope", () => {
    expect(readHelpContext(ask("¿Cuál es la capital de Francia?"))).toBe(readHelpCorpus());
  });

  it("returns the base document when the body carries no question", () => {
    expect(readHelpContext({ messages: [] })).toBe(readHelpCorpus());
    expect(readHelpContext(undefined)).toBe(readHelpCorpus());
  });

  it("adds the glossary definition when the question asks for a financial concept", () => {
    const context = readHelpContext(ask("¿Qué es el margen?"));

    expect(context).toContain("## Margen sobre el precio");
    expect(context).toContain("## Margen en pesos");
  });

  it("adds the navigation section when the question asks where something is", () => {
    const context = readHelpContext(ask("¿Dónde cargo la harina?"));

    expect(context).toContain("## Insumos y packaging (P08–P09)");
    expect(context).toContain("## Reglas para responder preguntas de navegación");
  });

  it("adds the account section when the question uses a synonym of the access flow", () => {
    const context = readHelpContext(ask("Olvidé mi contraseña, ¿cómo la recupero?"));

    expect(context).toContain("## Acceso a Numora (P00–P06)");
  });

  it("keeps the context within the budget when every topic matches", () => {
    const context = readHelpContext(ask(everyKeyword));

    expect(context.length).toBeLessThanOrEqual(HELP_CONTEXT_MAX_CHARS);
    expect(context.startsWith(readHelpCorpus().trimEnd())).toBe(true);
    expect(context).toContain("## Precio sugerido");
  });

  it("keeps the editorial preamble and the internal notes out of the context", () => {
    const context = readHelpContext(ask(everyKeyword));

    for (const note of INTERNAL_NOTES) {
      expect(context, `el contexto no debe contener «${note}»`).not.toContain(note);
    }
  });

  it("routes the catalog question to the available multiproduct break-even screen", () => {
    const context = readHelpContext(
      ask("¿Cómo veo el tablero multiproducto de todo mi catálogo?"),
    );

    expect(context).toContain("## Tablero global de resultados");
    expect(context).toContain("Punto de Equilibrio");
    expect(context).toContain("equilibrio total en ventas");
    expect(context).not.toContain("pertenece a la fase 2");
  });

  it("describes the current suggested price as markup over total cost", () => {
    const context = readHelpContext(ask("¿Cómo calcula Numora el precio sugerido?"));

    expect(context).toContain("## Precio sugerido");
    expect(context).toContain("precio sugerido = costo total unitario × (1 + recargo decimal)");
    expect(context).toContain("$7.000 con 30 % de recargo da $9.100");
    expect(context).toContain("no garantiza rentabilidad");
  });

  it("selects the period-costs section for a business-costs question", () => {
    const context = readHelpContext(ask("¿Dónde cargo los costos de mi negocio?"));

    expect(context).toContain("## Gastos generales y distribución (P14–P15)");
    expect(context).toContain("## Gastos fijos, indirectos y de estructura");
    expect(context).not.toContain("## Costo variable");
    expect(context).not.toContain("## Costo total unitario");
  });

  it("selects the total-cost definition for a per-unit cost question", () => {
    const context = readHelpContext(ask("¿Cuánto me cuesta producir un alfajor?"));

    expect(context).toContain("## Costo total unitario");
    expect(context).not.toContain("## Gastos generales y distribución (P14–P15)");
    expect(context).not.toContain("## Costo variable");
  });

  it("selects the results tablero for a results question", () => {
    const context = readHelpContext(ask("¿Dónde veo mis resultados?"));

    expect(context).toContain("## Tablero global de resultados");
    expect(context).toContain("Gastos del mes, Unidades para equilibrar y Equilibrio en ventas");
    expect(context).toContain("contribución ponderada, que se calcula pero no se muestra");
    expect(context).not.toContain("## Costo variable");
    expect(context).not.toContain("## Costo total unitario");
  });

  it("orients a margin question to Precios with the real denominations", () => {
    const context = readHelpContext(ask("¿Cómo veo el margen de mis productos?"));

    expect(context).toContain("## Margen sobre el precio");
    expect(context).toContain("«Margen real»");
    expect(context).toContain("**Precios**");
    expect(context).toContain("«Ganancia (por unidad)»");
  });

  it("separates presentation capacity from physical units", () => {
    const context = readHelpContext(ask("¿Qué cargo en la capacidad mensual del producto?"));

    expect(context).toContain("## Capacidad del mes / objetivo de producción");
    expect(context).toContain("unidades físicas elaboradas");
    expect(context).toContain("presentaciones planificadas por las unidades que contiene cada una");
  });

  it("selects both margin definitions for a margin question", () => {
    const context = readHelpContext(ask("¿Qué es el margen?"));

    expect(context).toContain("## Margen sobre el precio");
    expect(context).toContain("## Margen en pesos");
    expect(context).not.toContain("## Equilibrio en pesos");
    expect(context).not.toContain("## Tablero global de resultados");
    expect(context).not.toContain("## Mezcla de productos");
  });

  it("selects margin and markup definitions without mixing them", () => {
    const context = readHelpContext(ask("¿Qué diferencia hay entre margen y recargo?"));

    expect(context).toContain("## Margen sobre el precio");
    expect(context).toContain("## Recargo sobre el costo (markup)");
    expect(context).toContain("## Precio sugerido");
  });

  it("selects the supplies section for a supplies question", () => {
    const context = readHelpContext(ask("¿Dónde registro los insumos?"));

    expect(context).toContain("## Insumos y packaging (P08–P09)");
  });

  it("describes multiproduct break-even as available with its required inputs", () => {
    const context = readHelpContext(ask("¿Puedo calcular el equilibrio multiproducto?"));

    expect(context).toContain("## Punto de equilibrio");
    expect(context).toContain("está disponible en **Punto de Equilibrio**");
    expect(context).toContain("gastos del período, capacidad positiva, costos variables y precios sugeridos");
    expect(context).not.toContain("previsto para fase 2");
  });

  it("explains the contribution and quotas of the complete catalog", () => {
    const context = readHelpContext(
      ask("¿Dónde veo la contribución y las cuotas de todos mis productos juntos?"),
    );

    expect(context).toContain("## Contribución y equilibrio (P17)");
    expect(context).toContain("contribución ponderada");
    expect(context).toContain("cuotas exactas y enteras por fila de venta");
  });

  it("explains the current capacity-based expense distribution and edge cases", () => {
    const context = readHelpContext(
      ask("¿Numora ya reparte los gastos del mes entre los productos?"),
    );

    expect(context).toContain("## Gastos generales y distribución (P14–P15)");
    expect(context).toContain("capacidad mensual positiva");
    expect(context).toContain("capacidad faltante o igual a cero");
    expect(context).toContain("no hay gastos cargados o el total es cero");
  });

  it("routes salary and own work to period expenses without inventing a special form", () => {
    const context = readHelpContext(ask("¿Dónde cargo mi sueldo o el trabajo propio?"));

    expect(context).toContain("## Gastos generales y distribución (P14–P15)");
    expect(context).toContain("Gastos del período");
    expect(context).toContain("no existe un campo separado de horas y valor por hora");
  });

  it.each([
    {
      question: "¿Dónde miro cuánto tengo que vender para no perder plata?",
      sections: ["## Punto de equilibrio", "## Contribución y equilibrio (P17)"],
      rules: ["gastos de estructura del período", "contribución de las ventas"],
    },
    {
      question: "¿Ya reparte los gastos según lo que pienso fabricar?",
      sections: ["## Gastos generales y distribución (P14–P15)"],
      rules: ["capacidad mensual positiva", "fila de venta"],
    },
    {
      question: "Explicame fácil la diferencia entre margen, recargo y contribución",
      sections: [
        "## Margen sobre el precio",
        "## Recargo sobre el costo (markup)",
        "## Contribución de una unidad",
      ],
      rules: [
        "No es el mismo porcentaje que el margen sobre el precio",
        "Contribución positiva no significa ganancia neta",
      ],
    },
  ])(
    "retrieves the matching section and business rule for informal wording: %s",
    ({ question, sections, rules }) => {
      const context = readHelpContext(ask(question));

      expect(context).not.toBe(readHelpCorpus());
      expect(context).not.toContain("No presentar el recargo como la fórmula vigente");
      for (const heading of sections) {
        expect(context, `falta la sección ${heading}`).toContain(heading);
      }
      for (const rule of rules) {
        expect(context, `falta la regla «${rule}»`).toContain(rule);
      }
    },
  );

  it("documents the presentation-only sale-row model integrated by #396", () => {
    const producto = readAyuda("producto.md");
    const glosario = readAyuda("glosario-ayuda.md");
    const navegacion = readAyuda("navegacion-ayuda.md");

    // Every sale row is a real presentation; products no longer create a synthetic row.
    expect(producto).toContain("**Fila de venta:**");
    expect(producto).toContain("por fila de venta");
    expect(navegacion).toContain("Una **fila de venta** es cada presentación real de un producto");
    expect(navegacion).toContain("No existe una fila sintética para productos sin presentaciones");
    expect(navegacion).toContain("se excluye del cálculo y se muestra un aviso");
    expect(producto).toContain("se genera automáticamente la presentación **Unidad**");

    // Capacity and markup now belong to each presentation (#396 / #340).
    expect(navegacion).toContain(
      "Se carga exclusivamente en cada presentación desde **Productos > Presentaciones**",
    );
    expect(glosario).toContain("Se carga exclusivamente en cada presentación");
    expect(navegacion).toContain("El recargo propio corresponde a cada presentación");
    expect(navegacion).toContain("se usa el recargo por defecto del negocio");

    // Catalog physical totals are not calculation capacities.
    expect(glosario).toContain("capacidad física total del producto");
    expect(glosario).toContain("no reemplaza las capacidades por presentación usadas en los cálculos");
    expect(navegacion).toContain("suma la capacidad de cada presentación multiplicada por las unidades que contiene");

    // REV-08: the Catalog column is named and its partial total is explained.
    expect(navegacion).toContain("la columna **«Capacidad mensual»** muestra la capacidad física total del producto");
    expect(glosario).toContain("la columna **«Capacidad mensual»** muestra la capacidad física total del producto");
    expect(navegacion).toContain(
      "El total es parcial cuando falta cargar alguna capacidad y Numora informa cuántas presentaciones están pendientes",
    );
    expect(glosario).toContain(
      "El total es parcial cuando falta cargar alguna capacidad y Numora informa cuántas presentaciones están pendientes",
    );

    // Chat-data descriptions match the current analyst views and calculation source.
    expect(navegacion).toContain("La vista de productos ya no contiene la capacidad mensual");
    expect(navegacion).toContain("el recargo histórico del producto no es el override vigente de Precios");
    expect(navegacion).toContain("Presentaciones: formas de venta, unidades incluidas, envases, capacidad mensual y recargo propio");

    // Distribution, mix and quotas run per sale row, not per product only.
    expect(navegacion).toContain("reparto, la mezcla, el precio y las cuotas de Punto de Equilibrio se calculan por presentación");
    expect(glosario).toContain("Participación de cada fila de venta");
    expect(glosario).toContain("cuotas por fila de venta");
    expect(producto).toContain(
      "cuota entera redondeada hacia arriba por fila de venta",
    );

    for (const file of ["producto.md", "glosario-ayuda.md", "navegacion-ayuda.md"]) {
      const text = readAyuda(file);
      expect(text, `${file}: cuotas solo por producto`).not.toContain(
        "cuotas exactas y enteras por producto",
      );
      expect(text, `${file}: tabla solo por producto`).not.toContain("tabla por producto");
      expect(text, `${file}: fila sintética obsoleta`).not.toMatch(
        /producto sin presentaciones, o cada presentación/i,
      );
      expect(text, `${file}: capacidad cargada en producto`).not.toMatch(
        /(?:se carga|cargar) (?:en|la capacidad mensual en) el producto/i,
      );
    }
  });

  it("keeps costs, prices and break-even guidance consistent across the three documents", () => {
    const files = ["producto.md", "glosario-ayuda.md", "navegacion-ayuda.md"] as const;

    for (const file of files) {
      const text = readAyuda(file);

      // Any $7.000 / 30 % example resolves to the same $9.100 suggested price.
      if (text.includes("$7.000")) {
        expect(text, `${file}: ejemplo de precio sugerido`).toContain("$9.100");
        expect(text, `${file}: recargo del ejemplo`).toContain("30 %");
      }

      // Margin is never equated with markup, nor priced over the wrong base.
      expect(text, `${file}: margen = recargo`).not.toMatch(
        /margen (es|equivale a|sería|igual a) (el |un )?recargo/i,
      );
      expect(text, `${file}: fórmula sobre costo variable`).not.toMatch(
        /precio sugerido\s*=\s*costo variable/i,
      );

      // Break-even is documented as available, never as pending or absent.
      expect(text, `${file}: equilibrio pendiente`).not.toMatch(
        /punto de equilibrio[^.\n]*(fase 2|no está disponible|no disponible|aún no)/i,
      );

      // Obsolete chat-data limitations removed by QA365-12 stay removed.
      expect(text, `${file}: limitación obsoleta`).not.toContain(
        "No dispone de datos suficientes para margen real",
      );
      expect(text, `${file}: licitaciones inexistentes`).not.toContain(
        "No dispone de información específica de Licitaciones",
      );
    }

    // The stated formula and the contribution definition agree where present.
    expect(readAyuda("producto.md")).toContain(
      "precio sugerido = costo total unitario × (1 + recargo decimal)",
    );
    expect(readAyuda("glosario-ayuda.md")).toContain(
      "precio sugerido = costo total unitario × (1 + recargo decimal)",
    );
    expect(readAyuda("producto.md")).toMatch(/precio de venta menos costo variable unitario/);
    expect(readAyuda("glosario-ayuda.md")).toMatch(/precio de venta − costo variable unitario/);
    expect(readAyuda("navegacion-ayuda.md")).toContain("precio sugerido mediante recargo porcentual sobre el costo total");
  });

  it("returns the base document for a question without matches", () => {
    expect(readHelpContext(ask("¿Cuál es la capital de Francia?"))).toBe(readHelpCorpus());
  });

  it("warns on the server when an optional document is missing", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    process.env.TEST_MISSING_DOC = "1";
    try {
      const context = readHelpContext(ask("¿Qué es el margen?"));

      expect(context).toBe(readHelpCorpus());
      expect(warn).toHaveBeenCalled();
      const message = warn.mock.calls.flat().join(" ");
      expect(message).toContain("glosario-ayuda.md");
      expect(message).not.toContain("margen");
    } finally {
      delete process.env.TEST_MISSING_DOC;
    }
  });

  it("keeps every topic rule pointed at a real section of the documents", () => {
    const headings = {
      glosario: splitHelpSections(readAyuda("glosario-ayuda.md")),
      navegacion: splitHelpSections(readAyuda("navegacion-ayuda.md")),
    };

    for (const rule of HELP_TOPIC_RULES) {
      expect(rule.keywords.length, `${rule.id} sin palabras clave`).toBeGreaterThan(0);

      for (const doc of ["glosario", "navegacion"] as const) {
        const keys = rule[doc] ?? [];
        if (keys.length > 0) {
          expect(keys.length, `${rule.id} sin secciones en ${doc}`).toBeGreaterThan(0);
        }

        for (const key of keys) {
          const normalizedKey = normalizeHelpText(key).trim();
          const found = headings[doc].some((section) => {
            const heading = normalizeHelpText(section.heading).trim();
            return heading === normalizedKey || heading.startsWith(`${normalizedKey} (`);
          });

          expect(found, `${rule.id} apunta a una sección inexistente en ${doc}: «${key}»`).toBe(
            true,
          );
        }
      }

      expect(
        (rule.glosario?.length ?? 0) + (rule.navegacion?.length ?? 0),
        `${rule.id} sin secciones`,
      ).toBeGreaterThan(0);
    }
  });
});
