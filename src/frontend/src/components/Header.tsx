import { TEXT } from "../constants";
import type { GameMode } from "../types";

interface HeaderProps {
  mode: GameMode | null;
}

export function Header({ mode }: HeaderProps) {
  return (
    <header className="header">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true">W</span>
        <span className="brand-name">{TEXT.appName}</span>
      </div>
      {mode && (
        <span className={`badge badge-${mode}`} data-testid="mode-badge">
          {mode === "ai" ? TEXT.aiBadge : TEXT.offlineBadge}
        </span>
      )}
    </header>
  );
}
