import { MATERIAL_TONE, materialPatternId } from '../lib/materialTone'

/**
 * Every offcut is drawn in its own material, so the screen looks like the rack.
 * The patterns live in one hidden sprite that the whole page shares. Any inline
 * SVG can use them with fill="url(#mat-aluminum-6061-t6)".
 */

export function MaterialSprite() {
  const tone = MATERIAL_TONE
  return (
    <svg className="material-sprite" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        {(['aluminum-6061-t6', 'aluminum-5052-h32'] as const).map((key, i) => (
          <pattern key={key} id={materialPatternId(key)} width="48" height="48" patternUnits="userSpaceOnUse">
            <rect width="48" height="48" fill={tone[key].base} />
            {/* Brushed metal: soft horizontal streaks, kept faint so the labels stay readable. */}
            {Array.from({ length: 12 }, (_, n) => (
              <line
                key={n}
                x1={(n * 17 + i * 9) % 30}
                x2={((n * 17 + i * 9) % 30) + 14 + ((n * 13) % 20)}
                y1={n * 4 + 2}
                y2={n * 4 + 2}
                stroke={n % 3 ? '#ffffff' : '#98a0a7'}
                strokeOpacity={n % 3 ? 0.5 : 0.28}
                strokeWidth="0.7"
              />
            ))}
          </pattern>
        ))}
        <pattern id={materialPatternId('acrylic')} width="40" height="40" patternUnits="userSpaceOnUse" patternTransform="rotate(-30)">
          <rect width="40" height="40" fill={tone.acrylic.base} />
          <rect x="6" width="9" height="40" fill="#ffffff" fillOpacity="0.4" />
          <rect x="19" width="3" height="40" fill="#ffffff" fillOpacity="0.55" />
        </pattern>
        <pattern id={materialPatternId('polycarbonate')} width="40" height="40" patternUnits="userSpaceOnUse" patternTransform="rotate(-30)">
          <rect width="40" height="40" fill={tone.polycarbonate.base} />
          <rect x="8" width="7" height="40" fill="#ffffff" fillOpacity="0.28" />
          <rect x="22" width="2" height="40" fill="#ffffff" fillOpacity="0.4" />
        </pattern>
        <pattern id={materialPatternId('birch-plywood')} width="60" height="30" patternUnits="userSpaceOnUse">
          <rect width="60" height="30" fill={tone['birch-plywood'].base} />
          <path
            d="M0 4 C 15 1, 30 8, 60 4 M0 12 C 20 16, 40 9, 60 13 M0 21 C 12 18, 35 25, 60 20 M0 28 C 25 26, 40 30, 60 27"
            fill="none"
            stroke="#a9803f"
            strokeOpacity="0.55"
            strokeWidth="0.9"
          />
        </pattern>
        <pattern id={materialPatternId('hdpe')} width="26" height="26" patternUnits="userSpaceOnUse">
          <rect width="26" height="26" fill={tone.hdpe.base} />
          {[
            [3, 5],
            [11, 14],
            [19, 4],
            [22, 20],
            [7, 23],
            [15, 9],
          ].map(([x, y]) => (
            <circle key={`${x}${y}`} cx={x} cy={y} r="0.9" fill="#a3aaa4" fillOpacity="0.6" />
          ))}
        </pattern>
      </defs>
    </svg>
  )
}
