import { Printer } from 'lucide-react'
import qrcode from 'qrcode-generator'
import { useEffect, useMemo, useState } from 'react'
import { labelHash, onlyThisComputer, onlyThisWifi } from '../domain/label'
import { materialLabel } from '../domain/materials'
import type { Stock } from '../domain/types'
import { formatSize, formatThickness } from '../domain/inches'
import { useUnit } from '../lib/unit'

/** Prints one label per piece, two across on Letter or A4 paper. */
export function LabelsPanel({ stock }: { stock: Stock[] }) {
  const [printing, setPrinting] = useState(false)
  const unit = useUnit()
  const base = window.location.href.split('#')[0]
  const sorted = [...stock].sort((a, b) => a.displayId.localeCompare(b.displayId, 'en', { numeric: true }))
  const local = onlyThisComputer(window.location.hostname)
  const wifi = onlyThisWifi(window.location.hostname)

  // The labels are only drawn while printing, so a big inventory stays fast.
  // Some phone browsers never say that printing ended, so the button keeps working either way.
  useEffect(() => {
    if (!printing) return
    const done = () => setPrinting(false)
    window.addEventListener('afterprint', done)
    window.print()
    return () => window.removeEventListener('afterprint', done)
  }, [printing])

  return (
    <section className="panel move" aria-labelledby="labels-title">
      <div>
        <h2 id="labels-title">Labels for the rack</h2>
        <p className="quiet">
          Each label shows the ID, size and location. Scanning its QR code shows the same details on {wifi ? 'a' : 'any'} phone, with no
          account. Print a new label if you change a piece. Labels print in {unit === 'in' ? 'inches' : 'millimeters'}, like the
          rest of the screen.
        </p>
        {local && (
          <p className="labels-local">
            You are using ScrapMatch on this computer only, so phones can't open these codes. Save this list to a file,
            combine it in the online version, and print the labels there.
          </p>
        )}
        {wifi && (
          <p className="labels-local">
            These codes only work on this Wi-Fi, while ScrapMatch is running on the computer that started it. For labels that keep
            working, save this list to a file, combine it in the online version, and print them there.
          </p>
        )}
      </div>
      <button type="button" className="button" disabled={stock.length === 0} onClick={() => (printing ? window.print() : setPrinting(true))}>
        <Printer size={18} aria-hidden="true" /> Print {stock.length === 1 ? '1 label' : `${stock.length} labels`}
      </button>
      {printing && (
        <div className="labels" aria-hidden="true">
          {sorted.map((s) => (
            <div className="label" key={s.id}>
              <QrCode text={`${base}#${labelHash(s)}`} />
              <div>
                <p className={`label-id ${s.displayId.length > 9 ? 'label-id-long' : ''}`}>{s.displayId}</p>
                <p className="label-size">{s.sizeFrom && 'About '}{formatSize(s.widthUm, s.heightUm, unit)} {unit}</p>
                <p>{materialLabel(s.materialKey)}</p>
                <p>{formatThickness(s.thicknessUm, unit)} thick</p>
                <p>{s.bin}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

/** One SVG path with a square for every dark module, plus the quiet border scanners need. */
function QrCode({ text }: { text: string }) {
  const { path, size } = useMemo(() => {
    const code = qrcode(0, 'M')
    code.addData(text, 'Byte')
    code.make()
    const n = code.getModuleCount()
    let d = ''
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (code.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`
    return { path: d, size: n + 8 }
  }, [text])
  return (
    <svg className="qr" viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges">
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  )
}
