import React, { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js'

export const GROUPS = {
  stations: { label: 'Stations', color: '#c8a06a' },
  ribs: { label: 'Keel & ribs', color: '#a8794a' },
  locals: { label: 'Added where needed', color: '#d9a441' },
  fins: { label: 'Pylons & fins', color: '#b5835a' },
  splices: { label: 'Splice plates', color: '#6f8fa8' },
}

function partGeometry(part, thickness) {
  const shapes = part.shape.map(({ outer, holes }) => {
    const s = new THREE.Shape(outer.map(([x, y]) => new THREE.Vector2(x, y)))
    s.holes = holes.map((h) => new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))))
    return s
  })
  const g = new THREE.ExtrudeGeometry(shapes, { depth: thickness, bevelEnabled: false, curveSegments: 1 })
  g.translate(0, 0, -thickness / 2)
  const u = new THREE.Vector3(...part.u), v = new THREE.Vector3(...part.v)
  const w = new THREE.Vector3().crossVectors(u, v)
  g.applyMatrix4(new THREE.Matrix4().makeBasis(u, v, w).setPosition(...part.o))
  g.computeVertexNormals()
  return g
}

/*
  skinUrl     STL to show as the skin
  skinMatrix  optional column-major 4x4 taking the STL into frame inches (preview); identity otherwise
  dims        [W, L, H] in inches of the placed model
  parts       frame parts (results) or null (preview)
  planes      {stations: [y], ribs: [x]} overlay (preview) or null
*/
export default function Viewer3D({
  skinUrl, skinMatrix, dims, parts, thickness, planes,
  hidden = new Set(), showFrame = true, showSkin = true, skinOpacity = 0.35, peel = 0,
  selected = null, onSelect = () => {}, measuring = false, onMeasure = () => {}, clearKey = 0,
  cells = null, removing = false, removed = [], onToggleCell = () => {}, onPaintCell = () => {},
  coverage = null, coverageThreshold = 0, showCoverage = false, focusRegion = null,
}) {
  const mount = useRef(null)
  const st = useRef({})

  useEffect(() => {
    const el = mount.current
    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.localClippingEnabled = true
    renderer.shadowMap.enabled = true
    el.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#eef0f2')
    const camera = new THREE.PerspectiveCamera(35, 1, 1, 20000)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.maxPolarAngle = Math.PI * 0.495

    scene.add(new THREE.HemisphereLight('#ffffff', '#b9b2a6', 1.1))
    const sun = new THREE.DirectionalLight('#ffffff', 1.6)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    scene.add(sun)
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.18 }))
    ground.rotation.x = -Math.PI / 2
    ground.receiveShadow = true
    scene.add(ground)
    let grid = null

    // z-up inches -> three's y-up; the model is centred on the origin
    const root = new THREE.Group()
    root.rotation.x = -Math.PI / 2
    scene.add(root)

    const frame = new THREE.Group()
    root.add(frame)
    const mats = {}
    for (const [g, info] of Object.entries(GROUPS))
      mats[g] = new THREE.MeshStandardMaterial({ color: info.color, roughness: 0.85 })
    const selMat = new THREE.MeshStandardMaterial({ color: '#ff7a1a', emissive: '#a33a00', roughness: 0.6 })
    const meshes = {}
    for (const p of parts || []) {
      const mesh = new THREE.Mesh(partGeometry(p, thickness), mats[p.group] || mats.stations)
      mesh.castShadow = mesh.receiveShadow = true
      mesh.userData = { name: p.name, group: p.group }
      frame.add(mesh)
      meshes[p.name] = mesh
    }

    const planeGroup = new THREE.Group()
    root.add(planeGroup)

    // grid cells (bays between stations and ribs) for delete mode
    const cellGroup = new THREE.Group()
    cellGroup.visible = false
    root.add(cellGroup)
    const cellMats = {
      hover: new THREE.MeshBasicMaterial({ color: '#ff8a1a', transparent: true, opacity: 0.35, depthWrite: false }),
      gone: new THREE.MeshBasicMaterial({ color: '#d62828', transparent: true, opacity: 0.45, depthWrite: false }),
      goneHover: new THREE.MeshBasicMaterial({ color: '#ff4d4d', transparent: true, opacity: 0.6, depthWrite: false }),
    }
    const edgeMat = new THREE.LineBasicMaterial({ color: '#d62828', transparent: true, opacity: 0.35 })
    const cellMeshes = []
    for (const c of cells || []) {
      const geo = new THREE.BoxGeometry(c.x1 - c.x0, c.y1 - c.y0, Math.max(0.5, c.z1 - c.z0))
      const m = new THREE.Mesh(geo, cellMats.hover)
      m.position.set((c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2, (c.z0 + c.z1) / 2)
      m.userData = { cell: c }
      m.visible = false
      m.renderOrder = 5
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat)
      e.position.copy(m.position)
      cellGroup.add(m, e)
      cellMeshes.push(m)
    }
    let hoverCell = null
    const paintCells = () => {
      const gone = st.current.removed || []
      for (const m of cellMeshes) {
        const c = m.userData.cell
        const isGone = gone.some(([x, y]) => x > c.x0 && x < c.x1 && y > c.y0 && y < c.y1)
        const isHover = c === hoverCell
        m.visible = isGone || isHover
        m.material = isGone ? (isHover ? cellMats.goneHover : cellMats.gone) : cellMats.hover
      }
    }
    // the cell under the cursor: where the ray meets the model (skin or plywood), nudged a little
    // further in so a hit on a plate face picks the bay behind it; else the first cell box it crosses
    const pickCell = () => {
      const targets = [skin, ...frame.children.filter((m) => m.visible)]
      const hit = ray.intersectObjects(targets, false)[0]
      if (hit) {
        const p = root.worldToLocal(hit.point.clone().addScaledVector(ray.ray.direction, 0.6))
        const c = (cells || []).find((c) => p.x >= c.x0 && p.x <= c.x1 && p.y >= c.y0 && p.y <= c.y1)
        if (c) return c
      }
      const bh = ray.intersectObjects(cellMeshes, false)[0]
      return bh ? bh.object.userData.cell : null
    }

    const clip = new THREE.Plane(new THREE.Vector3(0, 0, 1), 1e6)
    const skinMat = new THREE.MeshStandardMaterial({
      color: '#d7dbe0', roughness: 0.55, metalness: 0.1, transparent: true, opacity: skinOpacity,
      side: THREE.DoubleSide, depthWrite: false, clippingPlanes: [clip],
    })
    const skin = new THREE.Mesh(new THREE.BufferGeometry(), skinMat)
    skin.renderOrder = 2
    skin.matrixAutoUpdate = false
    root.add(skin)
    new STLLoader().load(skinUrl, (geo) => {
      geo.computeVertexNormals()
      skin.geometry = geo
      st.current.paintCoverage?.()
    })

    // unsupported-area heat map: one code per hull triangle (quarter inches to the nearest plywood)
    const C_OK = new THREE.Color('#d7dbe0'), C_NEAR = new THREE.Color('#f2b33d'), C_BAD = new THREE.Color('#e02424'),
      C_WORST = new THREE.Color('#7a0d0d'), C_GONE = new THREE.Color('#9aa0a6')
    const paintCoverage = () => {
      const { coverage: cov, coverageThreshold: thr, showCoverage: on } = st.current
      const geo = skin.geometry, pos = geo.getAttribute('position')
      const fit = on && cov && pos && pos.count === cov.length * 3 && thr > 0
      skinMat.vertexColors = !!fit
      skinMat.color.set(fit ? '#ffffff' : '#d7dbe0')
      skinMat.needsUpdate = true
      if (!fit) return
      const col = new Float32Array(pos.count * 3), c = new THREE.Color()
      for (let f = 0; f < cov.length; f++) {
        const code = cov[f]
        if (code === 255) c.copy(C_GONE)
        else {
          const k = code / 4 / thr
          if (k <= 0.6) c.copy(C_OK)
          else if (k <= 1) c.copy(C_OK).lerp(C_NEAR, (k - 0.6) / 0.4)
          else c.copy(C_BAD).lerp(C_WORST, Math.min(1, (k - 1) / 1.5))
        }
        for (let j = 0; j < 3; j++) col.set([c.r, c.g, c.b], (f * 3 + j) * 3)
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    }
    const focusBox = new THREE.Box3Helper(new THREE.Box3(), new THREE.Color('#e0115f'))
    focusBox.visible = false
    focusBox.renderOrder = 10
    focusBox.material.depthTest = false
    root.add(focusBox)

    // measuring
    const measure = new THREE.Group()
    scene.add(measure)
    const dotMat = new THREE.MeshBasicMaterial({ color: '#e0115f', depthTest: false })
    const lineMat = new THREE.LineBasicMaterial({ color: '#e0115f', depthTest: false })
    const mpts = []
    const drawMeasure = () => {
      measure.clear()
      const r = camera.position.distanceTo(controls.target) / 260
      for (const p of mpts) {
        const d = new THREE.Mesh(new THREE.SphereGeometry(1.4 * r, 16, 12), dotMat)
        d.position.copy(p); d.renderOrder = 10
        measure.add(d)
      }
      if (mpts.length === 2) {
        const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(mpts), lineMat)
        l.renderOrder = 10
        measure.add(l)
      }
    }
    const clearMeasure = () => { mpts.length = 0; drawMeasure(); st.current.onMeasure?.(null) }

    // fit camera, ground and grid to the model size
    const fitView = (d) => {
      const [W, L, H] = d
      root.position.set(0, 0, L / 2)
      const R = Math.max(W, L, H)
      camera.position.set(R * 1.15, R * 0.75, R * 1.05)
      controls.target.set(0, H * 0.4, 0)
      camera.near = R / 200; camera.far = R * 30; camera.updateProjectionMatrix()
      ground.scale.set(R * 8, R * 8, 1)
      Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: R * 6 })
      sun.position.set(R * 0.8, R * 1.4, R * 0.7)
      sun.shadow.camera.updateProjectionMatrix()
      if (grid) scene.remove(grid)
      const step = R > 240 ? 12 : R > 60 ? 6 : 1           // grid squares: 1 ft, 6 in or 1 in
      const size = Math.ceil((R * 2.2) / step) * step
      grid = new THREE.GridHelper(size, size / step, '#c5c9ce', '#d8dbdf')
      grid.position.y = 0.02
      scene.add(grid)
    }

    const ray = new THREE.Raycaster()
    const mouse = new THREE.Vector2()
    let down = null
    // delete mode: plain drag orbits as usual; Shift + drag paints across sections. The first section
    // decides the stroke: starting on a kept one marks everything passed over, on a marked one keeps it.
    let paint = null
    const isGone = (c) => (st.current.removed || []).some(([x, y]) => x > c.x0 && x < c.x1 && y > c.y0 && y < c.y1)
    const aim = (e) => {
      const r = renderer.domElement.getBoundingClientRect()
      mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
      ray.setFromCamera(mouse, camera)
    }
    const stroke = (c) => {
      if (!c || paint.seen.has(c)) return
      paint.seen.add(c)
      st.current.onPaintCell(c, paint.on)
    }
    const setShift = (on) => {
      st.current.shift = on
      controls.enabled = !(on && st.current.removing)
      el.classList.toggle('painting', !!(on && st.current.removing))
    }
    const onKey = (e) => { if (e.key === 'Shift') setShift(e.type === 'keydown') }
    const onBlur = () => setShift(false)
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKey)
    window.addEventListener('blur', onBlur)
    const onDown = (e) => {
      down = [e.clientX, e.clientY]
      if (st.current.removing && e.shiftKey && e.button === 0) {
        controls.enabled = false
        aim(e)
        const c = pickCell()
        paint = { on: c ? !isGone(c) : true, seen: new Set() }
        stroke(c)
        renderer.domElement.setPointerCapture?.(e.pointerId)
      }
    }
    const onUp = (e) => {
      if (paint) { paint = null; setShift(e.shiftKey); return }
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return
      const r = renderer.domElement.getBoundingClientRect()
      mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
      ray.setFromCamera(mouse, camera)
      if (st.current.removing) {
        const c = pickCell()
        if (c) st.current.onToggleCell(c)
        return
      }
      if (st.current.measuring) {
        const targets = []
        if (frame.visible) targets.push(...frame.children.filter((m) => m.visible))
        if (skin.visible) targets.push(skin)
        const hit = ray.intersectObjects(targets, false).find((h) => h.object !== skin || clip.distanceToPoint(h.point) >= 0)
        if (!hit) return
        if (mpts.length === 2) mpts.length = 0
        mpts.push(hit.point.clone())
        drawMeasure()
        st.current.onMeasure(mpts.length === 2 ? mpts[0].distanceTo(mpts[1]) : 0)
        return
      }
      const hits = ray.intersectObjects(frame.children.filter((m) => m.visible), false)
      st.current.onSelect(hits.length ? hits[0].object.userData.name : null)
    }
    let moveRaf = 0
    const onMove = (e) => {
      if (!st.current.removing || moveRaf) return
      moveRaf = requestAnimationFrame(() => {
        moveRaf = 0
        const r = renderer.domElement.getBoundingClientRect()
        mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
        ray.setFromCamera(mouse, camera)
        const c = paint ? pickCell() : e.buttons ? hoverCell : pickCell()
        if (paint) stroke(c)
        if (c !== hoverCell) {
          hoverCell = c
          paintCells()
          st.current.onHoverCell?.(c)
        }
      })
    }
    const onLeave = () => { hoverCell = null; paintCells(); st.current.onHoverCell?.(null) }
    renderer.domElement.addEventListener('pointerdown', onDown)
    renderer.domElement.addEventListener('pointerup', onUp)
    renderer.domElement.addEventListener('pointermove', onMove)
    renderer.domElement.addEventListener('pointerleave', onLeave)

    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight
      renderer.setSize(w, h)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    const ro = new ResizeObserver(resize)
    ro.observe(el)
    resize()

    let raf
    const loop = () => { controls.update(); renderer.render(scene, camera); raf = requestAnimationFrame(loop) }
    loop()

    st.current = { ...st.current, meshes, mats, selMat, frame, skin, skinMat, clip, planeGroup, fitView,
      clearMeasure, cellGroup, paintCells, paintCoverage, focusBox, root, camera, controls, lastDims: null }
    return () => {
      cancelAnimationFrame(raf)
      cancelAnimationFrame(moveRaf)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
      window.removeEventListener('blur', onBlur)
      ro.disconnect()
      renderer.dispose()
      el.removeChild(renderer.domElement)
    }
  }, [skinUrl, parts, thickness, cells])

  useEffect(() => {
    Object.assign(st.current, { coverage, coverageThreshold, showCoverage })
    st.current.paintCoverage()
  }, [coverage, coverageThreshold, showCoverage, skinUrl, parts])

  // outline a region and turn the camera to it, keeping the same viewing direction
  useEffect(() => {
    const { focusBox, root, camera, controls } = st.current
    focusBox.visible = !!focusRegion
    if (!focusRegion) return
    const pad = 1.5
    focusBox.box.min.set(...focusRegion.lo.map((v) => v - pad))
    focusBox.box.max.set(...focusRegion.hi.map((v) => v + pad))
    root.updateMatrixWorld()
    const target = root.localToWorld(new THREE.Vector3(...focusRegion.center))
    const off = camera.position.clone().sub(controls.target)
    const want = Math.max(40, Math.max(...focusRegion.size) * 3.5)
    if (off.length() > want) off.setLength(want)
    controls.target.copy(target)
    camera.position.copy(target).add(off)
  }, [focusRegion, parts])

  const [hoverCell, setHoverCell] = React.useState(null)
  useEffect(() => {
    Object.assign(st.current, { onSelect, onMeasure, onToggleCell, onPaintCell, onHoverCell: setHoverCell })
  }, [onSelect, onMeasure, onToggleCell, onPaintCell])
  useEffect(() => {
    st.current.removing = removing
    st.current.controls.enabled = !(removing && st.current.shift)
    st.current.removed = removed
    st.current.cellGroup.visible = removing
    st.current.paintCells()
    if (!removing) setHoverCell(null)
  }, [removing, removed, cells])

  // model placement + framing
  useEffect(() => {
    const { skin, fitView } = st.current
    skin.matrix.fromArray(skinMatrix || new THREE.Matrix4().toArray())
    skin.matrixWorldNeedsUpdate = true
    const key = dims.map((d) => Math.round(d)).join(',')
    if (st.current.lastDims !== key) { fitView(dims); st.current.lastDims = key }
  }, [skinMatrix, dims, skinUrl, parts])

  // station / rib plane overlay for the preview
  useEffect(() => {
    const { planeGroup } = st.current
    planeGroup.clear()
    if (!planes) return
    const [W, L, H] = dims
    const sMat = new THREE.MeshBasicMaterial({ color: '#c8a06a', transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })
    const rMat = new THREE.MeshBasicMaterial({ color: '#7a4f25', transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false })
    const eMat = new THREE.LineBasicMaterial({ color: '#8a6a3a' })
    const add = (geo, mat, pos, rotY) => {
      const m = new THREE.Mesh(geo, mat)
      m.position.set(...pos)
      if (rotY) m.rotation.set(Math.PI / 2, rotY, 0); else m.rotation.x = Math.PI / 2
      planeGroup.add(m)
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo), eMat)
      e.position.copy(m.position); e.rotation.copy(m.rotation)
      planeGroup.add(e)
    }
    const sg = new THREE.PlaneGeometry(W * 1.04, H * 1.04)
    for (const y of planes.stations) add(sg, sMat, [0, y, H / 2], 0)
    const rg = new THREE.PlaneGeometry(L * 1.02, H * 1.04)
    for (const x of planes.ribs) add(rg, rMat, [x, L / 2, H / 2], Math.PI / 2)
  }, [planes, dims, skinUrl, parts])

  useEffect(() => {
    const { meshes, mats, selMat, frame } = st.current
    frame.visible = showFrame
    for (const [name, m] of Object.entries(meshes)) {
      m.visible = !hidden.has(name)
      m.material = name === selected ? selMat : mats[m.userData.group] || mats.stations
    }
  }, [hidden, selected, showFrame, parts])

  useEffect(() => {
    const { skin, skinMat, clip } = st.current
    skin.visible = showSkin
    skinMat.opacity = skinOpacity
    skinMat.transparent = skinOpacity <= 0.95
    skinMat.depthWrite = skinOpacity > 0.95
    skinMat.needsUpdate = true
    // world z runs nose (-L/2) to tail (+L/2); keep the skin aft of the plane
    const L = dims[1]
    const zNose = -L / 2 - 2, zTail = L / 2 + 2
    clip.constant = peel <= 0 ? 1e6 : -(zNose + (zTail - zNose) * peel)
  }, [showSkin, skinOpacity, peel, dims, skinUrl, parts])

  useEffect(() => {
    st.current.measuring = measuring
    if (!measuring) st.current.clearMeasure?.()
  }, [measuring])
  useEffect(() => { st.current.clearMeasure?.() }, [clearKey])

  return (
    <div className={'viewer' + (measuring || removing ? ' measuring' : '')} ref={mount}>
      <div className="hint">
        {removing
          ? (hoverCell ? `${hoverCell.label} · click to ${removed.some(([x, y]) => x > hoverCell.x0 && x < hoverCell.x1 && y > hoverCell.y0 && y < hoverCell.y1) ? 'keep' : 'remove'} this section`
            : 'Delete mode: drag to orbit · click a section to mark it (red) or keep it · hold Shift and drag to mark many at once (start on a red one to keep many)')
          : measuring
          ? 'Measuring: click two points · a third click starts a new measurement'
          : parts
            ? 'Drag to orbit · right-drag to pan · scroll to zoom · click a part to select it'
            : 'Drag to orbit · right-drag to pan · scroll to zoom · light planes = stations, dark = ribs'}
      </div>
    </div>
  )
}
