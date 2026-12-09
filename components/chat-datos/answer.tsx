import { HelpMarkdown } from "@/components/help/help-markdown";
import { Button } from "@/components/ui/button";

import { ChartView } from "./chart-view";
import { EMPTY_ANSWER_TEXT, type AnswerView, type QueryView } from "./messages";
import { ResultTable } from "./result-table";

type AnswerProps = {
  view: AnswerView;
  // The stream for this answer is over. Without text by then, there is
  // nothing to wait for, so a fallback replaces the empty card.
  finished: boolean;
  // Follow-up questions offered under the last answer once the chat is idle.
  suggestions?: readonly string[];
  onSelectSuggestion?: (question: string) => void;
};

const detailsClass = "rounded-2xl bg-surface-tint px-4 py-2 text-sm text-fg";
const summaryClass =
  "min-h-11 cursor-pointer py-2.5 font-semibold text-brand-green-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

// One answer of the assistant: the text, the charts and tables of the queries
// it ran, and the documents it read. The SQL only shows when the server sent
// it (CHAT_DATOS_SHOW_SQL).
export function Answer({ view, finished, suggestions, onSelectSuggestion }: AnswerProps) {
  const hasText = view.text !== "";
  const showFallback = finished && !hasText && view.queries.length === 0;
  const showSuggestions =
    finished && onSelectSuggestion !== undefined && suggestions !== undefined && suggestions.length > 0;

  return (
    <div className="space-y-4 text-base text-fg">
      {hasText && <HelpMarkdown content={view.text} />}

      {showFallback && <p className="text-fg-muted">{EMPTY_ANSWER_TEXT}</p>}

      {view.queries.map((query, index) => (
        <QueryBlock key={index} query={query} />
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

      {showSuggestions && (
        <div className="flex flex-wrap gap-2 pt-1" aria-label="Preguntas sugeridas">
          {suggestions.map((suggestion) => (
            <Button
              key={suggestion}
              variant="outline"
              size="sm"
              onClick={() => onSelectSuggestion(suggestion)}
              className="rounded-full! text-xs!"
            >
              {suggestion}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

function QueryBlock({ query }: { query: QueryView }) {
  const { chart } = query;
  const hasResult = chart !== undefined || query.rows.length > 0;

  return (
    <div className="space-y-3">
      {/* Numbers come from the user's loaded data, but they are still an
          estimate under the current assumptions (see P-22). */}
      {hasResult && (
        <p className="inline-flex items-center rounded-full bg-action-tonal px-2.5 py-0.5 text-xs font-semibold text-brand-green-700">
          Estimación
        </p>
      )}

      {chart && (
        <figure className="m-0 space-y-2">
          <figcaption className="text-sm font-semibold text-fg">{chart.title}</figcaption>
          <ChartView chart={chart} />
        </figure>
      )}

      {/* A table chart already is the data; no second copy under it. */}
      {query.rows.length > 0 && chart?.type !== "table" && (
        <details className={detailsClass}>
          <summary className={summaryClass}>Ver los datos</summary>
          <div className="space-y-2 pb-2">
            <ResultTable
              caption="Datos de la consulta"
              columns={query.columns}
              rows={query.rows}
              format="number"
              columnFormats={query.formats}
            />
            {query.truncated && (
              <p className="text-fg-muted">Hay más filas que las que se muestran.</p>
            )}
          </div>
        </details>
      )}

      {query.sql && (
        <details className={detailsClass}>
          <summary className={summaryClass}>Ver la consulta SQL</summary>
          <pre className="overflow-x-auto pb-2 text-xs whitespace-pre-wrap">{query.sql}</pre>
        </details>
      )}
    </div>
  );
}
