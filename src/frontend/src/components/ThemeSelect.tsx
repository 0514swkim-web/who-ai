import { TEXT } from "../constants";
import { THEMES } from "../data/themes";
import type { GameMode, ThemeId } from "../types";

interface ThemeSelectProps {
  mode: GameMode | null;
  pendingTheme: ThemeId | null;
  onSelect: (theme: ThemeId) => void;
}

export function ThemeSelect({ mode, pendingTheme, onSelect }: ThemeSelectProps) {
  return (
    <section className="screen" aria-labelledby="theme-title" data-testid="theme-select">
      <div className="hero">
        <p className="eyebrow">{TEXT.tagline}</p>
        <h1 id="theme-title" className="title">{TEXT.chooseTheme}</h1>
        <p className="muted">{TEXT.intro}</p>
      </div>
      <ul className="theme-grid">
        {THEMES.map((theme) => {
          const waiting = pendingTheme === theme.id;
          return (
            <li key={theme.id}>
              <button
                type="button"
                className={`theme-card${waiting ? " is-waiting" : ""}`}
                onClick={() => onSelect(theme.id)}
                aria-busy={waiting}
                data-testid={`theme-${theme.id}`}
              >
                <span className="theme-emoji" aria-hidden="true">{theme.emoji}</span>
                <span className="theme-text">
                  <span className="theme-label">{theme.label}</span>
                  <span className="theme-desc">{waiting ? TEXT.checkingServer : theme.description}</span>
                </span>
                <span className="theme-arrow" aria-hidden="true">›</span>
              </button>
            </li>
          );
        })}
      </ul>
      {mode === null && (
        <p className="muted small center" role="status">{TEXT.checkingServer}</p>
      )}
    </section>
  );
}
