import { Component } from 'react';
import { AlertTriangle, RefreshCcw } from 'lucide-react';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);

    this.state = {
      hasError: false,
      error: null,
    };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      error,
    };
  }

  componentDidCatch(error, errorInfo) {
    console.error('App error boundary caught:', error, errorInfo);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleReset = () => {
    localStorage.removeItem('emunah_youth_selected_church_id');
    window.location.href = '/login';
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <main className="app-crash-screen">
        <div className="app-crash-card">
          <div className="app-crash-icon">
            <AlertTriangle size={34} />
          </div>

          <p className="eyebrow">Application Error</p>
          <h1>Something broke, but the app is still recoverable.</h1>

          <p className="muted">
            A page failed to render. This usually happens during development
            when a file has a small code issue or a Supabase response is not in
            the expected shape.
          </p>

          <div className="app-crash-error">
            {this.state.error?.message || 'Unknown error'}
          </div>

          <div className="form-actions">
            <button className="primary-button small" onClick={this.handleReload}>
              <RefreshCcw size={17} />
              Reload App
            </button>

            <button className="ghost-button" onClick={this.handleReset}>
              Reset Session
            </button>
          </div>
        </div>
      </main>
    );
  }
}