import { Component } from 'react';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Screen rendered error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="error-boundary">
          <div className="scrhead">
            <div>
              <div className="eyebrow">Oops</div>
              <h1>Something went wrong</h1>
              <p>The dashboard encountered an unexpected error. Try refreshing the page or selecting a different screen.</p>
            </div>
          </div>
          <div style={{ padding: '32px', color: 'var(--dim)', fontFamily: 'var(--mono)', fontSize: 12 }}>
            <details style={{ cursor: 'pointer', marginTop: 16 }}>
              <summary style={{ marginBottom: 8, userSelect: 'none' }}>Error details</summary>
              <pre style={{ margin: 0, overflow: 'auto', maxHeight: 200, padding: 12, background: 'var(--elev)', borderRadius: 6 }}>
                {this.state.error?.message}
              </pre>
            </details>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
