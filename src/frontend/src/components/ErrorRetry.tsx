import { TEXT } from "../constants";
import type { ApiErrorInfo } from "../types";

interface ErrorRetryProps {
  error: ApiErrorInfo | null;
  onRetry: () => void;
  testId?: string;
}

export function ErrorRetry({ error, onRetry, testId = "error-retry" }: ErrorRetryProps) {
  const message = error?.message || TEXT.defaultError;
  return (
    <div className="error-box" role="alert" data-testid={testId}>
      <p className="error-message">{message}</p>
      <button type="button" className="btn btn-primary" onClick={onRetry} data-testid={`${testId}-button`}>
        {TEXT.retry}
      </button>
    </div>
  );
}
