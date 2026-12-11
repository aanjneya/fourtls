import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Original schematic. The X axis is the shaft, so parts move without changing their shape.
const PI = Math.PI,
  turn = PI * 2
const material = (color: string, metalness = 0.6, roughness = 0.32) =>
  new T.MeshStandardMaterial({ color, metalness, roughness, side: T.DoubleSide })
type Parent = T.Object3D
function put(o: Parent, geo: T.BufferGeometry, m: T.Material, x = 0, y = 0, z = 0) {
  const child = new T.Mesh(geo, m)
  child.position.set(x, y, z)
  o.add(child)
  return child
}
function group(o: Parent, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  g.position.set(x, y, z)
  o.add(g)
  return g
}
function ring(o: Parent, m: T.Material, x: number, outer: number, inner: number, w: number, n = 72) {
  const a = w / 2,
    b = Math.min(0.024, w * 0.19, (outer - inner) * 0.32)
  const points = [
    [-a, inner + b],
    [-a, outer - b],
    [-a + b, outer],
    [a - b, outer],
    [a, outer - b],
    [a, inner + b],
    [a - b, inner],
    [-a + b, inner],
    [-a, inner + b],
  ]
  const mesh = put(
    o,
    new T.LatheGeometry(
      points.map(([u, r]) => new T.Vector2(r, u)),
      n,
    ),
    m,
    x,
  )
  mesh.rotation.z = -PI / 2
  return mesh
}
function disc(o: Parent, m: T.Material, x: number, r: number, w: number, n = 64) {
  const mesh = put(o, new T.CylinderGeometry(r, r, w, n), m, x)
  mesh.rotation.z = PI / 2
  return mesh
}
function box(
  o: Parent,
  m: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  r = 0,
) {
  return put(o, r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d), m, x, y, z)
}
function radial(o: Parent, n: number, fn: (child: T.Group, i: number) => void, phase = 0) {
  for (let i = 0; i < n; i++) {
    const child = group(o)
    child.rotation.x = (turn * i) / n + phase
    fn(child, i)
  }
}
// Bake static parts together per finish to keep the view responsive on integrated graphics.
function bake(g: T.Group) {
  g.updateMatrixWorld(true)
  const sets = new Map<T.Material, T.BufferGeometry[]>()
  g.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry
    geo.applyMatrix4(o.matrixWorld)
    if (!sets.has(o.material)) sets.set(o.material, [])
    sets.get(o.material)!.push(geo)
    if (geo !== o.geometry) o.geometry.dispose()
  })
  g.clear()
  sets.forEach((geos, m) => {
    const merged = mergeGeometries(geos)
    geos.forEach((geo) => geo.dispose())
    if (merged) put(g, merged, m)
  })
}
export function pump() {
  const root = new T.Group()
  const cast = material('#acb9c9', 0.74, 0.39),
    silver = material('#dce5f1', 0.84, 0.22),
    nickel = material('#8493a3', 0.9, 0.26)
  const steel = material('#495669', 0.78, 0.28),
    black = material('#111b2a', 0.26, 0.5),
    rubber = material('#101824', 0.02, 0.64)
  const blue = material('#1756e5', 0.41, 0.22),
    blue2 = material('#1238a2', 0.47, 0.28)
  const copper = material('#de6829', 0.81, 0.27),
    brass = material('#ffba61', 0.72, 0.23),
    pcb = material('#067063', 0.33, 0.4)
  const chip = material('#222d3b', 0.2, 0.46),
    white = material('#eef2ec', 0.12, 0.34)
  const parts: { g: T.Group; key: string; start: number; end: number }[] = []
  function part(key: string, start: number, end: number) {
    const g = group(root)
    g.name = key
    parts.push({ g, key, start, end })
    return g
  }
  function bolt(o: Parent, x: number, r = 0.09) {
    ring(o, nickel, x, r * 1.22, r * 0.45, 0.04, 24)
    ring(o, silver, x - 0.055, r, r * 0.49, 0.1, 6)
    disc(o, black, x - 0.075, r * 0.5, 0.044, 6)
  }
  const cover = part('housing', -1.42, -3.48)
  ring(cover, cast, 0, 1.08, 0.38, 0.55)
  ring(cover, silver, 0.24, 1.22, 1.01, 0.15)
  ring(cover, steel, 0.31, 1.06, 0.96, 0.04)
  ring(cover, cast, -0.29, 0.89, 0.41, 0.26)
  ring(cover, nickel, -0.415, 0.77, 0.53, 0.056)
  ring(cover, silver, -0.45, 0.58, 0.4, 0.1)
  ring(cover, cast, -0.72, 0.441, 0.332, 0.6)
  ring(cover, steel, -0.75, 0.338, 0.318, 0.57)
  ring(cover, black, -0.36, 0.34, 0.31, 0.06)
  for (const x of [-0.98, -0.84, -0.51]) ring(cover, silver, x, 0.478, 0.406, 0.067)
  radial(cover, 14, (g) => {
    box(g, cast, -0.388, 0.739, 0, 0.15, 0.476, 0.068, 0.025).rotation.z = -0.29
  })
  radial(
    cover,
    6,
    (g) => {
      box(g, cast, 0.055, 1.08, 0, 0.5, 0.4, 0.32, 0.064)
      const lug = group(g, 0, 1.225)
      ring(lug, silver, 0, 0.158, 0.085, 0.52, 32)
      bolt(lug, -0.26, 0.114)
    },
    0.33,
  )
  const pipe = group(cover, -0.04, 0.78, 0.7)
  pipe.rotation.z = 1.44
  ring(pipe, cast, 0.32, 0.358, 0.235, 0.91)
  ring(pipe, nickel, 0.28, 0.249, 0.225, 0.93)
  ring(pipe, silver, 0.778, 0.405, 0.24, 0.112)
  ring(pipe, cast, 0.572, 0.387, 0.301, 0.073)
  ring(pipe, steel, 0.813, 0.3, 0.243, 0.028)
  const seal = part('housing', -1.07, -2.62)
  put(seal, new T.TorusGeometry(1.012, 0.052, 14, 92), rubber).rotation.y = PI / 2
  const fan = part('impeller', -0.82, -1.855)
  ring(fan, blue2, 0.118, 1.006, 0.155, 0.14)
  ring(fan, blue, 0.057, 0.998, 0.153, 0.045)
  ring(fan, blue, -0.08, 0.31, 0.145, 0.38)
  ring(fan, silver, -0.27, 0.184, 0.128, 0.05)
  radial(fan, 10, (g) => {
    const blade = new T.Shape()
    blade.moveTo(0.25, -0.01)
    blade.bezierCurveTo(0.47, 0.02, 0.71, 0.18, 0.84, 0.5)
    blade.lineTo(0.79, 0.552)
    blade.bezierCurveTo(0.63, 0.239, 0.446, 0.14, 0.245, 0.093)
    blade.closePath()
    const vane = put(
      g,
      new T.ExtrudeGeometry(blade, {
        depth: 0.265,
        bevelSegments: 3,
        bevelSize: 0.014,
        bevelThickness: 0.016,
      }),
      blue,
      0.022,
    )
    vane.rotation.order = 'ZXY'
    vane.rotation.y = -PI / 2
  })
  const core = part('rotor', -0.16, -0.475)
  disc(core, silver, -0.312, 0.108, 1.78)
  ring(core, steel, -1.11, 0.112, 0.1, 0.045)
  for (const sign of [-1, 1]) {
    ring(core, nickel, sign * 0.46, 0.46, 0.112, 0.13)
    ring(core, silver, sign * 0.52, 0.31, 0.11, 0.08)
    ring(core, steel, sign * 0.564, 0.212, 0.12, 0.028)
  }
  disc(core, steel, 0, 0.428, 0.86)
  radial(core, 10, (g) => box(g, nickel, 0, 0.434, 0, 0.741, 0.053, 0.219, 0.018))
  for (let i = 0; i < 5; i++) ring(core, silver, -0.32 + 0.16 * i, 0.477, 0.452, 0.03)
  const coil = part('rotor', 0.04, 0.74)
  ring(coil, steel, 0, 1.07, 0.883, 0.78)
  for (let i = 0; i < 16; i++) ring(coil, i % 2 ? steel : nickel, -0.37 + 0.049 * i, 1.09, 1.035, 0.035)
  radial(coil, 12, (g) => {
    box(g, black, 0, 0.779, 0, 1.11, 0.408, 0.344, 0.043)
    box(g, copper, 0, 0.778, 0, 1.21, 0.357, 0.313, 0.08)
    for (let i = 0; i < 9; i++) {
      const wire = box(g, i % 4 ? copper : brass, 0, 0.64 + i * 0.035, 0, 1.247, 0.026, 0.325, 0.013)
      wire.scale.z = 0.97
    }
    box(g, steel, 0, 0.553, 0, 0.86, 0.078, 0.26, 0.02)
  })
  const board = part('board', 0.76, 2.13)
  disc(board, pcb, 0, 0.975, 0.082, 80)
  ring(board, brass, -0.04, 0.95, 0.94, 0.01)
  radial(board, 24, (g, i) => {
    const r = 0.62 + (i % 3) * 0.07
    box(g, brass, -0.046, r, 0, 0.01, 0.33, 0.011)
    box(g, white, -0.046, 0.901, 0, 0.011, 0.033, 0.026)
    if (i % 3 === 0) {
      const cap = group(g, 0, 0.795)
      disc(cap, chip, -0.128, 0.104, 0.18, 24)
      disc(cap, silver, -0.22, 0.087, 0.014, 24)
    } else {
      box(g, chip, -0.084, r, 0, 0.08, 0.134, 0.116)
      box(g, silver, -0.074, r + 0.081, 0, 0.047, 0.03, 0.095)
    }
  })
  box(board, chip, -0.09, 0, 0, 0.108, 0.557, 0.557, 0.02)
  radial(board, 4, (g) => {
    for (let i = 0; i < 11; i++) box(g, silver, -0.077, 0.314, -0.235 + 0.047 * i, 0.05, 0.101, 0.024)
  })
  box(board, black, -0.12, 0.242, 0.958, 0.3, 0.48, 0.352, 0.04)
  for (let i = 0; i < 5; i++) box(board, brass, -0.28, 0.07 + i * 0.08, 0.957, 0.059, 0.038, 0.232)
  const back = part('housing', 1.33, 3.54)
  ring(back, steel, 0, 1.109, 0.975, 1.23)
  ring(back, silver, -0.597, 1.206, 0.974, 0.14)
  ring(back, black, -0.677, 1.07, 0.99, 0.043)
  ring(back, nickel, 0.582, 1.162, 0.966, 0.128)
  disc(back, steel, 0.65, 1.019, 0.15)
  disc(back, black, 0.733, 0.876, 0.059)
  radial(back, 32, (g) => box(g, steel, 0.016, 1.125, 0, 0.974, 0.144, 0.063, 0.029), 0.043)
  radial(
    back,
    6,
    (g) => {
      const tube = group(g, 0, 1.194)
      ring(tube, cast, 0.0, 0.108, 0.072, 1.29, 30)
      bolt(tube, -0.677, 0.1)
    },
    0.33,
  )
  box(back, black, 0.36, 1.226, 0, 0.68, 0.465, 0.699, 0.077)
  box(back, steel, 0.36, 1.424, 0, 0.698, 0.12, 0.708, 0.04)
  for (let i = 0; i < 5; i++) box(back, black, 0.145 + i * 0.106, 1.47, 0, 0.055, 0.052, 0.587)
  const mounting = part('bracket', 1.28, 3.52)
  box(mounting, cast, 0, -1.256, 0, 1.28, 0.138, 1.64, 0.055)
  for (const side of [-1, 1]) {
    box(mounting, cast, 0, -1.028, 0.6 * side, 1.036, 0.433, 0.14, 0.038)
    box(mounting, nickel, 0, -1.278, 0.976 * side, 1.237, 0.103, 0.656, 0.049)
    for (const x of [-0.41, 0.41]) {
      const foot = group(mounting, x, -1.22, 1.075 * side)
      foot.rotation.z = -PI / 2
      ring(foot, silver, 0, 0.114, 0.069, 0.061, 30)
      disc(foot, black, 0, 0.08, 0.031, 30)
    }
  }
  parts.forEach(({ g }) => bake(g))
  function position(explode: number) {
    parts.forEach(({ g, start, end }) => (g.position.x = T.MathUtils.lerp(start, end, explode)))
  }
  return { root, position, parts }
}
