import { lazy, Suspense } from 'react'
import type { Stage3DProps } from './Stage3D'

/** three.js is only downloaded when a 3D view is actually shown. */
const Stage3D = lazy(() => import('./Stage3D'))

export function CutStage(props: Stage3DProps) {
  return (
    <Suspense fallback={<div className="stage-loading">Loading the 3D rack</div>}>
      <Stage3D {...props} />
    </Suspense>
  )
}
