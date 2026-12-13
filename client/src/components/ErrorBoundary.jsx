import { Component } from 'react';

/**
 * Error Boundary component
 * Catches and displays errors gracefully
 */
class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
    };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Error caught by boundary:', error, errorInfo);
    this.setState({
      error,
      errorInfo,
    });

    // You could log to an error reporting service here
    // e.g., Sentry, LogRocket, etc.
  }

  handleReset = () => {
    this.setState({
      hasError: false,
      error: null,
      errorInfo: null,
    });
  };

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-blush-soft text-ink flex items-center justify-center p-4">
          <div role="alert" className="bg-white rounded-[28px] border-2 border-ink shadow-hard p-8 max-w-xl w-full">
            <h1 className="font-display text-4xl mb-3">Something went wrong</h1>
            <p className="text-lg mb-6">
              The page hit an unexpected error. Your history and favorites are stored in this browser and
              aren&apos;t affected. Try again, or reload the page.
            </p>

            {process.env.NODE_ENV === 'development' && this.state.error && (
              <details className="mb-6">
                <summary className="text-sm font-semibold cursor-pointer mb-2">Error details</summary>
                <div className="rounded-2xl bg-blush-soft p-4 overflow-auto max-h-60">
                  <p className="text-sm font-mono text-cherry mb-2">{this.state.error.toString()}</p>
                  {this.state.errorInfo && (
                    <pre className="text-xs overflow-x-auto">{this.state.errorInfo.componentStack}</pre>
                  )}
                </div>
              </details>
            )}

            <div className="flex flex-wrap gap-3">
              <button onClick={this.handleReset} className="btn px-5 py-3">
                Try again
              </button>
              <button onClick={this.handleReload} className="btn btn-primary px-5 py-3">
                Reload page
              </button>
            </div>

            <a
              href="https://github.com/bufyyy/chordai/issues"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block mt-6 text-sm font-semibold underline underline-offset-4 decoration-2 hover:decoration-flame"
            >
              Report this issue on GitHub
            </a>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
