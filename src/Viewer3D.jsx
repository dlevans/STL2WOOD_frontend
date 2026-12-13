import React, { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js'

export const GROUPS = {
  stations: { label: 'Stations', color: '#c8a06a' },
  ribs: { label: 'Keel & ribs', color: '#a8794a' },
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
    })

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
    const onDown = (e) => (down = [e.clientX, e.clientY])
    const onUp = (e) => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return
      const r = renderer.domElement.getBoundingClientRect()
      mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
      ray.setFromCamera(mouse, camera)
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
    renderer.domElement.addEventListener('pointerdown', onDown)
    renderer.domElement.addEventListener('pointerup', onUp)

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
      clearMeasure, lastDims: null }
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      renderer.dispose()
      el.removeChild(renderer.domElement)
    }
  }, [skinUrl, parts, thickness])

  useEffect(() => { st.current.onSelect = onSelect; st.current.onMeasure = onMeasure }, [onSelect, onMeasure])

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
    <div className={'viewer' + (measuring ? ' measuring' : '')} ref={mount}>
      <div className="hint">
        {measuring
          ? 'Measuring: click two points · a third click starts a new measurement'
          : parts
            ? 'Drag to orbit · right-drag to pan · scroll to zoom · click a part to select it'
            : 'Drag to orbit · right-drag to pan · scroll to zoom · light planes = stations, dark = ribs'}
      </div>
    </div>
  )
}
