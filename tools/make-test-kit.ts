/**
 * Builds docs/test-kit.html, the real-size paper kit for trying ScrapMatch
 * with a teammate. The answers come from the same engine the app uses.
 * Run: node tools/make-test-kit.ts   Then print the page at 100%.
 */
import { writeFileSync } from 'node:fs'
import { findMatches } from '../src/domain/match.ts'
import type { PartRequest, Stock } from '../src/domain/types.ts'

type Row = [id: string, bin: string, w: number, h: number]
interface TestSet { part: [string, number, number]; pieces: Row[] }

const one: TestSet = { part: ['Part 1', 180, 80], pieces: [['P-1', 'B2', 100, 200], ['P-2', 'A1', 250, 150], ['P-3', 'C4', 89, 210]] }
const two: TestSet = { part: ['Part 2', 150, 60], pieces: [['Q-1', 'D1', 69, 200], ['Q-2', 'B3', 200, 110], ['Q-3', 'A4', 72, 165]] }

const answers = (set: TestSet) => {
  const request: PartRequest = {
    partName: set.part[0], materialKey: 'acrylic', thicknessUm: 1000, widthUm: set.part[1] * 1000, heightUm: set.part[2] * 1000, quantity: 1, gapUm: 0, marginUm: 5000, allowRotation: true,
  }
  const stock: Stock[] = set.pieces.map(([displayId, bin, w, h]) => ({
    id: displayId, displayId, bin, materialKey: 'acrylic', thicknessUm: 1000, widthUm: w * 1000, heightUm: h * 1000, status: 'available', createdAt: 0, changedAt: 0, revision: 1,
  }))
  const { matches, rejections } = findMatches(stock, request)
  const lines = matches.map((m, i) => `<li><b>${m.stock.displayId} in ${m.stock.bin}</b>: fits ${m.orientation === 90 ? 'turned' : 'as entered'}${i === 0 ? ', <b>best answer</b>, the smallest that fits' : ', but a smaller piece also fits'}.</li>`)
  for (const r of rejections) {
    if (r.reason === 'size') lines.push(`<li><b>${r.stock.displayId} in ${r.stock.bin}</b>: does not fit. ${(r.closest.shortWidthUm + r.closest.shortHeightUm) / 1000} mm too small once 5 mm is kept clear.</li>`)
  }
  return `<ul>${lines.join('')}</ul>`
}

const cut = (w: number, h: number, kind: 'part' | 'scrap', title: string, note: string) =>
  `<div class="cut ${kind}" style="width:${w}mm;height:${h}mm" data-w="${w}" data-h="${h}"><b>${title}</b><span>${note}</span></div>`
const scrap = ([id, bin, w, h]: Row) => cut(w, h, 'scrap', `${id}, bin ${bin}`, 'Paper stand-in for scrap')
const part = ([name, w, h]: TestSet['part']) => cut(w, h, 'part', name, 'Keep 5 mm clear on every side')
const blank = (label: string) => `<tr><th>${label}</th><td></td><td></td></tr>`

const html = `<!doctype html><html lang="en"><meta charset="utf-8"><title>ScrapMatch test kit</title><style>
@page{size:216mm 279mm;margin:0}@page wide{size:279mm 216mm;margin:0}
*{box-sizing:border-box}body{margin:0;font:11.5pt/1.4 system-ui,"Segoe UI",Arial,sans-serif;color:#172527}
section{width:216mm;height:278.5mm;padding:12mm 14mm;break-after:page;overflow:hidden;position:relative}
section.wide{page:wide;width:279mm;height:215.5mm}section.sheet{padding:7mm;display:flex;flex-wrap:wrap;gap:4mm;align-content:flex-start;justify-content:center}
h1{font-size:22pt;margin:0 0 2mm;letter-spacing:-.02em}h2{font-size:14pt;margin:5mm 0 1mm}p{margin:0 0 2mm}ol,ul{margin:0 0 2mm;padding-left:6mm}li{margin-bottom:1mm}
.cut{border:.3mm solid #172527;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;font-size:12pt}.cut span{font-size:10pt}
.part{border-color:#00695c;background:#e3f0ed}.ruler{width:100mm;height:8mm;border:.3mm solid #172527;border-top:0;display:flex;align-items:center;justify-content:center;font-size:10pt}
table{border-collapse:collapse;width:100%}th,td{border:.25mm solid #7c8a8b;padding:1.6mm 2mm;text-align:left;height:9.5mm;font-size:10.5pt}th{width:34%}thead th{width:33%;background:#f5f6f4}
</style>
<section><h1>ScrapMatch test kit</h1><p>Find out if the app helps someone, and write down what really happens. About 10 minutes per person.</p>
<h2>Print it right</h2><p>Print at <b>100%</b> or <b>Actual size</b>, never "Fit to page". Then measure this line. It must be 100 mm.</p><div class="ruler">100 mm</div>
<h2>Set up</h2><ol><li>Cut out the parts and the scrap pieces on the outside of the lines.</li><li>Put set 1 (P pieces) in or near spots labeled with their bins. Keep set 2 (Q pieces) hidden.</li><li>Add the three Q pieces to ScrapMatch yourself: measure each one, and use any one material and thickness for all of them.</li></ol>
<h2>Round 1, without the app</h2><p>Hand over Part 1 and a ruler, and start a timer. Ask: "Find the smallest piece this part can be cut from, keeping 5 mm clear on every side. Which bin is it in?" Smallest means least area. Do not help or hint.</p>
<h2>Round 2, with the app</h2><p>Put set 2 out by its bins. Hand over Part 2 (150 × 60 mm) and the app, and start the timer. Ask the same question. Do not say that the part can be turned.</p>
<h2>What happened</h2><table><thead><tr><th></th><th>Round 1, no app</th><th>Round 2, app</th></tr></thead>${['First piece picked', 'Did it really fit?', 'Was it the smallest that fits?', 'Seconds to find it', 'Did they think to turn it?', 'What confused them'].map(blank).join('')}</table>
<p style="margin-top:3mm">Round 2 may be faster just from practice. With several people, let half of them use the app first. One person is a story, not proof. Ask before you use anyone's name or words.</p></section>
<section class="sheet">${scrap(one.pieces[0])}${scrap(one.pieces[2])}</section>
<section class="sheet wide">${scrap(one.pieces[1])}</section>
<section class="sheet">${part(one.part)}${part(two.part)}${scrap(two.pieces[1])}</section>
<section class="sheet">${scrap(two.pieces[2])}${scrap(two.pieces[0])}</section>
<section style="break-after:auto"><h1>Answers</h1><p>Keep this page hidden until both rounds are done.</p><h2>Set 1, Part 1 (180 × 80 mm)</h2>${answers(one)}<h2>Set 2, Part 2 (150 × 60 mm)</h2>${answers(two)}
<h2>Sizes</h2><ul>${[...one.pieces, ...two.pieces].map(([id, , w, h]) => `<li>${id}: ${w} × ${h} mm</li>`).join('')}</ul></section></html>`
writeFileSync(new URL('../docs/test-kit.html', import.meta.url), html)
