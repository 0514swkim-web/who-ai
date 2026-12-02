import { TEXT } from "../constants";
import type { Choice, Question } from "../types";

interface ChoiceButtonsProps {
  question: Question;
  disabled: boolean;
  onChoose: (choice: Choice) => void;
}

export function ChoiceButtons({ question, disabled, onChoose }: ChoiceButtonsProps) {
  return (
    <div className="choices" role="group" aria-label="A와 B 중 하나를 고르세요">
      <button
        type="button"
        className="choice choice-a"
        onClick={() => onChoose("a")}
        disabled={disabled}
        data-testid="choice-a"
      >
        <span className="choice-tag" aria-hidden="true">A</span>
        <span className="choice-text">{question.a}</span>
      </button>
      <span className="vs" aria-hidden="true">{TEXT.vs}</span>
      <button
        type="button"
        className="choice choice-b"
        onClick={() => onChoose("b")}
        disabled={disabled}
        data-testid="choice-b"
      >
        <span className="choice-tag" aria-hidden="true">B</span>
        <span className="choice-text">{question.b}</span>
      </button>
    </div>
  );
}
