import React, { useEffect, useRef } from 'react'
import { GROUPS } from './Viewer3D.jsx'

const pathOf = (rings) =>
  rings
    .map(({ outer, holes }) =>
      [outer, ...holes].map((r) => 'M' + r.map(([x, y]) => `${x},${y}`).join('L') + 'Z').join(''))
    .join('')

function Sheet({ idx, parts, size, selected, onSelect, fileUrl, pdfs }) {
  const [W, H] = size
  const ref = useRef(null)
  const hasSel = parts.some((p) => p.name === selected)
  useEffect(() => {
    if (hasSel && ref.current) ref.current.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [hasSel])
  return (
    <figure className={'sheet' + (hasSel ? ' has-sel' : '')} ref={ref}>
      <figcaption>
        <b>Sheet {idx}</b> <span className="muted">· {parts.length} parts ·{' '}
          {pdfs.map((f, i) => (
            <React.Fragment key={f}>
              <a href={fileUrl(f)} target="_blank">PDF{pdfs.length > 1 ? ` ${i + 1}` : ''}</a>{' · '}
            </React.Fragment>
          ))}
          <a href={fileUrl(`sheet-${idx}.dxf`)}>DXF</a></span>
      </figcaption>
      <svg viewBox={`-1 -1 ${W + 2} ${H + 2}`}>
        <g transform={`translate(0 ${H}) scale(1 -1)`}>
          <rect x="0" y="0" width={W} height={H} className="board" />
          {parts.map((p) => (
            <path key={p.name} d={pathOf(p.laid)} fillRule="evenodd"
              className={'cut' + (p.name === selected ? ' sel' : '')}
              style={{ '--c': (GROUPS[p.group] || GROUPS.stations).color }}
              onClick={() => onSelect(p.name === selected ? null : p.name)}>
              <title>{p.name}</title>
            </path>
          ))}
        </g>
        {parts.map((p) => {
          const pts = p.laid[0].outer
          const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1])
          const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys)
          const s = Math.max(0.8, Math.min(4, Math.min(w, h) / 4, w / Math.max(p.name.length, 2)))
          return (
            <text key={p.name} x={(Math.min(...xs) + Math.max(...xs)) / 2} y={H - (Math.min(...ys) + Math.max(...ys)) / 2}
              fontSize={s} textAnchor="middle" dominantBaseline="middle" className="lbl">{p.name}</text>
          )
        })}
      </svg>
    </figure>
  )
}

export default function Sheets({ data, selected, onSelect, fileUrl, files }) {
  const bySheet = {}
  for (const p of data.parts) (bySheet[p.sheet] ||= []).push(p)
  return (
    <div className="sheets">
      {Object.keys(bySheet).map(Number).sort((a, b) => a - b).map((i) => (
        <Sheet key={i} idx={i} parts={bySheet[i]} size={data.sheet} selected={selected} onSelect={onSelect}
          fileUrl={fileUrl} pdfs={files.filter((f) => f.startsWith(`sheet-${i}-part-`))} />
      ))}
    </div>
  )
}
