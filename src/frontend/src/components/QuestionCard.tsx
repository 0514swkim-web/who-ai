import { TEXT } from "../constants";
import { getTheme } from "../data/themes";
import { canShowResult, currentRound } from "../state/gameReducer";
import type { GameActions } from "../hooks/useGame";
import type { GameState } from "../types";
import { ChoiceButtons } from "./ChoiceButtons";
import { ErrorRetry } from "./ErrorRetry";
import { Loading } from "./Loading";

interface QuestionCardProps {
  state: GameState;
  actions: Pick<GameActions, "choose" | "showResult" | "retryQuestion">;
}

export function QuestionCard({ state, actions }: QuestionCardProps) {
  if (!state.theme) return null;
  const theme = getTheme(state.theme);
  const round = currentRound(state);
  const resultEnabled = canShowResult(state);
  const progress = (state.history.length / state.maxRounds) * 100;

  return (
    <section className="screen" aria-labelledby="question-title" data-testid="question-card">
      <div className="progress-row">
        <span className="theme-chip">
          <span aria-hidden="true">{theme.emoji}</span> {theme.label}
        </span>
        <span className="round" aria-label={TEXT.roundLabel(round, state.maxRounds)} data-testid="round">
          {TEXT.round(round, state.maxRounds)}
        </span>
      </div>
      <div
        className="progress"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={state.maxRounds}
        aria-valuenow={state.history.length}
      >
        <div className="progress-fill" style={{ width: `${progress}%` }} />
      </div>

      <h2 id="question-title" className="sr-only">{TEXT.roundLabel(round, state.maxRounds)}</h2>

      <div className="question-body" aria-live="polite">
        {state.questionStatus === "loading" && <Loading message={TEXT.loadingQuestion} testId="question-loading" />}
        {state.questionStatus === "error" && (
          <ErrorRetry error={state.questionError} onRetry={actions.retryQuestion} testId="question-error" />
        )}
        {state.questionStatus === "idle" && state.current && (
          <ChoiceButtons question={state.current} disabled={false} onChoose={actions.choose} />
        )}
      </div>

      <div className="actions">
        <button
          type="button"
          className="btn btn-secondary btn-block"
          onClick={actions.showResult}
          disabled={!resultEnabled}
          data-testid="show-result"
        >
          {TEXT.showResult}
        </button>
        {!resultEnabled && <p className="muted small center">{TEXT.showResultHint}</p>}
      </div>
    </section>
  );
}
