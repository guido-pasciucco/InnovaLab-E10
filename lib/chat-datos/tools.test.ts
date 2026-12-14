import { describe, expect, it, vi } from "vitest";

import { AppError } from "@/lib/errors/app-error";
import type { AnalystQueryResult } from "@/lib/services/analyst-query";
import type { BreakEven } from "@/lib/types/break-even";
import type { Pricing } from "@/lib/types/pricing";

import type { ChartSpec } from "./chart-spec";
import {
  createChatDatosTools,
  type BreakEvenOutput,
  type CatalogMetricsOutput,
  type ChatDatosToolDeps,
  type RunSqlOutput,
  type SearchDocumentsOutput,
} from "./tools";

const QUERY_RESULT: AnalystQueryResult = {
  sql: "select period, sum(amount_period) as total from business_expenses group by period",
  columns: ["period", "total"],
  rows: [
    { period: "2026-09", total: "1000.50" },
    { period: "2026-10", total: "1200" },
  ],
  truncated: false,
  durationMs: 12,
};

// The deps are plain functions, so no database, no AWS and no model are involved.
function setup(overrides: Partial<ChatDatosToolDeps> = {}) {
  const deps: ChatDatosToolDeps = {
    searchDocuments: vi.fn(async () => []),
    runSql: vi.fn(async () => QUERY_RESULT),
    getCatalogMetrics: vi.fn(async () => READY_PRICING),
    getBreakEven: vi.fn(async () => READY_BREAK_EVEN),
    ...overrides,
  };
  const tools = createChatDatosTools(deps);
  const options = { toolCallId: "call-1", messages: [], context: {} };

  return {
    deps,
    tools,
    search: async (query: string) =>
      (await tools.search_documents.execute!({ query }, options)) as SearchDocumentsOutput,
    sql: async (input: Parameters<NonNullable<typeof tools.run_sql.execute>>[0]) =>
      (await tools.run_sql.execute!(input, options)) as RunSqlOutput,
    breakEven: async () => (await tools.get_break_even.execute!({}, options)) as BreakEvenOutput,
    catalogMetrics: async () => (await tools.get_catalog_metrics.execute!({ mode: "metrics" }, options)) as CatalogMetricsOutput,
    catalogCapacity: async () => (await tools.get_catalog_metrics.execute!({ mode: "capacity" }, options)) as CatalogMetricsOutput,
  };
}

const READY_PRICING: Pricing = {
  period: "2026-12",
  status: "ready",
  totalExpenses: "1200.00",
  defaultMarkupPercent: "30.00",
  skipped: [],
  rows: [
    {
      rowId: "r1", productId: "p1", presentationId: "pr1", name: "Pan lactal · 1 unidad", capacity: 38,
      editHref: "/presentations/pr1", variableUnit: "900.00", variableUnavailableCode: null,
      unitCost: "1000.00", ownMarkupPercent: null, markupPercent: "30.00", markupSource: "business",
      price: "1300.00", profitUnit: "300.00", realMarginPct: "23.0769", unavailableCode: null,
    },
    {
      rowId: "r2", productId: "p2", presentationId: "pr2", name: "Focaccia · 1 unidad", capacity: null,
      editHref: "/presentations/pr2", variableUnit: "250.00", variableUnavailableCode: null,
      unitCost: null, ownMarkupPercent: null, markupPercent: "30.00", markupSource: "business",
      price: null, profitUnit: null, realMarginPct: null, unavailableCode: "NO_TOTAL_COST",
    },
  ],
};

// totalExpenses differs from periodFixedCosts on purpose: "gastos" must come
// from the engine's totals, and a swap between the two would show here.
const READY_BREAK_EVEN: BreakEven = {
  period: "2026-12",
  status: "ready",
  totalExpenses: "1200.00",
  skipped: [],
  rows: [
    {
      id: "p1",
      name: "Alfajor",
      capacity: 100,
      mixPct: "100.0000",
      variableUnit: "500.00",
      indirectUnit: "10.00",
      unitCost: "510.00",
      fixedShare: "1000.00",
      price: "663.00",
      contributionUnit: "163.00",
      marginPct: "24.5852",
      breakEvenUnits: "6.1350",
      breakEvenUnitsWhole: "7",
      breakEvenSales: "4641.00",
      hasNegativeContribution: false,
    },
  ],
  totals: {
    capacity: 100,
    periodFixedCosts: "1000.00",
    indirectUnit: "10.00",
    weightedContribution: "163.0000",
    weightedPrice: "663.0000",
    contributionRatio: "0.245852",
    breakEvenUnits: "6.1350",
    breakEvenUnitsWhole: "7",
    breakEvenSales: "4641.00",
    closingContribution: "1000.00",
  },
  excluded: [],
  hasNegativeContribution: false,
};

