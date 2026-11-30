import { Component, type ErrorInfo, type ReactNode } from 'react';
import { EmptyState } from './EmptyState';
export class ErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application render failed', error, info.componentStack);
  }
  render() {
    if (this.state.failed)
      return (
        <EmptyState title="Sahifani yuklab bo‘lmadi">
          <p>Qayta yuklab ko‘ring.</p>
          <button className="btn" onClick={() => window.location.reload()}>
            Qayta yuklash
          </button>
        </EmptyState>
      );
    return this.props.children;
  }
}
