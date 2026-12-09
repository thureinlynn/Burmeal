import React from 'react';
import { RefreshCw } from 'lucide-react';
import { isDynamicImportError } from '../utils/lazyWithRetry';

interface LazyErrorBoundaryProps {
  children: React.ReactNode;
  fallbackLabel?: string;
}

interface LazyErrorBoundaryState {
  hasError: boolean;
  isChunkError: boolean;
}

export class LazyErrorBoundary extends React.Component<
  LazyErrorBoundaryProps,
  LazyErrorBoundaryState
> {
  state: LazyErrorBoundaryState = {
    hasError: false,
    isChunkError: false,
  };

  static getDerivedStateFromError(error: unknown): LazyErrorBoundaryState {
    return {
      hasError: true,
      isChunkError: isDynamicImportError(error),
    };
  }

  private handleRetry = () => {
    if (this.state.isChunkError && typeof window !== 'undefined') {
      window.location.reload();
      return;
    }
    this.setState({ hasError: false, isChunkError: false });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200/80 dark:border-stone-800 p-8 sm:p-10 text-center space-y-3">
          <p className="text-sm font-semibold text-stone-800 dark:text-stone-100">
            {this.props.fallbackLabel || 'Unable to load this view right now.'}
          </p>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            A quick refresh usually clears this right up.
          </p>
          <button
            type="button"
            onClick={this.handleRetry}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Reload Page</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
