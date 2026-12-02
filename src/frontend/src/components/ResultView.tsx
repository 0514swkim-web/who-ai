import { TEXT } from "../constants";
import { getTheme } from "../data/themes";
import type { GameActions } from "../hooks/useGame";
import type { GameState } from "../types";
import { ErrorRetry } from "./ErrorRetry";
import { HistoryList } from "./HistoryList";
import { Loading } from "./Loading";

interface ResultViewProps {
  state: GameState;
  actions: Pick<GameActions, "retrySummary" | "restart">;
}

export function ResultView({ state, actions }: ResultViewProps) {
  if (!state.theme) return null;
  const theme = getTheme(state.theme);
  const label = state.summarySource === "ai" ? TEXT.aiSummaryLabel : TEXT.localSummaryLabel;

  return (
    <section className="screen" aria-labelledby="result-title" data-testid="result-view">
      <div className="hero">
        <p className="eyebrow">
          <span aria-hidden="true">{theme.emoji}</span> {theme.label} · {state.history.length}번의 선택
        </p>
        <h1 id="result-title" className="title">{TEXT.resultTitle}</h1>
      </div>

      <div className="summary-card" aria-live="polite" data-testid="summary">
        {state.summaryStatus === "loading" && <Loading message={TEXT.loadingSummary} testId="summary-loading" />}
        {state.summaryStatus === "error" && (
          <ErrorRetry error={state.summaryError} onRetry={actions.retrySummary} testId="summary-error" />
        )}
        {state.summary && (
          <>
            {state.summaryStatus === "error" && <p className="muted small">{TEXT.summaryFailedNote}</p>}
            <span className={`badge badge-${state.summarySource === "ai" ? "ai" : "offline"}`}>{label}</span>
            <p className="summary-text" data-testid="summary-text">{state.summary}</p>
          </>
        )}
      </div>

      <p className="disclaimer" data-testid="disclaimer">{TEXT.disclaimer}</p>

      <h2 className="section-title">{TEXT.historyHeading}</h2>
      <HistoryList history={state.history} />

      <div className="actions">
        <button type="button" className="btn btn-primary btn-block" onClick={actions.restart} data-testid="restart">
          {TEXT.restart}
        </button>
      </div>
    </section>
  );
}
