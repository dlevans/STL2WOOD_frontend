// Print one part at full size, tiled onto US Letter pages with overlap and match marks.
const PAGE_W = 7.5, PAGE_H = 10          // printable area (0.5" margins)
const OVER = 0.5                          // overlap between tiles

const pathOf = (rings) =>
  rings
    .map(({ outer, holes }) =>
      [outer, ...holes].map((r) => 'M' + r.map(([x, y]) => `${x},${y}`).join('L') + 'Z').join(''))
    .join('')

export function printTemplate(part) {
  // flip y so the part's "up" is up on paper; 1 SVG unit = 1 inch
  const pts = part.shape.flatMap((r) => r.outer)
  const x0 = Math.min(...pts.map((p) => p[0])) - 0.5
  const x1 = Math.max(...pts.map((p) => p[0])) + 0.5
  const y0 = Math.min(...pts.map((p) => p[1])) - 0.5
  const y1 = Math.max(...pts.map((p) => p[1])) + 0.5
  const W = x1 - x0, H = y1 - y0
  const stepX = PAGE_W - OVER, stepY = PAGE_H - OVER
  const cols = Math.max(1, Math.ceil((W - OVER) / stepX))
  const rows = Math.max(1, Math.ceil((H - OVER) / stepY))
  const d = pathOf(part.shape)

  // + marks every 2" (in part coordinates) so neighbouring tiles line up
  let marks = ''
  for (let x = Math.ceil(x0 / 2) * 2; x <= x1; x += 2)
    for (let y = Math.ceil(y0 / 2) * 2; y <= y1; y += 2)
      marks += `M${x - 0.15},${y}H${x + 0.15}M${x},${y - 0.15}V${y + 0.15}`

  let pages = ''
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const vx = x0 + c * stepX
      const vyTop = y1 - r * stepY                  // part coords, top of this tile
      pages += `
      <section class="pg">
        <svg width="${PAGE_W}in" height="${PAGE_H}in" viewBox="${vx} ${-vyTop} ${PAGE_W} ${PAGE_H}">
          <g transform="scale(1 -1)">
            <path d="${marks}" class="mk"/>
            <path d="${d}" class="cut" fill-rule="evenodd"/>
          </g>
          <rect x="${vx}" y="${-vyTop}" width="${OVER}" height="${PAGE_H}" class="ov"/>
          <rect x="${vx}" y="${-vyTop}" width="${PAGE_W}" height="${OVER}" class="ov"/>
        </svg>
        <div class="tag">${part.name} · row ${r + 1}/${rows}, column ${c + 1}/${cols} · trim shaded edges, overlap onto neighbour, match + marks
          <span class="sq"></span> = 1 inch</div>
      </section>`
    }
  }

  const w = window.open('', '_blank')
  w.document.write(`<!DOCTYPE html><html><head><title>${part.name} full-size template</title>
  <style>
    @page { size: letter portrait; margin: 0.5in; }
    body { margin: 0; font: 9pt system-ui, sans-serif; }
    .intro { padding: 12px 16px; }
    .pg { width: ${PAGE_W}in; height: ${PAGE_H}in; position: relative; page-break-after: always; break-after: page; overflow: hidden; }
    .pg svg { display: block; }
    .cut { fill: none; stroke: #000; stroke-width: 0.02; }
    .mk { stroke: #888; stroke-width: 0.01; fill: none; }
    .ov { fill: rgba(0,0,0,0.07); }
    .tag { position: absolute; left: 0.6in; bottom: 0.05in; color: #444; }
    .sq { display: inline-block; width: 1in; height: 1in; border: 1px solid #000; vertical-align: bottom; margin-left: 6px; }
    @media print { .intro { display: none; } }
  </style></head><body>
  <div class="intro"><b>${part.name}</b> — ${part.size[0]}" × ${part.size[1]}", ${rows * cols} pages.
    Print at 100% / "Actual size" (not "Fit to page"). Check the 1-inch square before cutting.
    <button onclick="print()">Print</button></div>
  ${pages}
  </body></html>`)
  w.document.close()
}
