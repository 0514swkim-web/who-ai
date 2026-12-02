import { useEffect } from "react";
import { Header } from "./components/Header";
import { QuestionCard } from "./components/QuestionCard";
import { ResultView } from "./components/ResultView";
import { ThemeSelect } from "./components/ThemeSelect";
import { useGame } from "./hooks/useGame";

export function App() {
  const { state, pendingTheme, actions } = useGame();

  // 화면이 바뀌면 맨 위로 (모바일에서 긴 결과 화면 이후 등)
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [state.phase]);

  return (
    <div className="app">
      <Header mode={state.mode} />
      <main className="card">
        {state.phase === "select" && (
          <ThemeSelect mode={state.mode} pendingTheme={pendingTheme} onSelect={actions.selectTheme} />
        )}
        {state.phase === "playing" && <QuestionCard state={state} actions={actions} />}
        {state.phase === "result" && <ResultView state={state} actions={actions} />}
      </main>
    </div>
  );
}
