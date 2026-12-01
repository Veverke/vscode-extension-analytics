import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import ErrorBoundary from '../../src/components/ui/ErrorBoundary';

function Boom({ shouldThrow }: { shouldThrow: boolean }) {
  if (shouldThrow) throw new Error('chart exploded');
  return <p>chart rendered</p>;
}

describe('ErrorBoundary', () => {
  let consoleError: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    // React logs every caught render error; keep the test output readable while
    // still letting the boundary handle it.
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleError.mockRestore();
  });

  it('renders its children while nothing throws', () => {
    render(
      <ErrorBoundary label="Growth">
        <Boom shouldThrow={false} />
      </ErrorBoundary>
    );

    expect(screen.getByText('chart rendered')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows a labelled fallback with the error message instead of a blank page', () => {
    render(
      <ErrorBoundary label="Growth">
        <Boom shouldThrow />
      </ErrorBoundary>
    );

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Growth could not be displayed');
    expect(alert).toHaveTextContent('chart exploded');
    expect(screen.getByText(/rest of the dashboard is still usable/i)).toBeInTheDocument();
  });

  it('retries the children when "Try again" is pressed', () => {
    const { rerender } = render(
      <ErrorBoundary label="Growth">
        <Boom shouldThrow />
      </ErrorBoundary>
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();

    // The parent recovers the child, then the user retries: the boundary must
    // clear its error state and render the children again.
    rerender(
      <ErrorBoundary label="Growth">
        <Boom shouldThrow={false} />
      </ErrorBoundary>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(screen.getByText('chart rendered')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('reports the error through onError without swallowing it', () => {
    const onError = vi.fn();
    render(
      <ErrorBoundary label="Growth" onError={onError}>
        <Boom shouldThrow />
      </ErrorBoundary>
    );

    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls[0][0]).toBeInstanceOf(Error);
    expect((onError.mock.calls[0][0] as Error).message).toBe('chart exploded');
  });
});
