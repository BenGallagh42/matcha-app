/**
 * Last line of defence for rendering crashes.
 *
 * Without this, one component throwing during render unmounts the entire React
 * tree and the user is left staring at a blank white page — which is exactly the
 * "unhandled error" the subject forbids.
 *
 * Must be a class: React has no hook equivalent of componentDidCatch.
 */

import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
  componentStack: string | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, componentStack: null };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(_error: Error, info: ErrorInfo) {
    // Keep the component stack: it names the component that threw, which the
    // error message alone does not.
    this.setState({ componentStack: info.componentStack ?? null });
  }

  private handleReload = () => {
    window.location.assign('/');
  };

  render() {
    const { error, componentStack } = this.state;
    if (!error) return this.props.children;

    return (
      <div className="flex min-h-[100dvh] items-center justify-center px-4">
        <div className="w-full max-w-lg">
          <h1 className="font-display text-3xl font-semibold text-ink">This page stopped working</h1>

          <p className="mt-3 text-sm text-stone">
            The interface hit an error it could not recover from. Nothing you did caused it, and your
            account is unaffected.
          </p>

          <div className="mt-5 rounded-lg border border-line bg-surface p-4">
            <p className="font-mono text-sm break-words text-ink">
              {error.name}: {error.message}
            </p>
            {componentStack && (
              <pre className="mt-3 max-h-40 overflow-auto font-mono text-xs whitespace-pre-wrap text-stone">
                {componentStack.trim()}
              </pre>
            )}
          </div>

          <button
            type="button"
            onClick={this.handleReload}
            className="mt-5 min-h-11 rounded-lg bg-matcha px-4 text-sm font-medium text-white transition-transform duration-150 hover:bg-matcha-deep active:scale-[0.97]"
          >
            Back to Matcha
          </button>
        </div>
      </div>
    );
  }
}
