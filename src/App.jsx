import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import Viewer3D, { GROUPS } from './Viewer3D.jsx'
import Sheets from './Sheets.jsx'
import { printTemplate } from './print.js'
import { AXES, keptModel, modelTransform, planes as planesFor, ftin, LEN_UNITS, toUnit, fromUnit, numText, fmtLen } from './geometry.js'

const UnitCtx = createContext({ unit: 'in', setUnit: () => {} })

const API = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')

// Sheet materials. Card thicknesses vary by brand; measure yours and pick Custom if it differs much.
//   label, thickness (in), card stock?, shopping search words, the sheet sizes it is sold in,
//   and the starting settings applied when it is picked (card ones tested on a 1 ft model).
const CARD_SHEETS = ['24x12', '12x12']        // cutter beds, offered with every card stock
const MATERIALS = {
  '1/8': { label: '1/8" plywood', t: 0.118, sheets: ['48x24', '48x48', '60x60', '96x48'],
    start: { station_spacing: 4, rib_spacing: 3, min_width: 0.75, web: 1, slot_clearance: 0.01, skin_inset: 0.0625, splice_len: 6, min_spacing: 0.5 } },
  '1/4': { label: '1/4" plywood', t: 0.219, sheets: ['96x48', '48x24', '48x48', '60x60'],
    start: { station_spacing: 6, rib_spacing: 5, min_width: 1.25, web: 1.5, slot_clearance: 0.02, skin_inset: 0.125, splice_len: 8, min_spacing: 1 } },
  '3/8': { label: '3/8" plywood', t: 0.344, sheets: ['96x48', '48x24', '48x48', '60x60'],
    start: { station_spacing: 12, rib_spacing: 10, min_width: 1.75, web: 2, slot_clearance: 0.02, skin_inset: 0.125, splice_len: 10, min_spacing: 1 } },
  '1/2': { label: '1/2" plywood', t: 0.469, sheets: ['96x48', '48x24', '48x48', '60x60'],
    start: { station_spacing: 16, rib_spacing: 12, min_width: 2.5, web: 2.5, slot_clearance: 0.02, skin_inset: 0.125, splice_len: 12, min_spacing: 1 } },
  '5/8': { label: '5/8" plywood', t: 0.594, sheets: ['96x48', '48x48', '60x60'],
    start: { station_spacing: 18, rib_spacing: 14, min_width: 3, web: 3, slot_clearance: 0.025, skin_inset: 0.125, splice_len: 14, min_spacing: 1.5 } },
  '3/4': { label: '3/4" plywood', t: 0.719, sheets: ['96x48', '48x48', '60x60'],
    start: { station_spacing: 18, rib_spacing: 14, min_width: 3.5, web: 3, slot_clearance: 0.025, skin_inset: 0.125, splice_len: 16, min_spacing: 1.5 } },
  poster: { label: 'Poster board, heavy', t: 0.020, card: true, shop: 'heavy weight poster board', sheets: ['28x22', '22x14', '14x11'],
    start: { station_spacing: 1, rib_spacing: 0.75, min_width: 0.3, web: 0.4, slot_clearance: 0.005, skin_inset: 0.03, splice_len: 2, min_spacing: 0.25 } },
  'poster-std': { label: 'Poster board, regular', t: 0.010, card: true, shop: 'poster board', sheets: ['28x22', '22x14', '14x11'],
    start: { station_spacing: 1, rib_spacing: 0.75, min_width: 0.3, web: 0.4, slot_clearance: 0.003, skin_inset: 0.03, splice_len: 2, min_spacing: 0.25 } },
  chip: { label: 'Chipboard / mat board', t: 0.055, card: true, shop: 'chipboard sheets', sheets: ['28x22', '40x32', '17x11', '11x8.5'],
    start: { station_spacing: 1.25, rib_spacing: 1, min_width: 0.35, web: 0.5, slot_clearance: 0.005, skin_inset: 0.03, splice_len: 2, min_spacing: 0.3 } },
  corrugated: { label: 'Corrugated cardboard', t: 0.15, card: true, shop: 'corrugated cardboard sheets', sheets: ['36x24', '48x40', '24x18'],
    start: { station_spacing: 2, rib_spacing: 1.5, min_width: 0.6, web: 0.75, slot_clearance: 0.01, skin_inset: 0.03, splice_len: 3, min_spacing: 0.4 } },
  'foam-316': { label: 'Foam board, 3/16"', t: 0.1875, card: true, shop: '3/16 in. foam board', sheets: ['30x20', '40x32', '20x16', '14x11'],
    start: { station_spacing: 1.5, rib_spacing: 1.25, min_width: 0.4, web: 0.6, slot_clearance: 0.01, skin_inset: 0.03, splice_len: 3, min_spacing: 0.4 } },
  'foam-12': { label: 'Foam board, 1/2"', t: 0.5, card: true, shop: '1/2 in. foam board', sheets: ['40x32', '30x20', '60x40'],
    start: { station_spacing: 3, rib_spacing: 2.5, min_width: 1, web: 1, slot_clearance: 0.015, skin_inset: 0.0625, splice_len: 6, min_spacing: 1 } },
}
const SHEETS = { '96x48': [96, 48, '4 × 8 ft (2440 × 1220 mm)'], '60x60': [60, 60, '5 × 5 ft Baltic birch'],
  '48x48': [48, 48, '4 × 4 ft'], '48x24': [48, 24, '2 × 4 ft project panel'],
  '60x40': [60, 40, '40 × 60"'], '48x40': [48, 40, '40 × 48"'], '40x32': [40, 32, '32 × 40"'], '36x24': [36, 24, '24 × 36"'],
  '30x20': [30, 20, '20 × 30"'], '28x22': [28, 22, '22 × 28" (standard poster board)'], '24x18': [24, 18, '18 × 24"'],
  '22x14': [22, 14, '14 × 22" (half sheet)'], '20x16': [20, 16, '16 × 20"'], '17x11': [17, 11, '11 × 17"'],
  '14x11': [14, 11, '11 × 14"'], '11x8.5': [11, 8.5, '8.5 × 11" (letter)'],
  '24x12': [24, 12, '12 × 24" laser / cutter bed'], '12x12': [12, 12, '12 × 12" cutting mat'], custom: [null, null, 'Custom'] }
const sheetIn = (k) => `${SHEETS[k][1]} × ${SHEETS[k][0]}"`
// menu text: what it is, how thick, what size it comes in
const PLY = [...Object.entries(MATERIALS).map(([k, m]) => [k,
  `${m.label} · ${m.card ? m.t.toFixed(3).replace(/^0/, '') + '" thick · ' : ''}${m.card ? sheetIn(m.sheets[0]) + ' sheets' : '4 × 8 ft sheets'}`]),
  ['custom', 'Custom thickness']]
const isCard = (st) => !!MATERIALS[st.plywood]?.card || (st.plywood === 'custom' && +st.thickness < 0.1)
const thickOf = (st) => (st.plywood === 'custom' ? +st.thickness : MATERIALS[st.plywood]?.t ?? 0.469)
const matName = (st) => (st.plywood === 'custom' ? `${(+st.thickness).toFixed(3)}" sheet`
  : MATERIALS[st.plywood].card ? MATERIALS[st.plywood].label.toLowerCase() : `${st.plywood}" plywood`)
