import NumberFlow from '@number-flow/react'
import { useEffect, useState } from 'react'

/** A percentage that rolls to its new value. The plain text beside it is what is read aloud and copied. */
export function RollingPercent({ value, text, testId }: { value: number; text: string; testId?: string }) {
  // Starts from zero, so the first answer rolls up too.
  const [shown, setShown] = useState(0)
  // Matches the text: a piece that is not quite full never reads 100%.
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(value < 1 ? Math.min(value, 0.999) : value))
    return () => cancelAnimationFrame(frame)
  }, [value])
  if (value < 0.0005) return <span data-testid={testId}>{text}</span>
  return (
    <>
      <span className="visually-hidden" data-testid={testId}>
        {text}
      </span>
      <span aria-hidden="true">
        <NumberFlow value={shown} locales="en-US" format={{ style: 'percent', maximumFractionDigits: 1 }} willChange />
      </span>
    </>
  )
}
