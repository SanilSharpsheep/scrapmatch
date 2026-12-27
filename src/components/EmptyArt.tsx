import type { MaterialKey } from '../domain/types'
import { materialPatternId } from '../lib/materialTone'

const fill = (key: MaterialKey) => `url(#${materialPatternId(key)})`

/** A picture for a page with nothing on it yet. Decoration only, so it is hidden from screen readers. */
export function EmptyArt({ kind }: { kind: 'rack' | 'cut' }) {
  return (
    <svg className="empty-art" viewBox="0 0 320 170" width="320" height="170" aria-hidden="true" focusable="false">
      {kind === 'rack' ? (
        <>
          <rect x="24" y="52" width="112" height="84" className="art-ghost" />
          <rect x="156" y="20" width="56" height="116" fill={fill('aluminum-6061-t6')} className="art-piece" />
          <rect x="232" y="78" width="66" height="58" className="art-ghost" />
          <path d="M80 82v24M68 94h24M265 95v24M253 107h24" className="art-plus" />
          <rect x="8" y="142" width="304" height="10" className="art-rail" />
          {[36, 164, 244].map((x) => (
            <rect key={x} x={x} y="138" width="34" height="18" className="art-plate" />
          ))}
        </>
      ) : (
        <>
          <rect x="20" y="24" width="150" height="122" fill={fill('aluminum-6061-t6')} className="art-piece" />
          <rect x="34" y="38" width="86" height="66" className="art-hole" />
          <path d="M184 72h36m-10-9 10 9-10 9" className="art-arrow" />
          <rect x="232" y="39" width="76" height="66" className="art-part" />
          <path d="m255 72 11 11 20-22" className="art-check" />
        </>
      )}
    </svg>
  )
}