// closest station/rib spacing the engine takes (pipeline.min_spacing)
const minSpacing = (st) => (MATERIALS[st.plywood] && !MATERIALS[st.plywood].card ? 2 : Math.max(0.5, 4 * thickOf(st)))
// sheet sizes to offer for a material: its own first, then (for card) cutter beds; the current one is always kept
const sheetsFor = (st) => {
  const m = MATERIALS[st.plywood]
  const ks = m ? [...m.sheets, ...(m.card ? CARD_SHEETS : [])] : Object.keys(SHEETS).filter((k) => k !== 'custom')
  return [...new Set([...ks, ...(st.sheet in SHEETS && st.sheet !== 'custom' ? [st.sheet] : []), 'custom'])]
}
// picking a material: its starting settings, and its usual sheet if the current one isn't sold in it
const applyMaterial = (o, v) => {
  const m = MATERIALS[v]
  const n = { ...o, plywood: v }
  if (!m) return n
  Object.assign(n, m.start)
  const card = !!m.card
  Object.assign(n, card ? { margin: 0.25, gap: 0.125 } : { margin: 0.5, gap: 0.5 })
  if (!m.sheets.includes(o.sheet) && !(card && CARD_SHEETS.includes(o.sheet))) {
    const k = m.sheets[0]
    Object.assign(n, { sheet: k, sheet_w: SHEETS[k][0], sheet_h: SHEETS[k][1] })
  }
  return n
}

const DEFAULTS = {
  up: '+z', forward: '+y', units: 'mm',
  scale_mode: 'dimension', dimension: 'length', target_in: 120, factor: 1,
  plywood: '1/2', thickness: '', slot_clearance: 0.02,
  station_spacing: 16, rib_spacing: 12, center_rib: true, fins: true, adaptive: false, min_spacing: 1,
  skin_inset: 0.125, holes: true, web: 2.5, min_width: 2.5, fill_voids: false,
  sheet: '96x48', sheet_w: 96, sheet_h: 48, margin: 0.5, gap: 0.5, splice_len: 12, strip_h: 25,
  removed_objects: [],   // separate bodies in the file to leave out (ids from model.objects)
  removed: [],   // [x, y] points seen from above (frame inches); the sections holding them are cut away
}

const inCell = (c, [x, y]) => x > c.x0 && x < c.x1 && y > c.y0 && y < c.y1
const sameRemoved = (a = [], b = []) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort())

function UnitPick() {
  const { unit, setUnit } = useContext(UnitCtx)
  return (
    <select className="unit" value={unit} title="Change units" onChange={(e) => setUnit(e.target.value)}>
      {Object.keys(LEN_UNITS).map((u) => <option key={u} value={u}>{u}</option>)}
    </select>
  )
}

// A number box. With `len`, the value is a length stored in inches but shown and typed
// in the page's current unit; the unit after the box is a picker that changes it everywhere.
function Num({ label, value, onChange, step = 'any', min, suffix, help, len }) {
  const { unit } = useContext(UnitCtx)
  const [text, setText] = useState(null)        // what's being typed, while focused
  const shown = len ? (text ?? numText(value, unit)) : value
  return (
    <label className="field">
      <span>{label}</span>
      <div className="inp">
        <input type="number" value={shown} step={len ? 'any' : step} min={len ? undefined : min}
          onFocus={() => len && setText(numText(value, unit))}
          onBlur={() => setText(null)}
          onChange={(e) => {
            if (!len) return onChange(e.target.value)
            setText(e.target.value)
            const v = parseFloat(e.target.value)
            if (isFinite(v)) onChange(String(fromUnit(v, unit)))
          }} />
        {len ? <UnitPick /> : suffix && <em>{suffix}</em>}
      </div>
      {help && <small>{help}</small>}
    </label>
  )
}

function Sel({ label, value, onChange, options, help }) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
      {help && <small>{help}</small>}
    </label>
  )
}

// Rules of thumb for first-try settings, by overall length (inches)
const SIZE_GUIDE = [
  { max: 12, size: 'up to 1 ft (miniature)', st: '3/4–1"', rib: '1/2–3/4"', ply: 'heavy poster board', use: { station_spacing: 1, rib_spacing: 0.75, plywood: 'poster', min_width: 0.3, web: 0.4, slot_clearance: 0.005, skin_inset: 0.03, sheet: '28x22', sheet_w: 28, sheet_h: 22, margin: 0.25, gap: 0.125, splice_len: 2 }, note: 'card' },
  { max: 24, size: 'up to 2 ft', st: '2"', rib: '1.5"', ply: '3/16" foam board or chipboard', use: { station_spacing: 2, rib_spacing: 1.5, plywood: 'foam-316', min_width: 0.6, web: 0.75, slot_clearance: 0.01, skin_inset: 0.03, sheet: '30x20', sheet_w: 30, sheet_h: 20, margin: 0.25, gap: 0.125, splice_len: 4 }, note: 'card' },
  { max: 36, size: '2 ft × 1 ft', st: '3–4"', rib: '2–3"', ply: '1/8"–1/4"', use: { station_spacing: 4, rib_spacing: 3, plywood: '1/4', min_width: 1.25 } },
  { max: 72, size: '4 ft × 2 ft', st: '6"', rib: '4–5"', ply: '1/4"', use: { station_spacing: 6, rib_spacing: 5, plywood: '1/4', min_width: 1.25 } },
  { max: 132, size: '8 ft × 4 ft', st: '10–12"', rib: '8–10"', ply: '3/8"–1/2"', use: { station_spacing: 12, rib_spacing: 10, plywood: '3/8', min_width: 1.75 } },
  { max: 216, size: '12–15 ft × 5–6 ft', st: '16"', rib: '12"', ply: '1/2"', use: { station_spacing: 16, rib_spacing: 12, plywood: '1/2', min_width: 2.5 }, note: 'landspeeder' },
  { max: Infinity, size: '20 ft and up', st: '16–20"', rib: '12–16"', ply: '1/2"–3/4"', use: { station_spacing: 18, rib_spacing: 14, plywood: '1/2', min_width: 2.5 }, note: 'X-Wing' },
]
const SKIN_GUIDE = [
  ['Fabric, thin styrene, 1/8" hardboard', '8–10"'],
  ['1/4" foam board, 1/8" bending plywood', '12–14"'],
  ['1/4" plywood, thick sheet plastic', '16–20"'],
]

