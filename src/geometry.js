// Client-side copies of the engine's placement maths (backend/engine/meshio.py, frame.py),
// so the preview shows exactly where stations and ribs will go before generating.

export const AXES = ['+x', '-x', '+y', '-y', '+z', '-z']
export const UNIT_TO_IN = { mm: 1 / 25.4, cm: 1 / 2.54, m: 39.3701, in: 1, ft: 12 }

export function axisVec(name) {
  const v = [0, 0, 0]
  v['xyz'.indexOf(name[1])] = name[0] === '-' ? -1 : 1
  return v
}

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

// rows: new x, y, z in source coordinates (forward -> +y, up -> +z, x = forward x up)
export function orientRows(up, forward) {
  const u = axisVec(up), f = axisVec(forward)
  return [cross(f, u), f, u]
}

// The model without its removed objects: bounds are those of what is left.
export function keptModel(info, removed = []) {
  if (!removed.length || !info.objects?.length) return info
  const kept = info.objects.filter((o) => !removed.includes(o.id))
  if (!kept.length) return info
  const pick = (end, fn) => [0, 1, 2].map((i) => kept.reduce((v, o) => fn(v, o.bounds[end][i]), kept[0].bounds[end][i]))
  return { ...info, bounds: [pick(0, Math.min), pick(1, Math.max)] }
}

// Full transform source -> frame inches, plus the resulting dimensions.
export function modelTransform(info, s) {
  const R = orientRows(s.up, s.forward)
  const [mn, mx] = info.bounds
  const corners = []
  for (const x of [mn[0], mx[0]]) for (const y of [mn[1], mx[1]]) for (const z of [mn[2], mx[2]])
    corners.push(R.map((r) => r[0] * x + r[1] * y + r[2] * z))
  const lo = [0, 1, 2].map((i) => Math.min(...corners.map((c) => c[i])))
  const hi = [0, 1, 2].map((i) => Math.max(...corners.map((c) => c[i])))
  const ext = [0, 1, 2].map((i) => hi[i] - lo[i])
  let k
  if (s.scale_mode === 'dimension') {
    const idx = { width: 0, length: 1, height: 2 }[s.dimension]
    k = +s.target_in / ext[idx]
  } else {
    k = +s.factor * UNIT_TO_IN[s.units]
  }
  const t = [-(lo[0] + hi[0]) / 2 * k, -lo[1] * k, -lo[2] * k]
  // column-major 4x4 for three.js Matrix4.fromArray
  const m = [
    R[0][0] * k, R[1][0] * k, R[2][0] * k, 0,
    R[0][1] * k, R[1][1] * k, R[2][1] * k, 0,
    R[0][2] * k, R[1][2] * k, R[2][2] * k, 0,
    t[0], t[1], t[2], 1,
  ]
  return { matrix: m, dims: ext.map((e) => e * k), scale: k }
}

export function planePositions(length, spacing, endMargin) {
  const usable = length - 2 * endMargin
  if (usable <= 0) return [length / 2]
  const n = Math.floor(usable / spacing) + 1
  const start = (length - (n - 1) * spacing) / 2
  return Array.from({ length: n }, (_, i) => start + i * spacing)
}

export function ribPositions(halfWidth, spacing, center, endMargin) {
  const xs = []
  if (center) {
    xs.push(0)
    for (let k = 1; k * spacing <= halfWidth - endMargin; k++) xs.push(k * spacing, -k * spacing)
  } else {
    for (let k = 0; (k + 0.5) * spacing <= halfWidth - endMargin; k++) xs.push((k + 0.5) * spacing, -(k + 0.5) * spacing)
  }
  return xs
}

export function planes(dims, s) {
  const [W, L] = dims
  return {
    stations: planePositions(L, Math.max(2, +s.station_spacing), Math.min(2, L / 4)),
    ribs: ribPositions(W / 2, Math.max(2, +s.rib_spacing), s.center_rib, Math.min(1.5, W / 4)),
  }
}

export function ftin(inches) {
  let ft = Math.floor(inches / 12)
  let i = Math.round((inches - ft * 12) * 8) / 8
  if (i >= 12) { ft += 1; i -= 12 }
  const whole = Math.floor(i), frac = Math.round((i - whole) * 8)
  const f = frac ? ` ${frac % 2 ? frac : frac % 4 ? frac / 2 : frac / 4}/${frac % 2 ? 8 : frac % 4 ? 4 : 2}` : ''
  return ft ? `${ft}' ${whole}${f}"` : `${whole}${f}"`
}

// Display units for lengths. Everything is stored in inches; this is only how it's shown and typed.
export const LEN_UNITS = {
  in: { f: 1, label: 'in', dp: 3 },
  ft: { f: 12, label: 'ft', dp: 4 },
  mm: { f: 1 / 25.4, label: 'mm', dp: 1 },
  cm: { f: 1 / 2.54, label: 'cm', dp: 2 },
  m: { f: 39.37007874, label: 'm', dp: 4 },
}
export const toUnit = (inches, u) => inches / LEN_UNITS[u].f
export const fromUnit = (v, u) => v * LEN_UNITS[u].f
export function numText(inches, u) {
  if (inches === '' || inches == null || !isFinite(+inches)) return ''
  return String(+toUnit(+inches, u).toFixed(LEN_UNITS[u].dp))
}
// a length as people read it: feet-inches for imperial, plain metric otherwise
export function fmtLen(inches, u, dp) {
  if (u === 'in' || u === 'ft') return ftin(inches)
  const d = dp ?? { mm: 0, cm: 1, m: 3 }[u]
  return `${toUnit(inches, u).toFixed(d)} ${u}`
}
