import { Component, type ReactNode } from 'react'

/** Keeps a problem in one part of the page from blanking all of it. */
export class Safety extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

/** The last resort, when the whole page cannot be shown. */
export function PageProblem() {
  return (
    <main className="page">
      <div className="panel empty" role="alert">
        <h1>Something went wrong</h1>
        <p>ScrapMatch had a problem and could not show this page. Refreshing usually fixes it. Your saved pieces should still be there, but anything you were typing may need to be typed again.</p>
        <button type="button" className="button primary" onClick={() => window.location.reload()}>
          Refresh the page
        </button>
      </div>
    </main>
  )
}