const BAR_CHART: ChartSpec = { type: "bar", title: "Gastos por mes", x: "period", y: ["total"], format: "currency" };

describe("search_documents", () => {
  it("returns the fragments with their source", async () => {
    const { search, deps } = setup({
      searchDocuments: vi.fn(async () => [
        { sourcePath: "docs/producto/01.md", heading: "Margen", content: "El margen se mide sobre el precio." },
      ]),
    });

    expect(await search("¿cómo se mide el margen?")).toEqual({
      ok: true,
      sources: [{ source: "docs/producto/01.md", heading: "Margen", content: "El margen se mide sobre el precio." }],
    });
    expect(deps.searchDocuments).toHaveBeenCalledWith("¿cómo se mide el margen?");
  });

  it("tells the model when the search is unavailable, instead of failing the answer", async () => {
    const { search } = setup({
      searchDocuments: vi.fn(async () => {
        throw new AppError("KNOWLEDGE_UNAVAILABLE");
      }),
    });

    expect(await search("margen")).toMatchObject({ ok: false, reason: expect.stringContaining("no está disponible") });
  });

  it("lets any other error go up", async () => {
    const boom = new Error("bedrock throttled");
    const { search } = setup({ searchDocuments: vi.fn().mockRejectedValue(boom) });

    await expect(search("margen")).rejects.toBe(boom);
  });
});

describe("run_sql", () => {
  it("returns the rows and the statement that ran", async () => {
    const { sql, deps } = setup();

    expect(await sql({ sql: "select 1" })).toEqual({ ok: true, ...QUERY_RESULT });
    expect(deps.runSql).toHaveBeenCalledWith("select 1");
  });

  it("adds the resolved chart when the description matches the columns", async () => {
    const { sql } = setup();
    const output = await sql({ sql: "select 1", chart: BAR_CHART });

    expect(output).toMatchObject({
      ok: true,
      chart: {
        type: "bar",
        x: "period",
        y: ["total"],
        format: "currency",
        data: [
          { period: "2026-09", total: 1000.5 },
          { period: "2026-10", total: 1200 },
        ],
      },
    });
  });

  it("keeps the rows and explains the problem when the chart does not match", async () => {
    const { sql } = setup();
    const output = await sql({ sql: "select 1", chart: { ...BAR_CHART, y: ["ganancia"] } });

    expect(output).toMatchObject({ ok: true, rows: QUERY_RESULT.rows });
    expect(output).not.toHaveProperty("chart");
    expect(output).toMatchObject({ chartError: expect.stringContaining('"ganancia"') });
    expect((output as { chartError: string }).chartError).toContain("period, total");
  });

  it.each([
    ["ANALYST_QUERY_REJECTED", "rejected", "Solo se permite SELECT."],
    ["ANALYST_QUERY_FAILED", "failed", 'la columna "foo" no existe'],
  ] as const)("returns %s as a reason the model can fix", async (code, error, reason) => {
    const { sql } = setup({
      runSql: vi.fn(async () => {
        throw new AppError(code, { reason });
      }),
    });

    expect(await sql({ sql: "delete from products" })).toEqual({ ok: false, error, reason });
  });

  it("falls back to a generic reason when the error carries none", async () => {
    const { sql } = setup({
      runSql: vi.fn(async () => {
        throw new AppError("ANALYST_QUERY_REJECTED");
      }),
    });

    expect(await sql({ sql: "x" })).toMatchObject({ ok: false, error: "rejected", reason: expect.any(String) });
  });

  it("returns a timeout with advice to narrow the query", async () => {
    const { sql } = setup({
      runSql: vi.fn(async () => {
        throw new AppError("ANALYST_QUERY_TIMEOUT");
      }),
    });

    expect(await sql({ sql: "x" })).toMatchObject({ ok: false, error: "timeout", reason: expect.stringContaining("Acotala") });
  });

  it("lets an error that is not the query's fault go up", async () => {
    const boom = new Error("connection lost");
    const { sql } = setup({ runSql: vi.fn().mockRejectedValue(boom) });
    await expect(sql({ sql: "select 1" })).rejects.toBe(boom);

    const other = new AppError("KNOWLEDGE_UNAVAILABLE");
    const { sql: sqlOther } = setup({ runSql: vi.fn().mockRejectedValue(other) });
    await expect(sqlOther({ sql: "select 1" })).rejects.toBe(other);
  });
});

