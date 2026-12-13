import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import Viewer3D, { GROUPS } from './Viewer3D.jsx'
import Sheets from './Sheets.jsx'
import { printTemplate } from './print.js'
import { AXES, modelTransform, planes as planesFor, ftin, LEN_UNITS, toUnit, fromUnit, numText, fmtLen } from './geometry.js'

const UnitCtx = createContext({ unit: 'in', setUnit: () => {} })

const API = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')

const PLY = [
  ['1/8', '1/8"'], ['1/4', '1/4"'], ['3/8', '3/8"'], ['1/2', '1/2"'], ['5/8', '5/8"'], ['3/4', '3/4"'], ['custom', 'Custom'],
]
const SHEETS = { '96x48': [96, 48, '4 × 8 ft (2440 × 1220 mm)'], '60x60': [60, 60, '5 × 5 ft Baltic birch'],
  '48x48': [48, 48, '4 × 4 ft'], '48x24': [48, 24, '2 × 4 ft project panel'], custom: [null, null, 'Custom'] }

const DEFAULTS = {
  up: '+z', forward: '+y', units: 'mm',
  scale_mode: 'dimension', dimension: 'length', target_in: 120, factor: 1,
  plywood: '1/2', thickness: '', slot_clearance: 0.02,
  station_spacing: 16, rib_spacing: 12, center_rib: true,
  skin_inset: 0.125, holes: true, web: 2.5, min_width: 2.5, fill_voids: false,
  sheet: '96x48', sheet_w: 96, sheet_h: 48, margin: 0.5, gap: 0.5, splice_len: 12, strip_h: 25,
}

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
        {row >= 0 && <> Your model is {ftin(length)} long, so start with the highlighted row.</>}</p>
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
        <li><b>Plywood by size:</b> 1/4" up to about 4–5 ft, 3/8"–1/2" up to about 15 ft, 1/2"–3/4" beyond.</li>
        <li><b>Smallest piece:</b> keep "Skip pieces narrower than" at about 5× the plywood (1.25" for 1/4", 2.5" for 1/2").</li>
        <li><b>Curves need closer stations.</b> If noses, domes or intakes look faceted in the 3D view, drop station spacing by about 25%.</li>
        <li>If something is missing, check the warnings after generating. They say what was left out and why.</li>
      </ul>
    </details>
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
  const [filter, setFilter] = useState('')
  const [drag, setDrag] = useState(false)
  const fileInput = useRef(null)
  const set = (k) => (v) => setS((o) => ({ ...o, [k]: v }))

  const placed = useMemo(() => (model ? modelTransform(model, s) : null), [model, s])
  const planes = useMemo(() => (placed ? planesFor(placed.dims, s) : null), [placed, s])
  const fileUrl = (name) => `${API}/api/jobs/${job?.id}/files/${name}`

  // ---- upload
  async function upload(file) {
    setErr(null); setUploading(true); setJob(null); setData(null); setTab('preview')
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
      setS((o) => ({ ...o, up, forward: '+' + fwd }))
      setModel(j)
    } catch (e) {
      setErr(String(e.message || e))
    } finally {
      setUploading(false)
    }
  }

  // ---- generate + poll
  async function generate() {
    setErr(null); setData(null); setSelected(null); setHidden(new Set())
    const body = { ...s }
    body.thickness = s.plywood === 'custom' ? +s.thickness : null
    for (const k of ['target_in', 'factor', 'slot_clearance', 'station_spacing', 'rib_spacing', 'skin_inset', 'web',
      'min_width', 'sheet_w', 'sheet_h', 'margin', 'gap', 'splice_len', 'strip_h']) body[k] = +s[k]
    delete body.sheet
    const r = await fetch(`${API}/api/models/${model.id}/jobs`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      // if a frame is already being made from this page, it is stopped and replaced by this one
      body: JSON.stringify({ settings: body, replace: running ? job.id : null }),
    })
    const j = await r.json()
    if (!r.ok) { setErr(j.detail || 'Could not start'); return }
    setJob({ id: j.job_id, status: 'queued', progress: 0, stage: 'Starting' })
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
  useEffect(() => {
    if (model) localStorage.setItem('fg-session', JSON.stringify({ model: model.id, job: job?.id, s }))
  }, [model, job?.id, s])
  useEffect(() => {
    let saved
    try { saved = JSON.parse(localStorage.getItem('fg-session')) } catch { return }
    if (!saved?.model) return
    ;(async () => {
      const r = await fetch(`${API}/api/models/${saved.model}`)
      if (!r.ok) return localStorage.removeItem('fg-session')
      setModel(await r.json())
      if (saved.s) setS((o) => ({ ...o, ...saved.s }))
      if (saved.job) {
        const jr = await fetch(`${API}/api/jobs/${saved.job}`)
        if (!jr.ok) return
        const j = await jr.json()
        if (j.status === 'done') {
          setData(await (await fetch(`${API}/api/jobs/${j.id}/files/parts.json`)).json())
          setTab('3d')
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
          const d = await (await fetch(`${API}/api/jobs/${job.id}/files/parts.json`)).json()
          setData(d)
          setTab('3d')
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
  const thick = s.plywood === 'custom' ? +s.thickness : { '1/8': 0.118, '1/4': 0.219, '3/8': 0.344, '1/2': 0.469, '5/8': 0.594, '3/4': 0.719 }[s.plywood]
  const settingsChanged = sum && JSON.stringify(sum.settings && {
    a: sum.settings.station_spacing, b: sum.settings.rib_spacing, c: sum.settings.thickness, d: sum.settings.up, e: sum.settings.forward,
    f: Math.round(sum.dims[1]),
  }) !== JSON.stringify({ a: +s.station_spacing, b: +s.rib_spacing, c: thick, d: s.up, e: s.forward, f: Math.round(placed?.dims[1] || 0) })

  return (
    <UnitCtx.Provider value={{ unit, setUnit }}>
    <div className="page">
      <header>
        <div>
          <div className="eyebrow">Frame Generator</div>
          <h1>Turn a 3D model into a plywood skeleton</h1>
          <p className="lede">
            Upload a model (STL, OBJ, 3MF, PLY, GLB), scale it up to full size, and get a waffle frame of interlocking
            plywood stations and ribs: slotted joints, splice plates where parts are too big for a sheet, lightening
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
                : <>Drop a model here or <u>choose a file</u><br /><span className="muted small">STL · OBJ · 3MF · PLY · GLB, up to 100 MB</span></>}
              <input ref={fileInput} type="file" accept=".stl,.obj,.3mf,.ply,.glb,.gltf,.off" hidden
                onChange={(e) => e.target.files[0] && upload(e.target.files[0])} />
            </div>
            {model && (
              <div className="muted small info">
                {model.faces.toLocaleString()} triangles · {model.watertight ? 'watertight' : 'not watertight (handled, may be slower)'}
                {model.bodies > 1 ? ` · ${model.bodies} separate pieces` : ''}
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
                  <Sel label="Plywood" value={s.plywood} onChange={set('plywood')} options={PLY} />
                  {s.plywood === 'custom'
                    ? <Num label="Actual thickness" value={s.thickness} onChange={set('thickness')} len />
                    : <Num label="Slot clearance" value={s.slot_clearance} onChange={set('slot_clearance')} step="0.005" len
                        help={`slots ${numText(thick + +s.slot_clearance, unit)} ${unit} for ${numText(thick, unit)} ${unit} actual`} />}
                </div>
                <div className="two">
                  <Num label="Stations every" value={s.station_spacing} onChange={set('station_spacing')} min="2" len
                    help={planes ? `${planes.stations.length} stations, front to back` : ''} />
                  <Num label="Ribs every" value={s.rib_spacing} onChange={set('rib_spacing')} min="2" len
                    help={planes ? `${planes.ribs.length} ribs, side to side` : ''} />
                </div>
                <label className="row"><input type="checkbox" checked={s.center_rib} onChange={(e) => set('center_rib')(e.target.checked)} /> Keel rib on the centreline</label>
                <label className="row"><input type="checkbox" checked={s.holes} onChange={(e) => set('holes')(e.target.checked)} /> Lightening holes</label>

                <Guide length={placed?.dims[1]} onUse={(u) => setS((o) => ({ ...o, ...u }))} />

                <details>
                  <summary>More settings</summary>
                  <Sel label="Sheet size" value={s.sheet} onChange={(v) => setS((o) => ({ ...o, sheet: v,
                    ...(SHEETS[v][0] ? { sheet_w: SHEETS[v][0], sheet_h: SHEETS[v][1] } : {}) }))}
                    options={Object.entries(SHEETS).map(([k, v]) => [k, v[2]])} />
                  {s.sheet === 'custom' && (
                    <div className="two">
                      <Num label="Sheet width" value={s.sheet_w} onChange={set('sheet_w')} len />
                      <Num label="Sheet height" value={s.sheet_h} onChange={set('sheet_h')} len />
                    </div>
                  )}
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

              <button className="primary big" onClick={generate}>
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
              <Viewer3D skinUrl={`${API}/api/models/${model.id}/preview.stl`} skinMatrix={placed.matrix}
                dims={placed.dims} planes={planes} skinOpacity={0.85} />
            )}
            {data && tab === '3d' && (
              <Viewer3D skinUrl={fileUrl('hull.stl')} dims={sum.dims} parts={data.parts} thickness={data.thickness}
                hidden={hidden} showFrame={showFrame} showSkin={showSkin} skinOpacity={skinOpacity} peel={peel}
                selected={selected} onSelect={setSelected} measuring={measuring} onMeasure={setDist} clearKey={clearKey} />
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
                {' '}{sum.utilization}% of the plywood used · made in {sum.seconds}s
              </div>
              {sum.warnings.map((w, i) => <div key={i} className="warn small">{w}</div>)}
            </div>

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
                <div className={'card' + (measuring ? ' measurecard' : '')}>
                  <h3>Measure</h3>
                  <button className={measuring ? 'primary' : 'secondary'} onClick={() => setMeasuring(!measuring)}>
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
