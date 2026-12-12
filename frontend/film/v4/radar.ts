import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import {
  type Ctx,
  local,
  label,
  code,
  s,
  mix,
  aura,
  bead,
  line,
  mint,
  light,
  white,
  amber,
  tau,
} from '../ink'
import { radar as report } from '../../../launch/v4/scout.json'

// Product risk to shared route. Local coordinates in the port are schematic.
// The same physical axis carries the spinner, scanner and port beacon.
export function createRadar() {
  const renderer = new T.WebGLRenderer({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  })
  renderer.setSize(1920, 1080, false)
  renderer.setClearColor(0, 0)
  const scene = new T.Scene()
  const env = new T.PMREMGenerator(renderer)
  scene.environment = env.fromScene(new RoomEnvironment(), 0.06).texture
  scene.environmentIntensity = 0.44
  const camera = new T.PerspectiveCamera(36, 16 / 9, 0.1, 250)
  const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
  const project = (x: number, y: number, z: number) => {
    const p = v(x, y, z).project(camera)
    return [(1 + p.x) * 960, (1 - p.y) * 540] as const
  }
  const lightA = new T.DirectionalLight('#fff8eb', 3.3)
  lightA.position.set(1, 5, 4)
  const back = new T.DirectionalLight('#adfedf', 3.3)
  back.position.set(-4, 1, -1)
  scene.add(lightA, back)
  const wheel = new T.Group()
  const port = new T.Group()
  scene.add(wheel, port)
  const alloy = new T.MeshStandardMaterial({
    color: '#5d746e',
    roughness: 0.27,
    metalness: 0.78,
    side: T.DoubleSide,
  })
  const nickel = new T.MeshStandardMaterial({
    color: '#deddda',
    roughness: 0.26,
    metalness: 0.84,
  })
  const outline = new T.MeshBasicMaterial({ color: mint })
  const bearing = (inner: number, outer: number, base: number, height: number, mat: T.Material) => {
    const points = [
      [inner, base],
      [outer - 0.06, base],
      [outer, base + 0.04],
      [outer, base + height - 0.04],
      [outer - 0.05, base + height],
      [inner + 0.03, base + height],
      [inner, base + height - 0.03],
      [inner, base],
    ]
    const geo = new T.LatheGeometry(
      points.map(([x, y]) => new T.Vector2(x, y)),
      160,
    )
    wheel.add(new T.Mesh(geo, mat))
  }
  bearing(0.38, 3.35, -0.3, 0.28, alloy)
  bearing(0.35, 0.82, -0.24, 1.02, nickel)
  bearing(0.47, 0.67, 0.775, 0.065, alloy)
  bearing(3.21, 3.35, -0.13, 0.06, outline)
  for (let i = 0; i < 10; i++) {
    const p = new T.Shape()
    p.moveTo(0.74, 0)
    p.bezierCurveTo(1.37, 0.3, 1.44, 1.76, 2.52, 2.04)
    p.lineTo(2.4, 2.15)
    p.bezierCurveTo(1.33, 1.85, 1.23, 0.49, 0.73, 0.15)
    p.closePath()
    const geo = new T.ExtrudeGeometry(p, {
      bevelEnabled: true,
      bevelSegments: 3,
      bevelSize: 0.034,
      bevelThickness: 0.033,
      depth: 0.61,
    })
    geo.rotateX(-Math.PI / 2)
    geo.rotateY((i * tau) / 10)
    wheel.add(new T.Mesh(geo, alloy))
  }
  const stacks: T.BufferGeometry[] = []
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, tint: string, rz = 0) => {
    const g = new T.BoxGeometry(w, h, d)
    g.rotateZ(rz)
    g.translate(x, y, z)
    const col = new T.Color(tint)
    const attr = new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3)
    for (let i = 0; i < attr.count; i++) attr.setXYZ(i, col.r, col.g, col.b)
    g.setAttribute('color', attr)
    stacks.push(g)
  }
  let seed = 217
  const noise = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < 520; i++) {
    let x = (noise() - 0.5) * 53,
      z = noise() * 17 - 12.5
    if (Math.abs(x) < 4.4 || (Math.abs(x) < 11 && z < 1.6)) continue
    const h = 0.14 + noise() ** 2 * 0.65
    box(x, h * 0.5, z, 0.45 + noise(), h, 0.19 + noise() * 0.3, '#222726')
  }
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 3; j++) {
        const x = sx * (3.25 + i * 0.61),
          z = -4.5 + 0.58 * j
        box(x, 0.35, z, 0.51, 0.7, 0.5, i % 2 ? '#3a4643' : '#515d59')
        box(x, 0.72, z, 0.48, 0.04, 0.48, '#849b92')
      }
    for (let i = 0; i < 16; i++)
      for (let j = 0; j < 4; j++) {
        const x = sx * (4.7 + i * 0.82),
          z = 2.28 + 0.5 * j
        const h = 0.15 + 0.16 * Math.floor(noise() * 3)
        box(x, h / 2, z, 0.79, h, 0.35, ['#24322d', '#455d53', '#353534', '#845b36'][Math.floor(noise() * 4)])
      }
  }
  for (const z of [1.73, 3.28]) {
    for (const x of [-1, 1]) {
      box(x, 0.92, z, 0.095, 1.74, 0.095, '#cf8a3c', x * 0.34)
      box(x * 0.72, 2.05, z, 0.08, 1.27, 0.09, '#e2a04c')
      box(0, 1.74, z, 3.35, 0.13, 0.12, '#ffc075')
      box(0, 2.15, z, 2.74, 0.045, 0.045, '#c7beb2', 0.34 * x)
    }
  }
  box(0, 0.01, 4.42, 36, 0.12, 0.08, '#e9b179')
  for (let i = 0; i < 48; i++) {
    box(-6 + i * 0.25, 0.23, 5.16, 0.237, 0.45, 0.82, i % 3 ? '#3a514b' : '#9b795a')
  }
  box(0, 0.04, 5.14, 12.42, 0.24, 1.02, '#272b2c')
  box(-5.71, 0.56, 5.14, 0.66, 0.82, 0.85, '#dcd3bd')
  const buildings = mergeGeometries(stacks)
  port.add(
    new T.Mesh(
      buildings,
      new T.MeshStandardMaterial({
        vertexColors: true,
        metalness: 0.32,
        roughness: 0.62,
      }),
    ),
  )
  const start = (side: number) => v(side * 5.2, 0.7, -3.97)
  const paths = [-1, 1].map(
    (side) =>
      new T.CatmullRomCurve3([
        start(side),
        v(side * 4.86, 0.24, -3),
        v(side * 2.7, 0.12, -2.14),
        v(side * 2.68, 0.18, -0.34),
        v(side * 0.5, 0.25, 0.5),
        v(0, 0.2, 1.18),
        v(0, 0.19, 4.1),
      ]),
  )
  const traces = paths.map((path) => {
    const geo = new T.TubeGeometry(path, 140, 0.036, 10, false)
    const obj = new T.Mesh(geo, new T.MeshBasicMaterial({ color: mint }))
    port.add(obj)
    return geo
  })
  function ring(c: Ctx, x: number, y: number, r: number, col: string, w: number, a = 1) {
    c.strokeStyle = col
    c.lineWidth = w
    c.beginPath()
    c.arc(x, y, r, -tau / 4, -tau / 4 + tau * a)
    c.stroke()
  }
  return (c: Ctx, t: number) => {
    const fade = s(4.2, 5.69, t)
    const dolly = s(7.46, 10.38, t)
    const lower = s(4.52, 8.35, t)
    const a = 1.04 - 0.37 * s(0, 4.74, t) + 0.58 * s(4.82, 5.66, t) - 0.52 * lower
    const radius = mix(14.5, 20.2, fade) - 7.7 * dolly
    const pan = mix(4.16, 0, s(3.91, 5.63, t))
    const z = 4.2 * dolly
    camera.position.set(pan + 1.65 * Math.sin(t * 0.53), radius * Math.sin(a), z + radius * Math.cos(a))
    camera.lookAt(pan, 0.18, z)
    camera.updateMatrixWorld()
    wheel.rotation.y = -0.51 * t - 0.98 * fade
    wheel.scale.setScalar((1 - fade) * (1 + 0.046 * t))
    wheel.visible = fade < 0.999
    port.scale.y = s(4.99, 5.86, t)
    port.visible = t > 5
    lightA.position.x = 6 * Math.sin(0.93 * t)
    const progress = s(5.83, 8.93, t)
    traces.forEach((g) => g.setDrawRange(0, Math.floor(progress * 140) * 60))
    renderer.render(scene, camera)
    const [ox, oy] = project(0, 0, 0)
    aura(c, ox, oy, 900, '#495f56', 0.22)
    const cx = mix(ox, 960, fade)
    const cy = mix(oy, 540, fade)
    // Etched range marks become a perspective grid on the terminal floor.
    local(c, s(4.5, 5.67, t), () => {
      for (let j = -38; j <= 38; j++) {
        line(c, ...project(0.75 * j, 0, -13), ...project(0.75 * j, 0, 11), '#93ac9a25', 1)
        if (Math.abs(j) < 16)
          line(c, ...project(-38, 0, j * 0.75), ...project(38, 0, j * 0.75), '#93ac9a25', 1)
      }
    })
    local(c, 1 - s(4.03, 5.37, t), () => {
      for (let j = 1; j <= 4; j++) ring(c, cx, cy, 116 * j + 3.8 * t, '#c7f5de2b', 1.65)
      for (let j = 0; j < 144; j++) {
        const a = (j * tau) / 144 + 0.06 * t
        const r = 468 + 3.8 * t
        const d = j % 12 === 0 ? 23 : 9
        line(
          c,
          cx + r * Math.cos(a),
          cy + r * Math.sin(a),
          cx + (r + d) * Math.cos(a),
          cy + (r + d) * Math.sin(a),
          '#d9ffe879',
          1.5,
        )
      }
    })
    c.drawImage(renderer.domElement, 0, 0)
    local(c, 1 - s(3.92, 4.74, t), () => {
      const b = 1.85 * t
      const grad = c.createConicGradient(b, cx, cy)
      grad.addColorStop(0, '#83e2ba00')
      grad.addColorStop(0.83, '#83e2ba00')
      grad.addColorStop(1, '#83e2ba58')
      c.fillStyle = grad
      c.beginPath()
      c.arc(cx, cy, 466 + 3.8 * t, 0, tau)
      c.fill()
      line(c, cx, cy, cx + Math.cos(b) * (466 + 3.8 * t), cy + Math.sin(b) * (466 + 3.8 * t), mint, 2)
      local(c, s(0.06, 0.68, t), () => {
        const x = 1070 - 9 * t
        code(c, 'SHORTAGE RADAR', x, 281, mint, 'left', 31)
        label(c, 'Impeller risk', x, 379, 73)
        label(c, report.partPoints.toFixed(1), x - 7, 544, 173, white)
        label(c, '/ 100', x + 359, 566, 74, light)
        for (let j = 0; j < 100; j++) {
          c.fillStyle = j < report.partPoints * s(0.3, 1.8, t) ? mint : '#4f5352'
          c.fillRect(x + 6.6 * j, 676, 3.5, j % 10 ? 20 : 34)
        }
        label(c, 'Higher scores mean more risk', x, 835, 33, light)
        label(c, 'Internal grade ' + report.partGrade + '    ·    Two sources', x, 769, 38, mint)
      })
    })
    local(c, s(5, 5.73, t), () => {
      for (const [i, name] of ['Dongguan', 'Guangzhou'].entries()) {
        const { x, y, z } = start(i ? 1 : -1)
        const [u, h] = project(x, y, z)
        const alpha = 1 - s(7.6, 8.17, t)
        local(c, alpha, () => {
          line(c, u, h, u, h - 84, white, 1.5)
          bead(c, u, h, 8, mint)
          aura(c, u, h, 52, mint, 0.7)
          label(c, name, u, h - 133, 50, white, 'center')
          label(c, (i ? '40' : '60') + '% of volume', u, h - 79, 33, mint, 'center')
        })
        for (let j = 0; j < 6; j++) {
          const l = progress - j * 0.025
          if (l < 0) continue
          const pt = paths[i].getPointAt(l)
          const [dx, dy] = project(pt.x, pt.y + 0.06, pt.z)
          aura(c, dx, dy, 29, mint, 0.46 - j * 0.067)
          bead(c, dx, dy, 7 - j, mint)
        }
      }
      const [px, py] = project(0, 0.21, 4.1)
      const warning = s(7.63, 8.42, t)
      local(c, warning, () => {
        aura(c, px, py, 150, amber, 0.4)
        for (let j = 0; j < 4; j++) {
          const p = ((t + 2) * 0.79 + j / 4) % 1
          local(c, 1 - p, () => ring(c, px, py, 14 + p * 247, amber, 3))
        }
        bead(c, px, py, 12, amber)
        local(c, s(7.98, 8.47, t), () => {
          const g = c.createLinearGradient(0, 0, 0, 500)
          g.addColorStop(0, '#040404')
          g.addColorStop(0.58, '#040404fc')
          g.addColorStop(1, '#04040400')
          c.fillStyle = g
          c.fillRect(0, 0, 1920, 500)
        })
        local(c, s(8.31, 8.85, t), () => {
          label(c, 'Yantian', 960, 156, 92, white, 'center')
          label(c, 'One port for every impeller', 960, 253, 45, amber, 'center')
        })
      })
    })
  }
}
