import { HelpMarkdown } from "@/components/help/help-markdown";
import type { ChartCell } from "@/lib/chat-datos/chart-spec";

import { ChartView } from "./chart-view";
import { formatColumnLabel, formatResultValue } from "./format";
import { EMPTY_ANSWER_TEXT, type AnswerView, type QueryView } from "./messages";
import { combineCostAndSuggestedPrice, queryListColumns, removeRedundantQueryBlocks, resultPresentation } from "./presentation";
import { ResultTable } from "./result-table";

type AnswerProps = {
  view: AnswerView;
  // The stream for this answer is over. Without text by then, there is
  // nothing to wait for, so a fallback replaces the empty card.
  finished: boolean;
};

const detailsClass = "rounded-2xl bg-surface-tint px-4 py-2 text-sm text-fg";
const summaryClass =
  "min-h-11 cursor-pointer py-2.5 font-semibold text-brand-green-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

// One answer of the assistant: the text, the charts and tables of the queries
// it ran, and the documents it read. The SQL only shows when the server sent
// it (CHAT_DATOS_SHOW_SQL).
export function Answer({ view, finished }: AnswerProps) {
  const capacityQuery = view.queries.find((query) => query.capacityOverview === true);
  const text = removeRedundantQueryBlocks(view.text, view.queries);
  // The deterministic summary is a fallback for tool-only answers. When the
  // model already supplied explanation, keeping both repeats the capacity facts.
  const capacitySummary = capacityQuery && text === "" ? summarizeCapacity(capacityQuery) : null;
  const displayQueries = combineCostAndSuggestedPrice(view.queries);
  const hasText = text !== "";
  const showFallback = finished && !hasText && view.queries.length === 0;

  return (
    <div className="space-y-4 text-base text-fg">
      {hasText && <HelpMarkdown content={text} />}

      {capacitySummary && <p>{capacitySummary}</p>}

      {showFallback && <p className="text-fg-muted">{EMPTY_ANSWER_TEXT}</p>}

      {displayQueries.map((query, index) => (
        <QueryBlock key={index} query={query} text={text} />
      ))}

      {!finished && view.working && (
        <p role="status" className="text-sm text-fg-muted">
          Consultando tus datos…
        </p>
      )}

      {view.sources.length > 0 && (
        <p className="text-sm text-fg-muted">
          Fuentes: {view.sources.map((source) => source.heading).join(" · ")}
        </p>
      )}

    </div>
  );
}

function summarizeCapacity(query: QueryView): string {
  if (query.rows.length === 0) return "No hay presentaciones para mostrar su capacidad mensual.";

  const positive = query.rows.filter((row) => row.estado_capacidad === "Cargada").length;
  const zero = query.rows.filter((row) => row.estado_capacidad === "Cargada en 0").length;
  const missing = query.rows.filter((row) => row.estado_capacidad === "Sin cargar").length;
  const parts = [
    positive > 0 ? `${positive} ${presentationWord(positive)} con capacidad mayor que cero` : null,
    zero > 0 ? `${zero} ${presentationWord(zero)} cargada${zero === 1 ? "" : "s"} en cero` : null,
    missing > 0 ? `${missing} ${presentationWord(missing)} sin cargar` : null,
  ].filter((part): part is string => part !== null);

  const skipped = query.skipped?.length
    ? ` No se pudo revisar ${query.skipped.length === 1 ? "el producto" : "los productos"} sin presentación: ${query.skipped.join(", ")}.`
    : "";
  return `La capacidad se registra por presentación: ${parts.join(" y ")}.${skipped}`;
}

function presentationWord(count: number): string {
  return count === 1 ? "presentación" : "presentaciones";
}

function QueryBlock({ query, text }: { query: QueryView; text: string }) {
  const { chart } = query;
  const hasResult = chart !== undefined || query.rows.length > 0;
  const presentation = resultPresentation(query);
  const listColumns = queryListColumns(query);
  const scalarColumn = listColumns?.label ?? query.columns[0];
  const scalarValue = scalarColumn ? query.rows[0]?.[scalarColumn] : undefined;

  return (
    <div className="space-y-3">
      {/* Only derived break-even values depend on assumptions. */}
      {hasResult && query.isProjection === true && (
        <p className="inline-flex items-center rounded-full bg-action-tonal px-2.5 py-0.5 text-xs font-semibold text-brand-green-700">
          Estimación
        </p>
      )}

      {chart && (
        <figure className="m-0 space-y-2">
          <figcaption className="text-sm font-semibold text-fg">{chart.title}</figcaption>
          <ChartView chart={chart} />
          {chart.type !== "table" && (
            <details className={detailsClass}>
              <summary className={summaryClass}>Ver datos del grafico</summary>
              <ResultTable
                caption={`${chart.title}: datos`}
                columns={[chart.x, ...chart.y]}
                rows={chart.data}
                format={chart.format}
              />
            </details>
          )}
        </figure>
      )}

      {presentation === "scalar" && scalarColumn &&
        !textMentionsValue(text, scalarValue) &&
        !textMentionsValue(text, formatQueryValue(scalarValue, scalarColumn, query)) && (
        <p>
          <strong>{formatColumnLabel(scalarColumn)}:</strong> {formatQueryValue(scalarValue, scalarColumn, query)}
        </p>
      )}

      {presentation === "list" && listColumns && query.rows.length > 0 && (
        <ul aria-label={formatColumnLabel(scalarColumn)} className="list-disc space-y-1 pl-5">
          {query.rows.map((row, index) => (
            <li key={index}>
              {listColumns.value ? (
                <>
                  <strong>{formatQueryValue(row[listColumns.label], listColumns.label, query)}</strong>: {formatQueryValue(row[listColumns.value], listColumns.value, query)}
                </>
              ) : (
                formatQueryValue(row[listColumns.label], listColumns.label, query)
              )}
            </li>
          ))}
        </ul>
      )}

      {presentation === "table" && query.rows.length > 0 && (
        <ResultTable
          caption="Datos de la consulta"
          columns={query.columns}
          rows={query.rows}
          format="number"
          columnFormats={query.formats}
          projectionColumns={query.projectionColumns}
        />
      )}

      {query.truncated && <p className="text-sm text-fg-muted">Hay más filas que las que se muestran.</p>}

      {query.sql && (
        <details className={detailsClass}>
          <summary className={summaryClass}>Ver la consulta SQL</summary>
          <pre className="overflow-x-auto pb-2 text-xs whitespace-pre-wrap">{query.sql}</pre>
        </details>
      )}
    </div>
  );
}

function formatQueryValue(value: unknown, column: string, query: QueryView): string {
  const cell = value as ChartCell | undefined;
  return formatResultValue(cell, column, "number", query.formats?.[column]);
}

function textMentionsValue(text: string, value: unknown): boolean {
  if (value === null || value === undefined || text === "") return false;
  const normalizedText = normalizeForScalarMatch(text);
  const raw = normalizeForScalarMatch(String(value));
  return new RegExp(`(?:^|[^\\p{L}\\p{N}])${escapeRegExp(raw)}(?:$|[^\\p{L}\\p{N}])`, "u").test(normalizedText);
}

function normalizeForScalarMatch(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").toLocaleLowerCase("es-AR");
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
