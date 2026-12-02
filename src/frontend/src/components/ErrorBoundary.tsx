import { Component, type ErrorInfo, type ReactNode } from "react";
import { TEXT } from "../constants";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/** 페이지 단위 에러 바운더리 — 예기치 못한 렌더링 오류 시 새로 시작 버튼 제공 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("[Who.ai] render error", error, info.componentStack);
  }

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="error-box" role="alert">
        <p className="error-message">{TEXT.defaultError}</p>
        <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
          {TEXT.restart}
        </button>
      </div>
    );
  }
}
