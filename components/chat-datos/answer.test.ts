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

  it.each(["subi\u00f3", "aument\u00f3", "comparado"]) (
    "preserves an analytical list item containing %s even when its value matches the table",
    (verb) => {
      const html = render({
        text: `Resultados:\n\n- Pan lactal: ${verb} a $ 1.200,00`,
        queries: [{
          columns: ["product", "price"],
          rows: [{ product: "Pan lactal", price: "1200.00" }],
          truncated: false,
        }],
      });

      expect(html).toContain(`${verb} a $ 1.200,00`);
      expect(html).toContain("Pan lactal");
    },
  );

  it("removes a repeated row only when its behavior and traceability match", () => {
    const query: QueryView = {
      columns: ["concept", "amount_period", "behavior", "traceability"],
      rows: [{ concept: "Alquiler del local", amount_period: "350000.00", behavior: "fixed", traceability: "indirect" }],
      truncated: false,
    };
    const correct = render({
      text: "Alquiler del local: $ 350.000,00 (Comportamiento: Fijo, relación: Indirecto)",
      queries: [query],
    });
    expect(correct.match(/Alquiler del local/g)).toHaveLength(1);

    const incorrect = render({
      text: "Alquiler del local: $ 350.000,00 (Comportamiento: Variable, relación: Directo)",
      queries: [query],
    });
    expect(incorrect).toContain("Comportamiento: Variable, relación: Directo");
    expect(incorrect.match(/Alquiler del local/g)).toHaveLength(2);
  });

  it("does not treat the word variable in a cost label as a behavior claim", () => {
    const html = render({
      text: "Alquiler del local: Costo variable $ 350.000,00",
      queries: [{
        columns: ["concept", "amount_period", "behavior"],
        rows: [{ concept: "Alquiler del local", amount_period: "350000.00", behavior: "fixed" }],
        truncated: false,
      }],
    });

    expect(html.match(/Alquiler del local/g)).toHaveLength(1);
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

  it("removes a titled one-row Markdown table only when its headers and values match", () => {
    const exact = render({
      text: "Producto consultado:\n| Producto | Precio |\n|---|---|\n| Pan lactal | $ 1.200,00 |",
      queries: [{ columns: ["product", "price"], rows: [{ product: "Pan lactal", price: "1200.00" }], truncated: false }],
    });
    expect(exact).toContain("Producto consultado:");
    expect(exact).not.toContain("| Producto |");

    const differentValue = render({
      text: "| Producto | Precio |\n|---|---|\n| Pan lactal | $ 900,00 |",
      queries: [{ columns: ["product", "price"], rows: [{ product: "Pan lactal", price: "1200.00" }], truncated: false }],
    });
    expect(differentValue).toContain(">Pan lactal</td>");
    expect(differentValue).toContain("$ 900,00");

    const differentHeader = render({
      text: "| Producto | Costo |\n|---|---|\n| Pan lactal | $ 1.200,00 |",
      queries: [{ columns: ["product", "price"], rows: [{ product: "Pan lactal", price: "1200.00" }], truncated: false }],
    });
    expect(differentHeader).toContain(">Producto</th>");
    expect(differentHeader).toContain(">Costo</th>");
  });

  it("removes a composite table only when each cell matches its source tool", () => {
    const sqlResult: QueryView = {
      columns: ["producto", "costo_variable_unitario"],
      rows: [
        { producto: "Pan lactal de avena", costo_variable_unitario: "5580539.20" },
        { producto: "Pan de hamburguesas", costo_variable_unitario: "2015782.60" },
        { producto: "Focaccia", costo_variable_unitario: "1016522.10" },
      ],
      truncated: false,
    };
    const projection: QueryView = {
      columns: ["producto", "precio", "cuota", "ventas"],
      rows: [{ producto: "Pan lactal de avena · 1 unidad", precio: "30031.64", cuota: "38", ventas: "1141124.89" }],
      truncated: false,
      isProjection: true,
    };
    const table =
      "| Producto | Costo variable unitario | Precio sugerido |\n" +
      "|---|---|---|\n" +
      "| Pan lactal de avena | $ 5.580.539,20 | $ 30.031,64 |\n" +
      "| Pan de hamburguesas | $ 2.015.782,60 | — |\n" +
      "| Focaccia | $ 1.016.522,10 | — |";
    const exact = render({ text: `Comparación disponible.\n\n${table}`, queries: [sqlResult, projection] });
    expect(exact).toContain("Comparación disponible.");
    expect(exact).not.toContain("| Producto |");
    expect(exact).toContain(">Costo variable unitario</th>");
    expect(exact).toContain(">Precio sugerido<span");
    expect(exact).toContain("$ 5.580.539,20");
    expect(exact).toContain("$ 30.031,64");
    expect(exact).toContain("Estimaci\u00f3n");
    expect(exact).toContain("—</td>");
    expect(exact.match(/<table/g)).toHaveLength(1);

    const mismatch = render({ text: table.replace("$ 1.016.522,10", "$ 9.999,00"), queries: [sqlResult, projection] });
    expect(mismatch).toContain("$ 9.999,00");
  });

  it("removes a CVU table that uses the common presentation and CVU headers", () => {
    const table =
      "| Presentación | CVU | Precio sugerido |\n" +
      "|---|---|---|\n" +
      "| Pan lactal de avena · 1 unidad | $ 1.161,26 | $ 30.031,64 |\n" +
      "| Pan de hamburguesas · Bolsa x 4 | $ 763,26 | — |\n" +
      "| Pan de hamburguesas · Bolsa x 6 | $ 1.064,88 | — |\n" +
      "| Pan de hamburguesas · Bolsa x 15 | $ 2.387,21 | — |\n" +
      "| Focaccia · Focaccia | $ 236,99 | — |";
    const html = render({
      text: `Acá está la comparación:\n\n${table}`,
      queries: [{
        columns: ["producto", "costo_variable_unitario", "precio_sugerido"],
        rows: [
          { producto: "Pan lactal de avena · 1 unidad", costo_variable_unitario: "1161.26", precio_sugerido: "30031.64" },
          { producto: "Pan de hamburguesas · Bolsa x 4", costo_variable_unitario: "763.26", precio_sugerido: null },
          { producto: "Pan de hamburguesas · Bolsa x 6", costo_variable_unitario: "1064.88", precio_sugerido: null },
          { producto: "Pan de hamburguesas · Bolsa x 15", costo_variable_unitario: "2387.21", precio_sugerido: null },
          { producto: "Focaccia · Focaccia", costo_variable_unitario: "236.99", precio_sugerido: null },
        ],
        truncated: false,
        projectionColumns: ["precio_sugerido"],
      }],
    });

    expect(html).not.toContain("| Presentación |");
    expect(html).toContain(">Costo variable unitario</th>");
    expect(html).toContain(">Precio sugerido<span");
    expect(html.match(/<table/g)).toHaveLength(1);
  });

  it("preserves a model table when it contains columns the tool did not return", () => {
    const html = render({
      text:
        "Acá está la comparación:\n\n" +
        "| Presentación | CVU | Precio sugerido | Margen |\n" +
        "|---|---|---|---|\n" +
        "| Pan lactal de avena | $ 1.161,26 | $ 30.031,64 | $ 28.870,38 |",
      queries: [{
        columns: ["producto", "costo_variable_unitario", "precio_sugerido"],
        rows: [{ producto: "Pan lactal de avena · 1 unidad", costo_variable_unitario: "1161.26", precio_sugerido: "30031.64" }],
        truncated: false,
        projectionColumns: ["precio_sugerido"],
      }],
    });

    expect(html).toContain(">Presentación</th>");
    expect(html).toContain("Margen");
    expect(html).toContain("Pan lactal de avena · 1 unidad");
    expect(html).toContain("$ 28.870,38");
    expect(html.match(/<table/g)).toHaveLength(2);
  });

  it("preserves every source column and presentation label when combining CVU with break-even", () => {
    const html = render({
      queries: [
        {
          columns: ["producto", "costo_variable_unitario", "capacidad_mensual"],
          rows: [{ producto: "Pan lactal", costo_variable_unitario: "1161.26", capacidad_mensual: 96 }],
          truncated: false,
        },
        {
          columns: ["producto", "precio", "cuota", "ventas"],
          rows: [{ producto: "Pan lactal · 1 unidad", precio: "30031.64", cuota: "38", ventas: "1141124.89" }],
          truncated: false,
          isProjection: true,
          formats: { precio: "currency", cuota: "units", ventas: "currency" },
        },
      ],
    });

    expect(html).toContain(">Presentación</th>");
    expect(html).toContain(">Costo variable unitario</th>");
    expect(html).toContain(">Capacidad mensual</th>");
    expect(html).toContain(">Unidades<span");
    expect(html).toContain(">Ventas<span");
    expect(html).toContain(">Precio sugerido<span");
    expect(html).toContain("Pan lactal · 1 unidad");
    expect(html).toContain("96 u.");
    expect(html).toContain("38 u.");
    expect(html).toContain("$ 1.141.124,89");
  });

  it("removes complete CVU and suggested-price rows from prose while keeping the explanation", () => {
    const html = render({
      text:
        "Tenés 2 presentaciones. Solo una tiene precio sugerido calculado:\n\n" +
        "**Pan lactal · Unidad**: Costo variable $ 1.161,26 | Precio sugerido $ 30.031,64\n\n" +
        "Las otras no tienen precio sugerido porque falta capacidad mensual:\n\n" +
        "- Pan de hamburguesas · Bolsa x 4: Costo variable $ 763,26\n\n" +
        "Cómo lo calculé: consulté el motor de costos y el precio vigente.",
      queries: [{
        columns: ["presentacion", "costo_variable_unitario", "precio_sugerido"],
        rows: [
          { presentacion: "Pan lactal · Unidad", costo_variable_unitario: "1161.26", precio_sugerido: "30031.64" },
          { presentacion: "Pan de hamburguesas · Bolsa x 4", costo_variable_unitario: "763.26", precio_sugerido: null },
        ],
        truncated: false,
        projectionColumns: ["precio_sugerido"],
      }],
    });

    expect(html).toContain("Tenés 2 presentaciones");
    expect(html).toContain("Las otras no tienen precio sugerido porque falta capacidad mensual");
    expect(html).toContain("Cómo lo calculé: consulté el motor de costos y el precio vigente.");
    expect(html.match(/Pan lactal · Unidad/g)).toHaveLength(1);
    expect(html.match(/Pan de hamburguesas · Bolsa x 4/g)).toHaveLength(1);
  });

  it("shows a concise capacity summary and table without repeating presentation rows", () => {
    const html = render({
      text:
        "Con capacidad mensual cargada:\n- Pan lactal · Unidad: 50 unidades\n\n" +
        "Sin capacidad mensual:\n- Focaccia · Unidad\n\nCómo lo calculé: revisé cada presentación.",
      queries: [{
        columns: ["presentacion", "capacidad_mensual", "estado_capacidad"],
        rows: [
          { presentacion: "Pan lactal · Unidad", capacidad_mensual: 50, estado_capacidad: "Cargada" },
          { presentacion: "Focaccia · Unidad", capacidad_mensual: null, estado_capacidad: "Sin cargar" },
        ],
        truncated: false,
        capacityOverview: true,
      }],
    });

    expect(html).not.toContain("Con capacidad mensual cargada");
    expect(html).not.toContain("Sin capacidad mensual:");
    expect(html).toContain("Cómo lo calculé: revisé cada presentación.");
    expect(html).not.toContain("La capacidad se registra por presentación:");
    expect(html).toContain("Pan lactal · Unidad");
    expect(html.match(/Pan lactal · Unidad/g)).toHaveLength(1);
    expect(html.toLowerCase()).toContain("sin cargar");
    expect(html.match(/<table/g)).toHaveLength(1);
  });

  it("removes repeated capacity rows and empty capacity headings but keeps the explanation", () => {
    const html = render({
      text:
        "Con capacidad cargada:\n- Pan lactal · Unidad: 50 unidades por mes\n\n" +
        "Sin capacidad cargada:\n\nCómo lo calculé: consulté la capacidad de cada presentación.",
      queries: [{
        columns: ["presentacion", "capacidad_mensual", "estado_capacidad"],
        rows: [
          { presentacion: "Pan lactal · Unidad", capacidad_mensual: 50, estado_capacidad: "Cargada" },
          { presentacion: "Focaccia · Unidad", capacidad_mensual: null, estado_capacidad: "Sin cargar" },
        ],
        truncated: false,
        capacityOverview: true,
      }],
    });

    expect(html).not.toContain("Con capacidad cargada:");
    expect(html).not.toContain("Sin capacidad cargada:");
    expect(html).toContain("Cómo lo calculé: consulté la capacidad de cada presentación.");
    expect(html.match(/Pan lactal · Unidad/g)).toHaveLength(1);
    expect(html.match(/<table/g)).toHaveLength(1);
  });

  it("removes the break-even row repeated in prose but keeps expense and exclusion context", () => {
    const html = render({
      text:
        "Tu punto de equilibrio de diciembre es:\n\n" +
        "Necesitás vender 38 unidades de Pan lactal · Unidad a $ 30.031,64 cada una, para un total de $ 1.141.124,89.\n\n" +
        "Eso cubre tus gastos del mes ($ 1.097.000,00).\n\n" +
        "Las otras presentaciones quedan afuera porque no tienen capacidad.\n\n" +
        "Cómo lo calculé: usé el catálogo vigente y los gastos de diciembre.",
      queries: [{
        columns: ["producto", "precio", "cuota", "ventas"],
        rows: [{ producto: "Pan lactal · Unidad", precio: "30031.64", cuota: "38", ventas: "1141124.89" }],
        truncated: false,
        isProjection: true,
        formats: { precio: "currency", cuota: "units", ventas: "currency" },
      }],
    });

    expect(html).not.toContain("Necesitás vender 38 unidades");
    expect(html).toContain("Eso cubre tus gastos del mes");
    expect(html).toContain("Las otras presentaciones quedan afuera");
    expect(html).toContain("Cómo lo calculé: usé el catálogo vigente y los gastos de diciembre.");
    expect(html.match(/Pan lactal · Unidad/g)).toHaveLength(1);
    expect(html.match(/<table/g)).toHaveLength(1);
  });

  it("uses the capacity summary only when the model gives no explanation", () => {
    const html = render({
      queries: [{
        columns: ["presentacion", "capacidad_mensual", "estado_capacidad"],
        rows: [
          { presentacion: "Pan lactal · Unidad", capacidad_mensual: 50, estado_capacidad: "Cargada" },
          { presentacion: "Focaccia · Unidad", capacidad_mensual: null, estado_capacidad: "Sin cargar" },
        ],
        truncated: false,
        capacityOverview: true,
      }],
    });

    expect(html).toContain("La capacidad se registra por presentación: 1 presentación con capacidad mayor que cero y 1 presentación sin cargar.");
    expect(html.match(/<table/g)).toHaveLength(1);
  });

  it("does not treat a shorter product name as a duplicate list item", () => {
    const html = render({
      text: "Tus productos: \n\n- Pan",
      queries: [{ columns: ["product"], rows: [{ product: "Pan lactal" }], truncated: false }],
    });
    expect(html).toContain(">Pan</li>");
    expect(html).toContain("Pan lactal");
  });

  it("removes a one-row list with a title when the named result is exact", () => {
    const html = render({
      text: "Producto encontrado:\n- Pan lactal",
      queries: [{ columns: ["product"], rows: [{ product: "Pan lactal" }], truncated: false }],
    });
    expect(html).toContain("Producto encontrado:");
    expect(html.match(/Pan lactal/g)).toHaveLength(1);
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

  it("labels a bar chart and exposes its values in a visible disclosure", () => {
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
    expect(html).toContain("Ver datos del grafico");
    expect(html).toContain("<table");
    expect(html).toContain("<details");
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

  it("marks only the suggested-price column as an estimate, leaving the CVU factual", () => {
    const html = render({
      queries: [{
        columns: ["producto", "costo_variable_unitario", "precio_sugerido"],
        rows: [{ producto: "Pan lactal", costo_variable_unitario: "900.00", precio_sugerido: "1300.00" }],
        truncated: false,
        projectionColumns: ["precio_sugerido"],
      }],
    });

    expect(html).toContain(">Costo variable unitario</th>");
    expect(html).toContain(">Precio sugerido<span");
    expect(html).toContain("text-xs font-normal text-fg-muted");
    expect(html).toContain("$ 900,00");
    expect(html).toContain("$ 1.300,00");
    expect(html.match(/inline-flex.*EstimaciÃƒÂ³n/)).toBeNull();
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
