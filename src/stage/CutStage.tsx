import { lazy, Suspense } from 'react'
import { Safety } from '../components/Safety'
import type { Stage3DProps } from './Stage3D'

/**
 * three.js is only downloaded when a 3D view is actually shown. That can fail on a weak
 * connection, or when a new version went online while this page was open.
 */
const Stage3D = lazy(() => import('./Stage3D'))

export function CutStage(props: Stage3DProps) {
  return (
    <Safety fallback={<div className="stage-loading stage-failed" role="status">The 3D view could not load. Everything else still works. To try again, refresh the page.</div>}>
      <Suspense fallback={<div className="stage-loading">Loading the 3D rack</div>}>
        <Stage3D {...props} />
      </Suspense>
    </Safety>
  )
}
