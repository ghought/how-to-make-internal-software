import { Component, type ReactNode } from 'react';
import { href } from '../router';

/** Last-resort screen. Learner progress lives in localStorage, so reloading keeps their work. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    console.error(error);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="app-shell paper">
        <main className="intro" id="main">
          <h1>Something went wrong on this page.</h1>
          <p className="prose">Your progress is saved in this browser. Reloading usually fixes it.</p>
          <div className="row gap wrap">
            <button className="btn primary" onClick={() => window.location.reload()}>
              Reload
            </button>
            <a className="btn" href={href('/')}>
              Go to the course home
            </a>
          </div>
          <p className="small muted">{this.state.error.message}</p>
        </main>
      </div>
    );
  }
}