function Guide({ length, onUse }) {
  const row = length ? SIZE_GUIDE.findIndex((r) => length <= r.max) : -1
  return (
    <details className="guide">
      <summary>Spacing guide: what settings to start with</summary>
      <p className="small">A good first try is about <b>8 stations along the length</b> and <b>4–6 ribs across</b>.
        {row >= 0 && <> Your model is {ftin(length)} at its longest, so start with the highlighted row.</>}</p>
      <table>
        <thead><tr><th>Size (long × wide)</th><th>Stations every</th><th>Ribs every</th><th>Plywood</th><th /></tr></thead>
        <tbody>
          {SIZE_GUIDE.map((r, i) => (
            <tr key={i} className={i === row ? 'hit' : ''}>
              <td>{r.size}{r.note && <span className="muted"> ({r.note})</span>}</td><td>{r.st}</td><td>{r.rib}</td><td>{r.ply}</td>
              <td><button className="link" onClick={(e) => { e.preventDefault(); onUse(r.use) }}>Use</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <h4>Don't space wider than your skin can span</h4>
      <p className="small">Past about 16–20" most skins sag between frames, however big the model is.</p>
      <table>
        <thead><tr><th>Skin</th><th>Max spacing</th></tr></thead>
        <tbody>{SKIN_GUIDE.map(([a, b]) => <tr key={a}><td>{a}</td><td>{b}</td></tr>)}</tbody>
      </table>
      <h4>Tips</h4>
      <ul className="small">
        <li><b>Small features set the spacing, not overall size.</b> Engines, pods and fins need at least two stations
          through them, so keep station spacing at or below half the length of the smallest part you care about.
          Ribs are added through engines and pods automatically.</li>
        <li><b>Material by size:</b> poster board up to about 1 ft, foam board or chipboard up to about 2 ft, 1/4" plywood up
          to about 4–5 ft, 3/8"–1/2" up to about 15 ft, 1/2"–3/4" beyond.</li>
        <li><b>Card and foam board:</b> measure the board (calipers, or a stack of 10 sheets) and use Custom if it differs from
          the listed thickness. Keep slot clearance small (0.005" for poster board, 0.01" for foam board) so the slots grip.</li>
        <li><b>Smallest piece:</b> keep "Skip pieces narrower than" at about 5× the plywood (1.25" for 1/4", 2.5" for 1/2");
          for card, about 1/4–3/8" for poster board and 1" for foam board.</li>
        <li><b>Curves need closer stations.</b> If noses, domes or intakes look faceted in the 3D view, drop station spacing by about 25%.</li>
        <li>If something is missing, check the warnings after generating. They say what was left out and why.</li>
      </ul>
    </details>
  )
}

// What to buy: search links for the chosen sheet, and a cost estimate from a price the user enters.
// Neither store has a public price API, so the links open their own search (prices show for the store
// saved in the browser) and the user types the price they see.
function sheetQuery(st) {
  const [a, b] = [+st.sheet_w, +st.sheet_h].sort((x, y) => x - y)
  if (isCard(st)) return `${+a.toFixed(2)} x ${+b.toFixed(2)} ${MATERIALS[st.plywood]?.shop || 'poster board'}`
  const ply = MATERIALS[st.plywood] ? `${st.plywood} in.` : `${(+st.thickness).toFixed(3)} in.`
  const dim = (v) => (v % 12 === 0 ? `${v / 12} ft.` : `${+(+v).toFixed(2)} in.`)
  const kind = a === 60 && b === 60 ? 'baltic birch plywood' : a === 24 && b === 48 ? 'plywood project panel' : 'plywood'
  return `${ply} x ${dim(a)} x ${dim(b)} ${kind}`
}

function Materials({ sum }) {
  const st = sum.settings
  const key = `fg-price:${st.plywood === 'custom' ? (+st.thickness).toFixed(3) : st.plywood}:${st.sheet_w}x${st.sheet_h}`
  const [price, setPrice] = useState(() => localStorage.getItem(key) || '')
  useEffect(() => { setPrice(localStorage.getItem(key) || '') }, [key])
  const q = sheetQuery(st)
  const n = sum.sheets
  const p = parseFloat(price)
  const money = (v) => v.toLocaleString(undefined, { style: 'currency', currency: 'USD' })
  return (
    <div className="card materials">
      <h3>Materials</h3>
      <div className="small"><b>{n}</b> sheet{n > 1 ? 's' : ''} of <b>{q}</b></div>
      <div className="shops">
        {(isCard(st) ? [['Target', `https://www.target.com/s?searchTerm=${encodeURIComponent(q)}`],
          ['Michaels', `https://www.michaels.com/search?q=${encodeURIComponent(q)}`],
          ['Amazon', `https://www.amazon.com/s?k=${encodeURIComponent(q)}`]]
          : [["Lowe's", `https://www.lowes.com/search?searchTerm=${encodeURIComponent(q)}`],
            ['Home Depot', `https://www.homedepot.com/s/${encodeURIComponent(q)}`]]).map(([n, u]) => (
          <a key={n} className="secondary" target="_blank" rel="noopener noreferrer" href={u}>Search {n}</a>))}
      </div>
      <label className="field price">
        <span>Price per sheet you found{isCard(st) ? ' (packs: divide by the count)' : ''}</span>
        <div className="inp"><em>$</em><input type="number" min="0" step="0.01" value={price} placeholder="e.g. 45.98"
          onChange={(e) => { setPrice(e.target.value); localStorage.setItem(key, e.target.value) }} /></div>
      </label>
      {p > 0 && (
        <div className="estimate">
          <div className="bignum">{money(n * p)}</div>
          <div className="muted small">{n} × {money(p)} before tax · about {money(n * p / Math.max(1, sum.plywood_sqft))} per sq ft of parts.
            Consider one spare sheet for mistakes.</div>
        </div>
      )}
      <div className="muted small">Prices are for the store picked on each site; set your store there first. Sheets are whole sheets,
        so the cost covers the offcuts too.</div>
    </div>
  )
}

// Unsupported areas: skin spots too far from any plywood, and a search for settings that reach them
function Coverage({ cov, has, show, setShow, focus, setFocus, sug, onFind, onUse, s }) {
  const { unit } = useContext(UnitCtx)
  if (!cov) return (
    <div className="card"><h3>Unsupported areas</h3>
      <div className="muted small">Regenerate this frame to check for areas with no stations or ribs.</div></div>
  )
  const busy = sug && (sug.status === 'queued' || sug.status === 'running')
  const res = sug?.status === 'done' ? sug.summary : null
  const L = (v) => `${numText(v, unit)} ${unit}`
  const isCur = (c) => Math.abs(+s.station_spacing - c.station_spacing) < 1e-3 && Math.abs(+s.rib_spacing - c.rib_spacing) < 1e-3
    && Math.abs(+s.min_width - c.min_width) < 1e-3
  return (
    <div className={'card' + (show ? ' covcard' : '')}>
      <h3>Unsupported areas</h3>
      {cov.regions.length === 0 ? (
        <div className="small">Every part of the surface is within {L(cov.threshold)} of a station or rib.</div>
      ) : (<>
        <div className="small"><b>{cov.regions.length}</b> area{cov.regions.length > 1 ? 's' : ''} ({cov.unsupported_pct}% of the surface)
          more than {L(cov.threshold)} from any plywood: the skin has nothing to sit on there.</div>
        <label className="row"><input type="checkbox" checked={show} disabled={!has} onChange={(e) => setShow(e.target.checked)} /> Show on the model</label>
        {show && <div className="legend"><i className="ok" /> supported <i className="near" /> getting far <i className="bad" /> unsupported</div>}
        <div className="regions">
          {cov.regions.slice(0, 12).map((r, i) => (
            <button key={i} className={'region' + (focus === r ? ' on' : '')} onClick={() => setFocus(focus === r ? null : r)}>
              <b>{r.label}</b> <span className="muted">· {numText(r.size[0], unit)} × {numText(r.size[1], unit)} × {numText(r.size[2], unit)} {unit}</span>
              <span className="why">{r.why}</span>
            </button>
          ))}
          {cov.regions.length > 12 && <div className="muted small">and {cov.regions.length - 12} smaller…</div>}
        </div>
      </>)}
      <button className="secondary" disabled={busy} onClick={onFind}>{busy ? 'Searching…' : 'Find better settings'}</button>
      {busy && (
        <div className="progress">
          <div className="bar"><i style={{ width: `${Math.round((sug.progress || 0) * 100)}%` }} /></div>
          <span className="muted small">{sug.stage}</span>
        </div>
      )}
      {sug?.status === 'error' && <div className="error small">{sug.error}</div>}
      {res && (
        <div className="sugg">
          <div className="muted small">Tried {res.candidates.length} combinations in {res.seconds}s. Best first; material is a rough total before holes.</div>
          <table>
            <thead><tr><th>Stations / ribs every</th><th>Smallest piece</th><th>Unsup&shy;ported</th><th>Ply&shy;wood</th><th /></tr></thead>
            <tbody>
              {res.candidates.slice(0, 8).concat(res.candidates.slice(8).filter(isCur)).map((c, i) => (
                <tr key={i} className={c.recommended ? 'hit' : isCur(c) ? 'cur' : ''}>
                  <td>{numText(c.station_spacing, unit)} / {L(c.rib_spacing)}<small>{c.stations} stations · {c.ribs} ribs{c.local ? ` (${c.local} local)` : ''}</small></td>
                  <td>{L(c.min_width)}</td>
                  <td>{c.unsupported_pct}%<small>{c.areas} area{c.areas === 1 ? '' : 's'}</small></td>
                  <td>{c.plywood_sqft}<small>sq ft</small></td>
                  <td>{isCur(c) ? <span className="muted small">current</span>
                    : <button className={c.recommended ? 'primary use' : 'link'} onClick={() => onUse(c)}>Use</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="muted small">"Use" regenerates the frame with those settings. Anything still red after that is usually
            too thin or too small for plywood at this size (antennas, cables, fine trim).</div>
        </div>
      )}
    </div>
  )
}

export default function App() {
  const [model, setModel] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [err, setErr] = useState(null)
  const [s, setS] = useState(DEFAULTS)
  const [unit, setUnitState] = useState(() => localStorage.getItem('fg-unit') || 'in')
  const setUnit = (u) => { setUnitState(u); localStorage.setItem('fg-unit', u) }
  const [job, setJob] = useState(null)          // {id, status, progress, stage, summary, error}
  const [data, setData] = useState(null)        // parts.json of the finished job
  const [tab, setTab] = useState('preview')
  const [hidden, setHidden] = useState(() => new Set())
  const [showFrame, setShowFrame] = useState(true)
  const [showSkin, setShowSkin] = useState(true)
  const [skinOpacity, setSkinOpacity] = useState(0.35)
  const [peel, setPeel] = useState(0)
  const [selected, setSelected] = useState(null)
  const [measuring, setMeasuring] = useState(false)
  const [dist, setDist] = useState(null)
  const [clearKey, setClearKey] = useState(0)
  const [removing, setRemoving] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [cov, setCov] = useState(null)            // coverage.bin: one code per hull triangle
  const [showCov, setShowCov] = useState(false)
  const [focus, setFocus] = useState(null)        // an unsupported region to outline
  const [sug, setSug] = useState(null)            // settings-search job
  const [filter, setFilter] = useState('')
  const [drag, setDrag] = useState(false)
  const fileInput = useRef(null)
  const set = (k) => (v) => setS((o) => ({ ...o, [k]: v }))
  const [matNote, setMatNote] = useState(null)   // material just picked: say what its starting settings are

  const [picking, setPicking] = useState(false)  // choosing which separate objects of the file to leave out
  const [litObject, setLitObject] = useState(null)
  const goneObjects = s.removed_objects || []
  const placed = useMemo(() => (model ? modelTransform(keptModel(model, s.removed_objects), s) : null), [model, s])
  // while picking, the whole file stays put so the view doesn't jump with every click
  const pickPlaced = useMemo(() => (model && picking ? modelTransform(model, s) : null), [model, s, picking])
  const planes = useMemo(() => (placed ? planesFor(placed.dims, s) : null), [placed, s])
  const fileUrl = (name) => `${API}/api/jobs/${job?.id}/files/${name}`

  // ---- upload
  async function upload(file) {
    setErr(null); setUploading(true); setPicking(false); setJob(null); setData(null); setTab('preview'); setSug(null); setCov(null); setFocus(null)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const r = await fetch(`${API}/api/models`, { method: 'POST', body: fd })
      const j = await r.json()
      if (!r.ok) throw new Error(j.detail || 'Upload failed')
      // guess orientation: Z up unless Z is clearly the longest axis; forward = longest horizontal axis
      const e = j.extents
      let up = '+z'
      if (e[2] > 1.6 * Math.max(e[0], e[1])) up = e[1] < e[0] ? '+y' : '+x'
      const horiz = ['x', 'y', 'z'].filter((a) => a !== up[1])
      const idx = (a) => 'xyz'.indexOf(a)
      const fwd = horiz.sort((a, b) => e[idx(b)] - e[idx(a)])[0]
      setS((o) => ({ ...o, up, forward: '+' + fwd, removed: [], removed_objects: [] }))
      setModel(j)
    } catch (e) {
      setErr(String(e.message || e))
    } finally {
      setUploading(false)
    }
  }

  // ---- generate + poll
  const apiSettings = (s) => {
    const body = { ...s }
    body.thickness = s.plywood === 'custom' ? +s.thickness : null
    for (const k of ['target_in', 'factor', 'slot_clearance', 'station_spacing', 'rib_spacing', 'skin_inset', 'web',
      'min_width', 'sheet_w', 'sheet_h', 'margin', 'gap', 'splice_len', 'strip_h', 'min_spacing']) body[k] = +s[k]
    delete body.sheet
    return body
  }

  // load a finished frame: parts plus the unsupported-area codes
  async function loadResults(id) {
    const d = await (await fetch(`${API}/api/jobs/${id}/files/parts.json`)).json()
    const cr = await fetch(`${API}/api/jobs/${id}/files/coverage.bin`).catch(() => null)
    setCov(cr && cr.ok ? new Uint8Array(await cr.arrayBuffer()) : null)
    setFocus(null)
    setData(d)
    setTab('3d')
  }

  async function generate(over) {
    const cur = over ? { ...s, ...over } : s
    if (over) setS(cur)
    setErr(null); setData(null); setPicking(false); setSelected(null); setHidden(new Set()); setRemoving(false); setFocus(null)
    const body = apiSettings(cur)
    const r = await fetch(`${API}/api/models/${model.id}/jobs`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      // if a frame is already being made from this page, it is stopped and replaced by this one
      body: JSON.stringify({ settings: body, replace: running ? job.id : null }),
    })
    const j = await r.json()
    if (!r.ok) { setErr(j.detail || 'Could not start'); return }
    setJob({ id: j.job_id, status: 'queued', progress: 0, stage: 'Starting' })
  }

  // ---- settings search: try nearby spacings and see how much each leaves unsupported
  async function findSettings() {
    const r = await fetch(`${API}/api/models/${model.id}/suggest`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ settings: apiSettings(s), replace: sug && (sug.status === 'queued' || sug.status === 'running') ? sug.id : null }),
    })
    const j = await r.json()
    if (!r.ok) { setErr(j.detail || 'Could not start'); return }
    setSug({ id: j.job_id, status: 'queued', progress: 0, stage: 'Starting' })
  }
  useEffect(() => {
    if (!sug || !(sug.status === 'queued' || sug.status === 'running')) return
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`${API}/api/jobs/${sug.id}`)
        const j = await r.json()
        if (!r.ok) throw new Error(j.detail || 'Lost the search')
        setSug(j)
      } catch (e) { setSug((o) => ({ ...o, status: 'error', error: String(e.message || e) })) }
    }, 700)
    return () => clearTimeout(t)
  }, [sug])

  // ---- start over: delete the upload and its results on the server, forget the session, reset the page
  async function startOver() {
    if (model) await fetch(`${API}/api/models/${model.id}`, { method: 'DELETE' }).catch(() => {})
    localStorage.removeItem('fg-session')
    setModel(null); setJob(null); setData(null); setS(DEFAULTS); setTab('preview'); setErr(null)
    setHidden(new Set()); setSelected(null); setMeasuring(false); setRemoving(false); setPicking(false); setDist(null)
    setShowFrame(true); setShowSkin(true); setSkinOpacity(0.35); setPeel(0); setFilter(''); setConfirmReset(false)
    setCov(null); setShowCov(false); setFocus(null); setSug(null)
    if (fileInput.current) fileInput.current.value = ''
  }

  async function stop() {
    if (job) await fetch(`${API}/api/jobs/${job.id}/cancel`, { method: 'POST' }).catch(() => {})
    setJob((o) => o && { ...o, stage: 'Stopping…' })
  }
  async function clearQueue() {
    await fetch(`${API}/api/jobs/cancel-all`, { method: 'POST' }).catch(() => {})
    setJob((o) => o && { ...o, status: 'cancelled', stage: 'Stopped' })
  }

  // remember the model, settings and job so a refresh picks up where it left off
  // Only the tab being looked at saves: all tabs share this one slot, and a forgotten background tab
  // (still showing an old frame) must not overwrite the work in the tab the user is using.
  useEffect(() => {
    const save = () => {
      if (model && document.visibilityState === 'visible')
        localStorage.setItem('fg-session', JSON.stringify({ model: model.id, job: job?.id, s }))
    }
    save()
    document.addEventListener('visibilitychange', save)
    return () => document.removeEventListener('visibilitychange', save)
  }, [model, job?.id, s])
  useEffect(() => {
    let saved
    try { saved = JSON.parse(localStorage.getItem('fg-session')) } catch { return }
    if (!saved?.model) return
    ;(async () => {
      // forget the session only when the server says the model is gone (404); if the server is still
      // starting or briefly unreachable, keep trying for a while instead of losing the user's work
      let r = null
      for (let i = 0; i < 15; i++) {
        r = await fetch(`${API}/api/models/${saved.model}`).catch(() => null)
        if (r && (r.ok || r.status === 404)) break
        await new Promise((ok) => setTimeout(ok, 1000))
      }
      if (r?.status === 404) return localStorage.removeItem('fg-session')
      if (!r?.ok) return setErr('Could not reach the server. Is the backend running? Refresh to try again.')
      setModel(await r.json())
      if (saved.s) setS((o) => ({ ...o, ...saved.s }))
      if (saved.job) {
        const jr = await fetch(`${API}/api/jobs/${saved.job}`)
        if (!jr.ok) return
        const j = await jr.json()
        if (j.status === 'done') {
          await loadResults(j.id)
        }
        if (j.status !== 'cancelled') setJob(j)
      }
    })().catch(() => {})
  }, [])

  // elapsed-time ticker while a job runs
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!job || !(job.status === 'queued' || job.status === 'running')) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [job?.status])

  useEffect(() => {
    if (!job || job.status === 'done' || job.status === 'error' || job.status === 'cancelled') return
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`${API}/api/jobs/${job.id}`)
        const j = await r.json()
        if (!r.ok) throw new Error(j.detail || 'Lost the job')
        setJob(j)
        if (j.status === 'done') {
          await loadResults(job.id)
        }
      } catch (e) {
        setJob((o) => ({ ...o, status: 'error', error: String(e.message || e) }))
      }
    }, 700)
    return () => clearTimeout(t)
  }, [job])

  const running = job && (job.status === 'queued' || job.status === 'running')
  const elapsed = job?.started ? Math.max(0, Math.round(now / 1000 - job.started)) : null
  const sum = job?.summary
  const byGroup = {}
  if (data) for (const p of data.parts) (byGroup[p.group] ||= []).push(p)
  const sel = data?.parts.find((p) => p.name === selected)
  const toggle = (names, hide) => {
    const n = new Set(hidden)
    names.forEach((x) => (hide ? n.add(x) : n.delete(x)))
    setHidden(n)
  }
  const list = (data?.parts || [])
    .filter((p) => !filter || p.name.toLowerCase().includes(filter.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
  const thick = thickOf(s)
  const removed = s.removed || []
  const applied = sum?.settings?.removed || []
  const removalsPending = !!sum && !sameRemoved(removed, applied)
  // Leaving objects out moves and rescales what is left, so sections marked in the old frame no longer fit
  const setGoneObjects = (fn) => setS((o) => {
    const next = fn(o.removed_objects || [])
    return next.length >= model.objects.length ? o : { ...o, removed_objects: next, removed: [] }
  })
  const toggleObject = (id) => setGoneObjects((r) => (r.includes(id) ? r.filter((i) => i !== id) : [...r, id]))
  const toggleCell = (c) => setS((o) => {
    const r = o.removed || []
    return { ...o, removed: r.some((p) => inCell(c, p)) ? r.filter((p) => !inCell(c, p))
      : [...r, [+((c.x0 + c.x1) / 2).toFixed(3), +((c.y0 + c.y1) / 2).toFixed(3)]] }
  })
  const paintCell = (c, on) => setS((o) => {
    const r = o.removed || []
    const has = r.some((p) => inCell(c, p))
    if (on === has) return o
    return { ...o, removed: on ? [...r, [+((c.x0 + c.x1) / 2).toFixed(3), +((c.y0 + c.y1) / 2).toFixed(3)]]
      : r.filter((p) => !inCell(c, p)) }
  })
  const settingsChanged = sum && JSON.stringify(sum.settings && {
    a: sum.settings.station_spacing, b: sum.settings.rib_spacing, c: sum.settings.thickness, d: sum.settings.up, e: sum.settings.forward,
    f: Math.round(sum.dims[1]), g: [...(sum.settings.removed_objects || [])].sort(),
  }) !== JSON.stringify({ a: +s.station_spacing, b: +s.rib_spacing, c: thick, d: s.up, e: s.forward, f: Math.round(placed?.dims[1] || 0), g: [...goneObjects].sort() })

  return (
    <UnitCtx.Provider value={{ unit, setUnit }}>
    <div className="page">
      <header>
        <div>
          <div className="eyebrow">Frame Generator</div>
          <h1>Turn a 3D model into a plywood (or poster board) skeleton</h1>
          <p className="lede">
            Upload a model (STL, OBJ, 3MF, PLY, GLB), scale it to any size, from a desktop miniature in poster board or
            foam board to a full-size plywood sculpture, and get a waffle frame of interlocking stations and ribs: slotted joints, splice plates where parts are too big for a sheet, lightening
            holes, nested cut sheets as full-size PDFs and DXFs, and a 3D preview with the skin on.
          </p>
        </div>
      </header>

      <main>
        <aside className="settings">
          {/* 1. model */}
          <div className="card">
            <h3>1 · Model</h3>
            <div className={'drop' + (drag ? ' over' : '')}
              onClick={() => fileInput.current.click()}
              onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); if (e.dataTransfer.files[0]) upload(e.dataTransfer.files[0]) }}>
              {uploading ? 'Uploading…' : model ? <><b>{model.name}</b><br /><span className="muted small">drop another file to replace</span></>
                : <>Drop a model here or <u>choose a file</u><br /><span className="muted small">STL · OBJ · 3MF · PLY · GLB, up to 512 MB</span></>}
              <input ref={fileInput} type="file" accept=".stl,.obj,.3mf,.ply,.glb,.gltf,.off" hidden
                onChange={(e) => e.target.files[0] && upload(e.target.files[0])} />
            </div>
            {model && (
              <div className="reset">
                {confirmReset ? (<>
                  <span className="small">Delete this model and every frame made from it?</span>
                  <button className="danger" onClick={startOver}>Yes, start over</button>
                  <button className="link" onClick={() => setConfirmReset(false)}>Cancel</button>
                </>) : <button className="secondary" onClick={() => setConfirmReset(true)}>Start over</button>}
              </div>
            )}
            {model && (
              <div className="muted small info">
                {model.faces.toLocaleString()} triangles · {model.watertight ? 'watertight' : 'not watertight (handled, may be slower)'}
                {model.bodies > 1 ? ` · ${model.bodies} separate objects` : ''}
              </div>
            )}
            {model?.objects?.length > 1 && (
              <div className="objects">
                <button className={picking ? 'primary' : 'secondary'}
                  onClick={() => { setPicking(!picking); setLitObject(null); if (!picking) setTab('preview') }}>
                  {picking ? 'Done picking' : 'Remove objects'}</button>
                {goneObjects.length > 0 && (
                  <div className="small">{goneObjects.length} of {model.objects.length} removed ·{' '}
                    <button className="link" onClick={() => setGoneObjects(() => [])}>Restore all</button></div>
                )}
                {picking && (<>
                  <div className="muted small">Click an object in the preview (a display base, a stand) to leave it out of the frame.
                    It turns red; click again to keep it. The size you set applies to what is left.</div>
                  <div className="objlist" onMouseLeave={() => setLitObject(null)}>
                    {model.objects.slice(0, 50).map((o) => (
                      <label key={o.id} className={'row' + (goneObjects.includes(o.id) ? ' gone' : '')} onMouseEnter={() => setLitObject(o.id)}>
                        <input type="checkbox" checked={!goneObjects.includes(o.id)} onChange={() => toggleObject(o.id)} />
                        Object {o.id + 1}
                        <span className="muted">{[0, 1, 2].map((i) => +(o.bounds[1][i] - o.bounds[0][i]).toPrecision(3)).join(' × ')}</span>
                      </label>
                    ))}
                  </div>
                  <div className="muted small">Largest first; sizes are X × Y × Z in the file's own units.
                    {model.objects.length > 50 && ` ${model.objects.length - 50} smaller ones are not listed; click them in the preview.`}</div>
                </>)}
              </div>
            )}
          </div>

          {model && (
            <>
              {/* 2. orientation + size */}
              <div className="card">
                <h3>2 · Orientation & size</h3>
                <div className="two">
                  <Sel label="Up is" value={s.up} onChange={(v) => setS((o) => ({ ...o, up: v, forward: o.forward[1] === v[1] ? AXES.find((a) => a[1] !== v[1]) : o.forward }))}
                    options={AXES.map((a) => [a, a.toUpperCase()])} />
                  <Sel label="Front points to" value={s.forward} onChange={set('forward')}
                    options={AXES.filter((a) => a[1] !== s.up[1]).map((a) => [a, a.toUpperCase()])} />
                </div>
                <div className="seg">
                  <button className={s.scale_mode === 'dimension' ? 'on' : ''} onClick={() => set('scale_mode')('dimension')}>Set a size</button>
                  <button className={s.scale_mode === 'factor' ? 'on' : ''} onClick={() => set('scale_mode')('factor')}>Scale factor</button>
                </div>
                {s.scale_mode === 'dimension' ? (
                  <div className="two">
                    <Sel label="Make the" value={s.dimension} onChange={set('dimension')}
                      options={[['length', 'Length'], ['width', 'Width'], ['height', 'Height']]} />
                    <Num label="this long" value={s.target_in} onChange={set('target_in')} min="1" len
                      help={unit === 'in' || unit === 'ft' ? ftin(+s.target_in || 0) : `${(+s.target_in || 0).toFixed(1)} in`} />
                  </div>
                ) : (
                  <div className="two">
                    <Num label="Scale ×" value={s.factor} onChange={set('factor')} min="0" />
                    <Sel label="File units" value={s.units} onChange={set('units')}
                      options={[['mm', 'mm'], ['cm', 'cm'], ['m', 'm'], ['in', 'inches'], ['ft', 'feet']]} />
                  </div>
                )}
                {placed && (
                  <div className="dims">
                    <div><b>{fmtLen(placed.dims[1], unit)}</b><span>long</span></div>
                    <div><b>{fmtLen(placed.dims[0], unit)}</b><span>wide</span></div>
                    <div><b>{fmtLen(placed.dims[2], unit)}</b><span>tall</span></div>
                  </div>
                )}
              </div>

              {/* 3. frame */}
              <div className="card">
                <h3>3 · Frame</h3>
                <div className="two">
                  <Sel label="Material" value={s.plywood} onChange={(v) => { setS((o) => applyMaterial(o, v)); setMatNote(v) }} options={PLY} />
                  {s.plywood === 'custom'
                    ? <Num label="Actual thickness" value={s.thickness} onChange={set('thickness')} len />
                    : <Num label="Slot clearance" value={s.slot_clearance} onChange={set('slot_clearance')} step="0.005" len
                        help={`slots ${numText(thick + +s.slot_clearance, unit)} ${unit} for ${numText(thick, unit)} ${unit} actual`} />}
                </div>
                  <Sel label="Sheet size" value={s.sheet} onChange={(v) => setS((o) => ({ ...o, sheet: v,
                    ...(SHEETS[v][0] ? { sheet_w: SHEETS[v][0], sheet_h: SHEETS[v][1] } : {}) }))}
                    options={sheetsFor(s).map((k) => [k, SHEETS[k][2]])} />
                  {s.sheet === 'custom' && (
                    <div className="two">
                      <Num label="Sheet width" value={s.sheet_w} onChange={set('sheet_w')} len />
                      <Num label="Sheet height" value={s.sheet_h} onChange={set('sheet_h')} len />
                    </div>
                  )}
                {matNote && MATERIALS[matNote] && s.plywood === matNote && (
                  <div className="note small">Starting settings for {MATERIALS[matNote].label.toLowerCase()}: stations every {numText(MATERIALS[matNote].start.station_spacing, unit)} {unit},
                    ribs every {numText(MATERIALS[matNote].start.rib_spacing, unit)} {unit}, pieces down to {numText(MATERIALS[matNote].start.min_width, unit)} {unit},
                    {' '}{numText(MATERIALS[matNote].start.slot_clearance, unit)} {unit} slot clearance, on {SHEETS[s.sheet]?.[2] || 'custom'} sheets.
                    {MATERIALS[matNote].card ? ' Tuned on a 1 ft model; for bigger ones see the spacing guide below.' : ''}
                    {' '}<button className="link" onClick={() => setMatNote(null)}>OK</button></div>
                )}
                <div className="two">
                  <Num label={s.adaptive ? 'Stations every (widest)' : 'Stations every'} value={s.station_spacing} onChange={set('station_spacing')} min={minSpacing(s)} len
                    help={planes ? `${planes.stations.length} stations, front to back` : ''} />
                  <Num label={s.adaptive ? 'Ribs every (widest)' : 'Ribs every'} value={s.rib_spacing} onChange={set('rib_spacing')} min={minSpacing(s)} len
                    help={planes ? `${planes.ribs.length} ribs, side to side` : ''} />
                </div>
                <label className="row"><input type="checkbox" checked={!!s.adaptive} onChange={(e) => set('adaptive')(e.target.checked)} /> Add stations and ribs where needed</label>
                {s.adaptive && (() => {
                  const floor = Math.round((2 * thick + 0.005) * 100) / 100
                  return (
                    <div className="adaptive">
                      <Num label="Closest spacing" value={s.min_spacing} onChange={set('min_spacing')} len
                        help={+s.min_spacing < floor
                          ? `${numText(floor, unit)} ${unit} is the closest ${s.plywood === 'custom' ? 'this sheet' : matName(s)} allows (twice its thickness), so that is used`
                          : +s.min_spacing >= Math.max(+s.station_spacing, +s.rib_spacing) / 2
                            ? <b className="bad">should be well under the station/rib spacing above (e.g. {numText(Math.max(floor, Math.max(+s.station_spacing, +s.rib_spacing) / 4), unit)} {unit})</b>
                            : 'the tightest local spacing allowed'} />
                      <small className="muted">Like slicer supports: the frame starts at the spacing above, then adds short local stations and
                        ribs, halving the spacing each round down to the closest spacing, only where the skin would have nothing to sit on
                        (arms, fins, struts). Local parts may also be smaller than "Skip pieces narrower than".</small>
                    </div>
                  )
                })()}
                <label className="row"><input type="checkbox" checked={s.center_rib} onChange={(e) => set('center_rib')(e.target.checked)} /> Keel rib on the centreline</label>
                <label className="row" title="Thin slabs at an angle (engine pylons, fins, struts) are cut as one flat part in their own plane, with tabs that slot into the stations where they meet the model."><input type="checkbox" checked={s.fins !== false} onChange={(e) => set('fins')(e.target.checked)} /> Pylons &amp; fins as flat parts</label>
                <label className="row"><input type="checkbox" checked={s.holes} onChange={(e) => set('holes')(e.target.checked)} /> Lightening holes</label>
                {removed.length > 0 && (
                  <div className="note small">{removed.length} section{removed.length > 1 ? 's' : ''} removed (set in the 3D frame view) ·{' '}
                    <button className="link" onClick={() => set('removed')([])}>Restore all</button></div>
                )}

                <Guide length={placed ? Math.max(...placed.dims) : 0} onUse={(u) => setS((o) => ({ ...(u.plywood !== o.plywood ? applyMaterial(o, u.plywood) : o), ...u }))} />

                <details>
                  <summary>More settings</summary>
                  <div className="two">
                    <Num label="Skin allowance" value={s.skin_inset} onChange={set('skin_inset')} step="0.0625" len
                      help="frame sits this far inside the surface" />
                    <Num label="Web around holes" value={s.web} onChange={set('web')} step="0.25" len />
                  </div>
                  <div className="two">
                    <Num label="Gap between parts" value={s.gap} onChange={set('gap')} step="0.0625" len help="cutter + clearance" />
                    <Num label="Sheet margin" value={s.margin} onChange={set('margin')} step="0.125" len />
                  </div>
                  <div className="two">
                    <Num label="Splice plate length" value={s.splice_len} onChange={set('splice_len')} len />
                    <Num label="Skip pieces narrower than" value={s.min_width} onChange={set('min_width')} step="0.25" len />
                  </div>
                  <Num label="Plotter page height" value={s.strip_h} onChange={set('strip_h')} len
                    help="sheets taller than this print as overlapping strips" />
                  <label className="row"><input type="checkbox" checked={s.fill_voids} onChange={(e) => set('fill_voids')(e.target.checked)} /> Fill hollow insides solid
                    <span className="muted small"> (for hollowed prints and game models)</span></label>
                </details>
              </div>

              <button className="primary big" onClick={() => generate()}>
                {running ? 'Restart with these settings' : data ? 'Regenerate with these settings' : 'Generate frame'}
              </button>
              {running && (
                <div className="progress">
                  <div className="bar"><i style={{ width: `${Math.round((job.progress || 0) * 100)}%` }} /></div>
                  <span className="muted small">{job.stage}{elapsed != null && job.status === 'running' ? ` · ${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}` : ''}</span>
                  <div className="jobbtns">
                    <button className="secondary" onClick={stop}>Stop</button>
                    {job.status === 'queued' && <button className="secondary" onClick={clearQueue}>Clear queue</button>}
                  </div>
                </div>
              )}
              {job?.status === 'cancelled' && <div className="note small">Stopped. Change settings or hit Generate to start again.</div>}
              {settingsChanged && !running && <div className="note small">Settings changed since this frame was made.</div>}
            </>
          )}
          {(err || job?.status === 'error') && <div className="error">{err || job.error}</div>}
        </aside>

        <section className="main">
          {model && (
            <nav className="tabs">
              <button className={tab === 'preview' ? 'on' : ''} onClick={() => setTab('preview')}>Preview</button>
              <button className={tab === '3d' ? 'on' : ''} disabled={!data} onClick={() => setTab('3d')}>3D frame</button>
              <button className={tab === 'sheets' ? 'on' : ''} disabled={!data} onClick={() => setTab('sheets')}>Cut sheets</button>
              <button className={tab === 'files' ? 'on' : ''} disabled={!data} onClick={() => setTab('files')}>Files</button>
            </nav>
          )}
          <div className="stage">
            {!model && (
              <div className="empty">
                <div>
                  <h2>Start by uploading a model</h2>
                  <p className="muted">Small 3D-print files work great. Pick which way is up and how big it should be, choose a
                    plywood thickness and how far apart the stations and ribs go, and generate.</p>
                </div>
              </div>
            )}
            {model && tab === 'preview' && placed && (
              <Viewer3D skinUrl={`${API}/api/models/${model.id}/preview.stl?v=2`} skinMatrix={(pickPlaced || placed).matrix}
                dims={(pickPlaced || placed).dims} planes={picking ? null : planes} skinOpacity={picking ? 1 : 0.85}
                objects={model.objects} goneObjects={goneObjects} pickingObjects={picking} litObject={litObject} onToggleObject={toggleObject}
                up={s.up} forward={s.forward} unit={unit} />
            )}
            {data && tab === '3d' && (
              <Viewer3D skinUrl={fileUrl('hull.stl')} dims={sum.dims} parts={data.parts} thickness={data.thickness}
                hidden={hidden} showFrame={showFrame} showSkin={showSkin} skinOpacity={skinOpacity} peel={peel}
                selected={selected} onSelect={setSelected} measuring={measuring} onMeasure={setDist} clearKey={clearKey}
                cells={data.cells} removing={removing} removed={removed} onToggleCell={toggleCell} onPaintCell={paintCell}
                coverage={cov} coverageThreshold={sum.coverage?.threshold || 0} showCoverage={showCov} focusRegion={focus}
                up={sum.settings?.up} forward={sum.settings?.forward} unit={unit} />
            )}
            {data && tab === 'sheets' && (
              <Sheets data={data} selected={selected} onSelect={setSelected} fileUrl={fileUrl} files={sum.files} />
            )}
            {data && tab === 'files' && (
              <div className="files">
                <h2>Build files</h2>
                <a className="primary dl" href={fileUrl('frame-files.zip')}>Download everything (.zip)</a>
                <ul>
                  <li><a href={fileUrl('parts.csv')}>parts.csv</a> — every part, its sheet, size and location</li>
                  <li><a href={fileUrl('skeleton.stl')}>skeleton.stl</a> — the assembled frame, inches</li>
                  <li><a href={fileUrl('hull.stl')}>hull.stl</a> — the model at full size, same position</li>
                  <li><a href={fileUrl('settings.json')}>settings.json</a> — the settings used</li>
                </ul>
                <h3>Sheets</h3>
                <table>
                  <tbody>
                    {Array.from({ length: data.sheets }, (_, i) => i + 1).map((i) => (
                      <tr key={i}>
                        <td>Sheet {i}</td>
                        <td>{sum.files.filter((f) => f.startsWith(`sheet-${i}-part-`)).map((f) => (
                          <a key={f} href={fileUrl(f)} target="_blank">{f}</a>))}</td>
                        <td><a href={fileUrl(`sheet-${i}.dxf`)}>sheet-{i}.dxf</a></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        {data && (tab === '3d' || tab === 'sheets') && (
          <aside className="right">
            <div className="card stats">
              <h3>Frame</h3>
              <div className="dims">
                <div><b>{sum.parts}</b><span>parts</span></div>
                <div><b>{sum.sheets}</b><span>sheets</span></div>
                <div><b>{sum.plywood_sqft}</b><span>sq ft in parts</span></div>
              </div>
              <div className="muted small">
                {sum.stations} stations · {sum.ribs} ribs · {sum.joints} slot joints · {sum.splices} splice plates ·
                {' '}{sum.utilization}% of the sheets used · made in {sum.seconds}s
              </div>
              {sum.warnings.map((w, i) => <div key={i} className="warn small">{w}</div>)}
            </div>
            <Materials sum={sum} />

            {tab === '3d' && (
              <>
                <div className="card">
                  <h3>View</h3>
                  <label className="row"><input type="checkbox" checked={showFrame} onChange={(e) => setShowFrame(e.target.checked)} /> Plywood frame</label>
                  <label className="row"><input type="checkbox" checked={showSkin} onChange={(e) => setShowSkin(e.target.checked)} /> Skin</label>
                  <label className="slider"><span>Skin opacity</span>
                    <input type="range" min="0.05" max="1" step="0.05" value={skinOpacity} disabled={!showSkin} onChange={(e) => setSkinOpacity(+e.target.value)} /></label>
                  <label className="slider"><span>Peel back skin</span>
                    <input type="range" min="0" max="1" step="0.01" value={peel} disabled={!showSkin} onChange={(e) => setPeel(+e.target.value)} /></label>
                </div>
                <Coverage cov={sum.coverage} has={!!cov} show={showCov} setShow={(v) => { setShowCov(v); if (v) setSkinOpacity((o) => Math.max(o, 0.9)); if (!v) setFocus(null) }}
                  focus={focus} setFocus={(r) => { setFocus(r); if (r) { setShowCov(true); setShowSkin(true); setSkinOpacity((o) => Math.max(o, 0.9)) } }}
                  sug={sug} onFind={findSettings} s={s}
                  onUse={(c) => generate({ station_spacing: c.station_spacing, rib_spacing: c.rib_spacing, min_width: c.min_width })} />
                <div className={'card' + (removing ? ' measurecard' : '')}>
                  <h3>Remove sections</h3>
                  {!data.cells ? <div className="muted small">Regenerate this frame to use delete mode.</div> : (<>
                    <button className={removing ? 'primary' : 'secondary'}
                      onClick={() => { setRemoving(!removing); setMeasuring(false); setSelected(null) }}>
                      {removing ? 'Done picking' : 'Delete mode'}</button>
                    {removing && <div className="muted small">Point at the model: the bay between the stations and ribs under the
                      cursor lights up. Click to mark it red, click again to keep it. Drag to orbit as usual; <b>hold Shift and drag</b> to mark many at once (start the stroke on a red one to keep many). Plates between two removed bays are cut away;
                      plates next to a kept bay stay as its wall.</div>}
                    {(removed.length > 0 || applied.length > 0) && (
                      <div className="small">{removed.length} marked
                        {removalsPending && <> · <span className="muted">not applied yet</span></>}
                        {removed.length > 0 && <> · <button className="link" onClick={() => set('removed')([])}>Clear</button></>}
                      </div>
                    )}
                    {removalsPending && <button className="primary" onClick={() => generate()}>Apply and regenerate</button>}
                  </>)}
                </div>
                <div className={'card' + (measuring ? ' measurecard' : '')}>
                  <h3>Measure</h3>
                  <button className={measuring ? 'primary' : 'secondary'} onClick={() => { setMeasuring(!measuring); setRemoving(false) }}>
                    {measuring ? 'Stop measuring' : 'Measure a distance'}</button>
                  {measuring && (
                    <div className="readout">
                      {dist == null && <span className="muted">Click the first point.</span>}
                      {dist === 0 && <span className="muted">Click the second point.</span>}
                      {dist > 0 && (<>
                        <div className="bignum">{toUnit(dist, unit).toFixed({ in: 2, ft: 3, mm: 0, cm: 1, m: 3 }[unit])} {unit}</div>
                        <div className="muted">{ftin(dist)} · {dist.toFixed(2)}" · {(dist * 25.4).toFixed(0)} mm</div>
                        <button className="link" onClick={() => setClearKey((k) => k + 1)}>Clear</button>
                      </>)}
                    </div>
                  )}
                </div>
              </>
            )}

            <div className="card">
              <h3>Parts</h3>
              {Object.entries(GROUPS).map(([g, info]) => {
                const ps = byGroup[g] || []
                if (!ps.length) return null
                const nShown = ps.filter((p) => !hidden.has(p.name)).length
                return (
                  <label key={g} className="row">
                    <input type="checkbox" checked={nShown === ps.length}
                      ref={(el) => el && (el.indeterminate = nShown > 0 && nShown < ps.length)}
                      onChange={(e) => toggle(ps.map((p) => p.name), !e.target.checked)} />
                    <span className="swatch" style={{ background: info.color }} />
                    {info.label} <span className="muted">({ps.length})</span>
                  </label>
                )
              })}
              <input className="search" placeholder="Find a part (e.g. S3, KB)" value={filter} onChange={(e) => setFilter(e.target.value)} />
              <div className="partlist">
                {list.map((p) => (
                  <div key={p.name} className={'part' + (p.name === selected ? ' sel' : '')}>
                    <input type="checkbox" checked={!hidden.has(p.name)} onChange={(e) => toggle([p.name], !e.target.checked)} />
                    <span className="swatch" style={{ background: (GROUPS[p.group] || GROUPS.stations).color }} />
                    <button className="link" onClick={() => setSelected(p.name === selected ? null : p.name)}>{p.name}</button>
                    <span className="muted small">sheet {p.sheet}</span>
                  </div>
                ))}
              </div>
            </div>

            {sel && (
              <div className="card selcard">
                <h3>{sel.name}</h3>
                <dl>
                  <dt>Type</dt><dd>{sel.kind}</dd>
                  <dt>Size</dt><dd>{numText(sel.size[0], unit)} × {numText(sel.size[1], unit)} {unit}</dd>
                  <dt>Area</dt><dd>{sel.area} sq ft</dd>
                  <dt>Sheet</dt><dd>{sel.sheet} of {data.sheets}</dd>
                </dl>
                <button className="primary" onClick={() => printTemplate(sel)}>Print full-size template</button>
                <button className="link" onClick={() => setSelected(null)}>Clear selection</button>
              </div>
            )}
          </aside>
        )}
      </main>
    </div>
    </UnitCtx.Provider>
  )
}