describe("run_sql: what the model sees", () => {
  const modelOutput = async (output: RunSqlOutput) => {
    const { tools } = setup();
    return tools.run_sql.toModelOutput!({ toolCallId: "call-1", input: { sql: "x" }, output });
  };

  it("gets the rows but not the statement or the chart points", async () => {
    const { sql } = setup();
    const withChart = await sql({ sql: "select 1", chart: BAR_CHART });

    const seen = await modelOutput(withChart);

    expect(seen).toEqual({
      type: "json",
      value: {
        columns: QUERY_RESULT.columns,
        rows: QUERY_RESULT.rows,
        truncated: false,
        chart: expect.stringContaining("se dibujó"),
      },
    });
    expect(JSON.stringify(seen)).not.toContain("business_expenses");
    expect(JSON.stringify(seen)).not.toContain("1000.5,");
  });

  it("gets the chart error so it can correct the chart", async () => {
    const seen = await modelOutput({ ...QUERY_RESULT, ok: true, chartError: "La columna x no existe." });
    expect(seen).toMatchObject({ value: { chartError: "La columna x no existe." } });
  });

  it("gets the failure reason", async () => {
    const seen = await modelOutput({ ok: false, error: "rejected", reason: "Solo SELECT." });
    expect(seen).toEqual({ type: "json", value: { error: "rejected", reason: "Solo SELECT." } });
  });
});

describe("get_catalog_metrics", () => {
  it("returns the engine CVU and suggested price, preserving missing-capacity reasons", async () => {
    const { catalogMetrics, deps } = setup();
    const result = await catalogMetrics();

    expect(result).toMatchObject({
      ok: true,
      mode: "metrics",
      period: "2026-12",
      columns: ["presentacion", "costo_variable_unitario", "precio_sugerido"],
      projectionColumns: ["precio_sugerido"],
      rows: [
        { presentacion: "Pan lactal · 1 unidad", costo_variable_unitario: "900.00", precio_sugerido: "1300.00" },
        { presentacion: "Focaccia · 1 unidad", costo_variable_unitario: "250.00", precio_sugerido: null },
      ],
      modelContext: [
        { presentacion: "Pan lactal · 1 unidad", capacidad_mensual: 38, motivo_precio: null },
        { presentacion: "Focaccia · 1 unidad", capacidad_mensual: null, motivo_precio: "Falta cargar capacidad mensual." },
      ],
      skipped: [],
    });
    expect(deps.getCatalogMetrics).toHaveBeenCalledOnce();
  });

  it("keeps declared table columns aligned with rows and sends calculation context separately", async () => {
    const { tools, catalogMetrics } = setup();
    const output = await catalogMetrics();
    if (!output.ok || output.mode !== "metrics") throw new Error("Expected catalog metrics");
    const seen = await tools.get_catalog_metrics.toModelOutput!({
      toolCallId: "call-1", input: { mode: "metrics" }, output,
    });

    expect(output.rows.every((row) => Object.keys(row).length === output.columns.length)).toBe(true);
    expect(seen).toMatchObject({
      value: {
        columns: output.columns,
        rows: output.rows,
        modelContext: [{ capacidad_mensual: 38 }, { motivo_precio: "Falta cargar capacidad mensual." }],
      },
    });
  });

  it("returns one capacity status per presentation and distinguishes zero from missing", async () => {
    const pricingWithZero: Pricing = {
      ...READY_PRICING,
      rows: [READY_PRICING.rows[0], READY_PRICING.rows[1], {
        ...READY_PRICING.rows[0], rowId: "r3", presentationId: "pr3", name: "Pan lactal · Caja x6", capacity: 0,
      }],
    };
    const { catalogCapacity } = setup({ getCatalogMetrics: vi.fn(async () => pricingWithZero) });
    const result = await catalogCapacity();

    expect(result).toEqual({
      ok: true,
      mode: "capacity",
      columns: ["presentacion", "capacidad_mensual", "estado_capacidad"],
      rows: [
        { presentacion: "Pan lactal · 1 unidad", capacidad_mensual: 38, estado_capacidad: "Cargada" },
        { presentacion: "Focaccia · 1 unidad", capacidad_mensual: null, estado_capacidad: "Sin cargar" },
        { presentacion: "Pan lactal · Caja x6", capacidad_mensual: 0, estado_capacidad: "Cargada en 0" },
      ],
      skipped: [],
    });
  });

  it("reports application errors without exposing internal errors", async () => {
    const { catalogMetrics } = setup({ getCatalogMetrics: vi.fn().mockRejectedValue(new AppError("UNAUTHORIZED")) });
    await expect(catalogMetrics()).resolves.toMatchObject({ ok: false, reason: "No pude calcular los costos y precios del catálogo." });
  });
});

