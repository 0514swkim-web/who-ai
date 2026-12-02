import { TEXT } from "../constants";
import type { HistoryItem } from "../types";

interface HistoryListProps {
  history: readonly HistoryItem[];
}

export function HistoryList({ history }: HistoryListProps) {
  return (
    <ol className="history" data-testid="history-list">
      {history.map((item, i) => {
        const picked = item.choice === "a" ? item.a : item.b;
        const other = item.choice === "a" ? item.b : item.a;
        return (
          <li key={i} className="history-item" data-testid="history-item">
            <div className="history-head">
              <span className="history-round">{i + 1}</span>
              <span className="history-axis">{item.axis}</span>
            </div>
            <p className="history-picked">
              <span className={`choice-tag small tag-${item.choice}`} aria-label={`${TEXT.picked} ${item.choice.toUpperCase()}`}>
                {item.choice.toUpperCase()}
              </span>
              {picked}
            </p>
            <p className="history-other">{other}</p>
          </li>
        );
      })}
    </ol>
  );
}
