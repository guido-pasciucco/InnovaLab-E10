import { describe, expect, it } from "vitest";

import { formatChartValue, formatColumnLabel, formatResultValue, formatTableValue } from "./format";

describe("formatTableValue", () => {
  it("writes a money column in pesos, even when it arrived as text", () => {
    expect(formatTableValue("663.00", "currency")).toBe("$ 663,00");
    expect(formatTableValue("4641.00", "currency")).toBe("$ 4.641,00");
  });

  it("writes a units column with its suffix", () => {
    expect(formatTableValue("7", "units")).toBe("7 u.");
    expect(formatTableValue("1250", "units")).toBe("1.250 u.");
    expect(formatTableValue(6.5, "units")).toBe("6,5 u.");
  });

  it("leaves text and missing values as the plain table does", () => {
    expect(formatTableValue("Alfajor", "units")).toBe("Alfajor");
    expect(formatTableValue(null, "units")).toBe("—");
    expect(formatTableValue(null, "currency")).toBe("—");
  });
});

describe("formatChartValue", () => {
  it("writes pesos the Argentine way", () => {
    expect(formatChartValue(1234.5, "currency")).toBe("$ 1.234,50");
    expect(formatChartValue(0, "currency")).toBe("$ 0,00");
    expect(formatChartValue(-1500, "currency")).toBe("$ -1.500,00");
  });

  it("reads a numeric column that arrived as text", () => {
    expect(formatChartValue("1234.50", "currency")).toBe("$ 1.234,50");
    expect(formatChartValue("12.5", "percent")).toBe("12,5 %");
  });

  it("writes plain numbers with dots for thousands and a comma for decimals", () => {
    expect(formatChartValue(1234567, "number")).toBe("1.234.567");
    expect(formatChartValue(1234.5, "number")).toBe("1.234,5");
    expect(formatChartValue(10, "number")).toBe("10");
    expect(formatChartValue(100, "number")).toBe("100");
    expect(formatChartValue(0.25, "number")).toBe("0,25");
  });

  it("writes percentages", () => {
    expect(formatChartValue(35, "percent")).toBe("35 %");
    expect(formatChartValue(12.345, "percent")).toBe("12,35 %");
  });

  it("reads a tiny negative as zero", () => {
    expect(formatChartValue(-0.001, "number")).toBe("0");
  });

  it("leaves text as it is, even when it looks like a whole number", () => {
    expect(formatChartValue("Torta", "currency")).toBe("Torta");
    expect(formatChartValue("2024", "currency")).toBe("2024");
    expect(formatChartValue("1234.50", "number")).toBe("1234.50");
  });

  it("marks a missing value and writes booleans in Spanish", () => {
    expect(formatChartValue(null, "number")).toBe("—");
    expect(formatChartValue(undefined, "currency")).toBe("—");
    expect(formatChartValue(Number.NaN, "number")).toBe("—");
    expect(formatChartValue(true, "number")).toBe("Sí");
    expect(formatChartValue(false, "number")).toBe("No");
  });
});

describe("formatResultValue", () => {
  it("formats known money columns and localizes behavior values", () => {
    expect(formatResultValue("600000.00", "amount_period", "number")).toBe("$ 600.000,00");
    expect(formatResultValue("fixed", "behavior", "number")).toBe("Fijo");
    expect(formatResultValue("indirect", "traceability", "number")).toBe("Indirecto");
  });

  it("uses an explicit format before the inferred display format", () => {
    expect(formatResultValue("7", "cuota", "number", "units")).toBe("7 u.");
  });

  it("localizes analyst aliases and additional currency columns", () => {
    expect(formatResultValue("1200.00", "unit_price", "number")).toBe("$ 1.200,00");
    expect(formatResultValue("fixed", "comportamiento", "number")).toBe("Fijo");
    expect(formatResultValue("indirect", "trazabilidad", "number")).toBe("Indirecto");
    expect(formatColumnLabel("supplier_name")).toBe("Proveedor");
    expect(formatColumnLabel("tender_number")).toBe("Número de licitación");
    expect(formatColumnLabel("costo_variable_unitario")).toBe("Costo variable unitario");
    expect(formatColumnLabel("recargo")).toBe("Recargo");
    expect(formatColumnLabel("unmapped_field")).toBe("Dato");
    expect(formatResultValue("12.5", "percentage", "number")).toBe("12,5 %");
    expect(formatResultValue("30.00", "recargo", "number")).toBe("30 %");
    expect(formatResultValue("1016522.10", "costo_variable_unitario", "number")).toBe("$ 1.016.522,10");
    expect(formatResultValue("2026-12-03", "due_date", "number")).toBe("03/12/2026");
  });

  it("localizes analyst schema fields and formats their values by meaning", () => {
    const columns = [
      "default_markup_percent", "decrement_percent", "delivery_terms", "issued_at", "line_total",
      "markup_percent", "negotiation_requested_at", "number", "purchase_quantity", "purchase_unit",
      "payment_terms", "reference_price", "round", "round_count", "round_hours", "sku_or_slug",
      "specs", "starting_price", "starts_at", "ends_at", "cancelled_at", "updated_at",
      "supply_kind", "units_per_presentation",
    ];
    for (const column of columns) expect(formatColumnLabel(column), column).not.toBe("Dato");

    expect(formatResultValue("30.00", "default_markup_percent", "number")).toBe("30 %");
    expect(formatResultValue("1200.00", "line_total", "number")).toBe("$ 1.200,00");
    expect(formatResultValue("500", "purchase_quantity", "number", undefined, { purchase_unit: "g" })).toBe("500 g");
    expect(formatResultValue("2", "round", "number")).toBe("2.ª");
    expect(formatResultValue("2026-12-13T18:30:00.000Z", "starts_at", "number")).toBe("13/12/2026, 18:30 UTC");
  });
});
