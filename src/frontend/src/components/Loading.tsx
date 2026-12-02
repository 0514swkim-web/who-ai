interface LoadingProps {
  message: string;
  testId?: string;
}

export function Loading({ message, testId = "loading" }: LoadingProps) {
  return (
    <div className="loading" role="status" aria-live="polite" data-testid={testId}>
      <span className="spinner" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}
