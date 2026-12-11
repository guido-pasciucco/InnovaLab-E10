import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Answer } from "./answer";
import { EMPTY_ANSWER_TEXT, type AnswerView, type QueryView } from "./messages";

const QUERY: QueryView = {
  columns: ["name", "price"],
  rows: [
    { name: "Harina", price: "1234.50" },
    { name: "Azúcar", price: "800.00" },
  ],
  truncated: false,
};

function render(
  view: Partial<AnswerView>,
  finished = true,
): string {
  const full: AnswerView = { text: "", sources: [], queries: [], working: false, ...view };
  return renderToStaticMarkup(createElement(Answer, { view: full, finished }));
}

describe("Answer", () => {
  it("shows the text as paragraphs and formats bold", () => {
    const html = render({ text: "Primera parte.\n\nSegunda con **negrita**." });

    expect(html.match(/<p /g)).toHaveLength(2);
    expect(html).toContain("Primera parte.");
    expect(html).toContain("<strong>negrita</strong>");
    expect(html).not.toContain("**negrita**");
  });

  it("escapes what the model wrote instead of drawing it as HTML", () => {
    const html = render({ text: "<img src=x onerror=alert(1)>" });

    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
  });

  it("shows a fallback when the stream ended with no text and no data", () => {
    expect(render({}, true)).toContain(EMPTY_ANSWER_TEXT);
  });

  it("does not show the fallback while the answer is still coming", () => {
    expect(render({}, false)).not.toContain(EMPTY_ANSWER_TEXT);
  });

  it("does not show the fallback when there is data even without text", () => {
    expect(render({ queries: [QUERY] }, true)).not.toContain(EMPTY_ANSWER_TEXT);
  });

  it("says it is querying only while a tool runs and the answer is not over", () => {
    expect(render({ working: true }, false)).toContain("Consultando tus datos");
    expect(render({ working: true }, true)).not.toContain("Consultando tus datos");
    expect(render({ working: false }, false)).not.toContain("Consultando tus datos");
  });

  it("shows query rows directly in a localized table", () => {
    const html = render({
      text: "Listo.",
      queries: [
        {
          ...QUERY,
          columns: ["name", "price", "category"],
          rows: [
            { name: "Harina", price: "1234.50", category: "Insumo" },
            { name: "Azúcar", price: "800.00", category: "Insumo" },
          ],
        },
      ],
    });

    expect(html).not.toContain("Ver los datos");
    expect(html).not.toContain("<details");
    expect(html).toContain("<table");
    expect(html).toContain(">Nombre</th>");
    expect(html).toContain(">Precio</th>");
    expect(html).toContain("Harina");
    expect(html).toContain("$ 1.234,50");
  });

  it("does not repeat a scalar query as a table when the answer already says it", () => {
    const html = render({
      text: "Tenés 3 productos en tu catálogo.",
      queries: [{ columns: ["count"], rows: [{ count: "3" }], truncated: false }],
    });

    expect(html).toContain("Tenés 3 productos");
    expect(html).not.toContain("<table");
    expect(html).not.toContain("Ver los datos");
  });

  it("shows a scalar result when the model returned no text", () => {
    const html = render({
      queries: [{ columns: ["count"], rows: [{ count: "3" }], truncated: false }],
    });

    expect(html).toContain("Cantidad:");
    expect(html).toContain("</strong> 3</p>");
    expect(html).not.toContain("<table");
  });

  it("renders a single-column result as a list and removes its duplicate answer list", () => {
    const html = render({
      text: "Tus productos son:\n\n- Harina\n- Azúcar\n\nCómo lo calculé: conté los productos vigentes.",
      queries: [
        {
          columns: ["name"],
          rows: [{ name: "Harina" }, { name: "Azúcar" }],
          truncated: false,
        },
      ],
    });

    expect(html).toContain("<ul");
    expect(html).not.toContain("<table");
    expect(html).not.toContain("Ver los datos");
    expect(html.match(/Harina/g)).toHaveLength(1);
    expect(html.match(/Azúcar/g)).toHaveLength(1);
    expect(html).toContain("Cómo lo calculé");
  });

  it("renders a two-column name-and-amount query as one compact list", () => {
    const html = render({
      text: "Tus gastos son:\n\n1. Alquiler del local: $ 350.000,00\n2. Luz: $ 45.000,00",
      queries: [
        {
          columns: ["concept", "amount_period"],
          rows: [
            { concept: "Alquiler del local", amount_period: "350000.00" },
            { concept: "Luz", amount_period: "45000.00" },
          ],
          truncated: false,
        },
      ],
    });

    expect(html).toContain("<ul");
    expect(html).not.toContain("<table");
    expect(html.match(/Alquiler del local/g)).toHaveLength(1);
    expect(html.match(/Luz/g)).toHaveLength(1);
    expect(html).toContain("$ 350.000,00");
    expect(html).toContain("$ 45.000,00");
  });

  it("keeps lists that explain something other than the query rows", () => {
    const html = render({
      text: "Tenés dos gastos.\n\n- Revisá que el período sea el correcto.\n- Podés cargar los gastos que faltan.",
      queries: [
        {
          columns: ["concept", "amount_period"],
          rows: [
            { concept: "Alquiler del local", amount_period: "350000.00" },
            { concept: "Luz", amount_period: "45000.00" },
          ],
          truncated: false,
        },
      ],
    });

    expect(html).toContain("Revisá que el período sea el correcto");
    expect(html).toContain("Podés cargar los gastos que faltan");
    expect(html).toContain("Alquiler del local");
    expect(html).toContain("<ul");
  });

  it("removes a row-by-row expense list and shows its table once", () => {
    const html = render({
      text: "Tenés 2 gastos cargados:\n\n- Alquiler del local: $ 350.000,00 (fijo)\n- Luz: $ 45.000,00 (fijo)\n\nTotal: $ 395.000,00.",
      queries: [
        {
          columns: ["period", "concept", "behavior", "traceability", "amount_period"],
          rows: [
            {
              period: "2026-12",
              concept: "Alquiler del local",
              behavior: "fixed",
              traceability: "indirect",
              amount_period: "350000.00",
            },
            {
              period: "2026-12",
              concept: "Luz",
              behavior: "fixed",
              traceability: "indirect",
              amount_period: "45000.00",
            },
          ],
          truncated: false,
        },
      ],
    });

    expect(html).toContain("Tenés 2 gastos cargados");
    expect(html).toContain("Total: $ 395.000,00");
    expect(html.match(/Alquiler del local/g)).toHaveLength(1);
    expect(html.match(/Luz/g)).toHaveLength(1);
    expect(html).toContain(">Período</th>");
    expect(html).toContain(">Comportamiento</th>");
    expect(html).toContain(">Relación con el producto</th>");
    expect(html).toContain(">Monto del período</th>");
  });

  it("shows break-even rows as a table while keeping totals and exclusions", () => {
    const html = render({
      text:
        "Necesitás vender 19 unidades para cubrir los gastos.\n\n" +
        "- Pan lactal de avena: 7 unidades a $ 100,00 cada una\n" +
        "- Focaccia: 12 unidades a $ 200,00 cada una\n\n" +
        "Queda afuera de la mezcla el Budín porque no tiene costo variable cargado.\n\n" +
        "Cómo lo calculé: dividí los gastos por la contribución promedio.",
      queries: [
        {
          columns: ["producto", "precio", "cuota", "ventas"],
          rows: [
            { producto: "Pan lactal de avena", precio: "100.00", cuota: "7", ventas: "700.00" },
            { producto: "Focaccia", precio: "200.00", cuota: "12", ventas: "2400.00" },
          ],
          truncated: false,
          formats: { precio: "currency", cuota: "units", ventas: "currency" },
          isProjection: true,
        },
      ],
    });

    expect(html).toContain("Necesitás vender 19 unidades");
    expect(html).toContain("Queda afuera de la mezcla el Budín");
    expect(html).toContain("Cómo lo calculé");
    expect(html.match(/Pan lactal de avena/g)).toHaveLength(1);
    expect(html.match(/Focaccia/g)).toHaveLength(1);
    expect(html).toContain(">Unidades</th>");
    expect(html).toContain("Estimación");
    expect(html).not.toContain("Ver los datos");
  });

  it("keeps product warning lists even when they name query rows", () => {
    const html = render({
      text:
        "Revisá estos productos antes de usar el cálculo:\n\n" +
        "- Focaccia: tiene contribución negativa.\n" +
        "- Pan lactal: falta revisar el costo variable.",
      queries: [
        {
          columns: ["producto", "precio", "cuota"],
          rows: [
            { producto: "Focaccia", precio: "200.00", cuota: "7" },
            { producto: "Pan lactal", precio: "100.00", cuota: "12" },
          ],
          truncated: false,
        },
      ],
    });

    expect(html).toContain("tiene contribución negativa");
    expect(html).toContain("falta revisar el costo variable");
    expect(html).toContain("<table");
  });

  it("removes a duplicate Markdown table when the query table is rendered below", () => {
    const html = render({
      text:
        "Tus gastos de diciembre son:\n\n" +
        "| Concepto | Monto | Comportamiento | Relación |\n" +
        "|----------|-------|----------------|----------|\n" +
        "| Alquiler del local | $ 350.000,00 | Fijo | Indirecto |\n" +
        "| Luz | $ 45.000,00 | Fijo | Indirecto |\n\n" +
        "Total: $ 395.000,00.",
      queries: [
        {
          columns: ["concept", "amount_period", "behavior", "traceability"],
          rows: [
            { concept: "Alquiler del local", amount_period: "350000.00", behavior: "fixed", traceability: "indirect" },
            { concept: "Luz", amount_period: "45000.00", behavior: "fixed", traceability: "indirect" },
          ],
          truncated: false,
        },
      ],
    });

    expect(html).toContain("Tus gastos de diciembre son:");
    expect(html).toContain("Total: $ 395.000,00.");
    expect(html).not.toContain("| Concepto |");
    expect(html).toContain("<table");
    expect(html).toContain("$ 350.000,00");
    expect(html).toContain("Fijo");
    expect(html).toContain("Indirecto");
    expect(html.match(/Alquiler del local/g)).toHaveLength(1);
    expect(html.match(/Luz/g)).toHaveLength(1);
  });

  it("formats the columns the tool declares and leaves the rest as they came", () => {
    const html = render({
      queries: [
        {
          columns: ["producto", "precio", "cuota", "ventas"],
          rows: [{ producto: "Alfajor", precio: "663.00", cuota: "7", ventas: "4641.00" }],
          truncated: false,
          formats: { precio: "currency", cuota: "units", ventas: "currency" },
        },
      ],
    });

    expect(html).toContain("$ 663,00");
    expect(html).toContain("7 u.");
    expect(html).toContain("$ 4.641,00");
    expect(html).toContain("Alfajor");
    expect(html).not.toContain("Ver los datos");
  });

  it("notes when the result was cut", () => {
    const html = render({ queries: [{ ...QUERY, truncated: true }] });

    expect(html).toContain("Hay más filas");
  });

  it("shows the SQL only when the server sent it", () => {
    expect(render({ queries: [QUERY] })).not.toContain("SQL");
    expect(render({ queries: [{ ...QUERY, sql: "select name from analyst.supplies" }] })).toContain(
      "select name from analyst.supplies",
    );
  });

  it("draws a table chart with its title and money formatted", () => {
    const html = render({
      queries: [
        {
          ...QUERY,
          chart: {
            type: "table",
            title: "Insumos más caros",
            format: "currency",
            columns: ["name", "price"],
            data: [
              { name: "Harina", price: "1234.50" },
              { name: "Azúcar", price: "800.00" },
            ],
          },
        },
      ],
    });

    expect(html).toContain("Insumos más caros");
    expect(html).toContain("$ 1.234,50");
    // The table chart is the data: no second copy under it.
    expect(html).not.toContain("Ver los datos");
    expect(html).not.toContain("<details");
  });

  it("labels a bar chart and provides its values to screen readers without a disclosure", () => {
    const html = render({
      text: "Precios por insumo:\n\n- Harina\n- Azúcar",
      queries: [
        {
          ...QUERY,
          chart: {
            type: "bar",
            title: "Precio por insumo",
            format: "currency",
            x: "name",
            y: ["price"],
            data: [
              { name: "Harina", price: 1234.5 },
              { name: "Azúcar", price: 800 },
            ],
          },
        },
      ],
    });

    expect(html).toContain('aria-label="Gráfico: Precio por insumo"');
    expect(html).toContain('class="sr-only"');
    expect(html).toContain("<table");
    expect(html).not.toContain("Ver los datos");
    expect(html).not.toContain("<details");
    expect(html.match(/Harina/g)).toHaveLength(1);
    expect(html.match(/Azúcar/g)).toHaveLength(1);
  });

  it("does not label direct database results as estimates", () => {
    const html = render({ queries: [{ ...QUERY, formats: { price: "currency" } }] });

    expect(html).not.toContain("Estimación");
    expect(html).toContain("aria-label=\"Nombre\"");
    expect(render({ text: "Solo texto" })).not.toContain("Estimación");
  });

  it("labels derived break-even results as estimates", () => {
    const html = render({ queries: [{ ...QUERY, isProjection: true }] });

    expect(html).toContain("Estimación");
  });

  it("lists the documents the answer relied on", () => {
    const html = render({
      text: "Se calcula así.",
      sources: [
        { source: "docs/a.md", heading: "Punto de equilibrio" },
        { source: "docs/b.md", heading: "Margen" },
      ],
    });

    expect(html).toContain("Fuentes: Punto de equilibrio · Margen");
    // The path of the file is internal: only the heading shows.
    expect(html).not.toContain("docs/a.md");
  });
});