describe("get_break_even", () => {
  it("returns today's rows and no earlier month", async () => {
    const { breakEven, deps } = setup();

    expect(await breakEven()).toEqual({
      ok: true,
      period: "2026-12",
      status: "ready",
      estado: "Listo: estos son los números del catálogo vigente.",
      faltan: [],
      contribucionNegativa: [],
      columns: ["producto", "precio", "cuota", "ventas"],
      rows: [{ producto: "Alfajor", precio: "663.00", cuota: "7", ventas: "4641.00" }],
      formats: { precio: "currency", cuota: "units", ventas: "currency" },
      truncated: false,
      totales: { gastos: "1000.00", unidades: "7", ventas: "4641.00" },
    });
    expect(deps.getBreakEven).toHaveBeenCalledWith();
  });

  it("returns what is missing and no figures when the catalog is not ready", async () => {
    const { breakEven } = setup({
      getBreakEven: vi.fn(async (): Promise<BreakEven> => ({
        ...READY_BREAK_EVEN,
        status: "incomplete",
        rows: [],
        totals: null,
        excluded: [{ productId: "p1", name: "Alfajor", reason: "NO_PRICE" }],
      })),
    });

    const output = await breakEven();

    expect(output).toMatchObject({
      ok: true,
      status: "incomplete",
      faltan: [{ producto: "Alfajor", motivo: "sin precio" }],
    });
    expect(output).not.toHaveProperty("rows");
    expect(JSON.stringify(output)).not.toContain("663.00");
  });

  it("names the products left out of the mix even when the figures are ready", async () => {
    const { breakEven } = setup({
      getBreakEven: vi.fn(async (): Promise<BreakEven> => ({
        ...READY_BREAK_EVEN,
        excluded: [{ productId: "p2", name: "Budín", reason: "NO_CAPACITY" }],
      })),
    });

    const output = await breakEven();

    expect(output).toMatchObject({
      ok: true,
      status: "ready",
      estado: expect.stringContaining('Quedan afuera de la mezcla los productos de "faltan".'),
      faltan: [{ producto: "Budín", motivo: "sin capacidad mensual" }],
      rows: [{ producto: "Alfajor" }],
    });
  });

  it("names the products whose price does not cover the variable cost", async () => {
    const [alfajor] = READY_BREAK_EVEN.rows;
    const { breakEven } = setup({
      getBreakEven: vi.fn(async (): Promise<BreakEven> => ({
        ...READY_BREAK_EVEN,
        rows: [alfajor, { ...alfajor, id: "p2", name: "Budín", price: "400.00", hasNegativeContribution: true }],
        hasNegativeContribution: true,
      })),
    });

    expect(await breakEven()).toMatchObject({ ok: true, contribucionNegativa: ["Budín"] });
  });

  it.each([
    ["no_products", "Todavía no hay productos."],
    ["no_capacity", "Ningún producto tiene capacidad mensual mayor a cero."],
    ["no_expenses", "Este mes no hay gastos cargados."],
    ["no_prices", "Falta el recargo para calcular el precio."],
    ["incomplete", "Faltan datos de algún producto con capacidad, así que no hay cifras."],
    ["no_break_even", "Con estos precios y costos el equilibrio no se alcanza."],
  ] as const)("explains the %s status without figures", async (status, estado) => {
    const { breakEven } = setup({
      getBreakEven: vi.fn(async (): Promise<BreakEven> => ({ ...READY_BREAK_EVEN, status, rows: [], totals: null })),
    });

    const output = await breakEven();

    expect(output).toMatchObject({ ok: true, status, estado });
    expect(output).not.toHaveProperty("rows");
    expect(output).not.toHaveProperty("contribucionNegativa");
  });

  it.each([
    ["NO_CAPACITY", "sin capacidad mensual"],
    ["NO_VARIABLE_COST", "sin costo variable"],
    ["NO_PRICE", "sin precio"],
  ] as const)("explains the %s reason", async (reason, motivo) => {
    const { breakEven } = setup({
      getBreakEven: vi.fn(async (): Promise<BreakEven> => ({
        ...READY_BREAK_EVEN,
        status: "incomplete",
        rows: [],
        totals: null,
        excluded: [{ productId: "p1", name: "Alfajor", reason }],
      })),
    });

    expect(await breakEven()).toMatchObject({ faltan: [{ producto: "Alfajor", motivo }] });
  });

  it("tells the model when the account cannot be calculated, and lets other errors go up", async () => {
    const { breakEven } = setup({
      getBreakEven: vi.fn(async () => {
        throw new AppError("UNAUTHORIZED");
      }),
    });
    expect(await breakEven()).toMatchObject({ ok: false, reason: expect.stringContaining("No pude calcular") });

    const boom = new Error("connection lost");
    const { breakEven: failing } = setup({ getBreakEven: vi.fn().mockRejectedValue(boom) });
    await expect(failing()).rejects.toBe(boom);
  });
});
