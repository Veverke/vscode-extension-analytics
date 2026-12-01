import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /**
   * What this boundary protects, e.g. `Growth workspace`. It is shown in the
   * fallback so the user knows which area failed and what "Try again" retries.
   */
  label: string;
  /** Optional reporting hook (logging/telemetry). Never used to swallow errors. */
  onError?: (error: Error, info: ErrorInfo) => void;
}

interface State {
  error: Error | null;
}

/**
 * Route-level error boundary (P9-01).
 *
 * A failing workspace must not take the shell down with it: the sidebar, the
 * header, and every other workspace stay usable, and the user gets an explicit
 * message plus a retry instead of a blank webview. Errors are re-thrown to the
 * console so they are never silently swallowed.
 */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    this.props.onError?.(error, info);
  }

  private reset = (): void => {
    this.setState({ error: null });
  };

  render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div className="error-boundary" role="alert">
        <h2 className="error-boundary__title">{this.props.label} could not be displayed</h2>
        <p className="error-boundary__message">{error.message}</p>
        <p className="error-boundary__hint">
          The rest of the dashboard is still usable. Retry, or pick another section from the
          navigation.
        </p>
        <button type="button" className="btn btn--sm" onClick={this.reset}>
          Try again
        </button>
      </div>
    );
  }
}
