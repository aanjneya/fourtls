import * as T from 'three'
import {
  sheet,
  local,
  label,
  aura,
  bead,
  mint,
  blue,
  amber,
  white,
  line,
  code,
  s,
  mix,
  wheel,
  tau,
  type Ctx,
} from './ink'

function surface(image: HTMLImageElement | HTMLCanvasElement, w = 16, h = 9) {
  const map = new T.Texture(image)
  map.colorSpace = T.SRGBColorSpace
  map.needsUpdate = true
  map.anisotropy = 8
  const m = new T.MeshBasicMaterial({ map, transparent: true, side: T.DoubleSide, depthWrite: false })
  return new T.Mesh(new T.PlaneGeometry(w, h), m)
}
function plate(index: number, port: HTMLCanvasElement) {
  const c = sheet()
  c.fillStyle = index === 1 ? '#101010' : '#161616'
  c.fillRect(0, 0, 1920, 1080)
  if (!index) c.drawImage(port, 0, 0, 1920, 1080)
  else {
    for (let i = 0; i < 2000; i += 45) {
      line(c, 0, i, 1920, i, '#d2d2d229')
      line(c, i, 0, i, 1080, '#d2d2d229')
    }
    aura(c, 1000, 520, 790, index === 2 ? '#252525' : '#2f2f2f', 0.4)
    if (index === 1) wheel(c, 960, 530, 334, -0.15, mint)
    else {
      const labels = ['Ingest', 'Risk', 'Planner', 'Negotiation']
      for (let i = 0; i < 4; i++) {
        const x = 320 + 420 * i
        for (let n = 0; n < 37; n++) {
          const y = 540 + (n - 18) * 19
          c.strokeStyle = '#c5c5c577'
          c.lineWidth = 2
          c.beginPath()
          c.moveTo(x - 275, y)
          c.bezierCurveTo(x - 90, y, x - 145, 540, x, 540)
          c.stroke()
          c.beginPath()
          c.moveTo(x, 540)
          c.bezierCurveTo(x + 145, 540, x + 90, y, x + 275, y)
          c.stroke()
        }
        aura(c, x, 540, 158, blue, 0.58)
        bead(c, x, 540, 42, '#393939')
        bead(c, x, 540, 22, white)
        label(c, labels[i], x, 960, 42, white, 'center')
      }
    }
    if (index === 1)
      for (const [x, name] of [
        [315, 'Supplier'],
        [1605, 'Buyer'],
      ] as const) {
        for (let i = 0; i < 7; i++) {
          line(c, x - 135, 283 + i * 85, x + 140 - i * 18, 283 + i * 85, mint + 'aa', 13)
          line(c, x, 283 + i * 85, 960, 540, mint + '66', 2)
        }
        label(c, name, x, 960, 44, white, 'center')
      }
  }
  c.strokeStyle = [amber, mint, blue][index]
  c.lineWidth = 8
  c.strokeRect(0, 0, 1920, 1080)
  return surface(c.canvas)
}

export function createPlanes(
  renderer: T.WebGLRenderer,
  home: HTMLImageElement,
  decision: HTMLImageElement,
  port: HTMLCanvasElement,
  pump: HTMLCanvasElement,
) {
  const world = new T.Scene(),
    group = new T.Group()
  const camera = new T.PerspectiveCamera(40, 16 / 9, 0.06, 110)
  const z = 4.5 / Math.tan((20 * Math.PI) / 180)
  camera.position.z = z
  world.add(group)
  const planes = [plate(0, port), plate(1, port), plate(2, port)]
  const reverseBase = surface(pump)
  planes.forEach((plane, i) => {
    group.add(plane)
    plane.renderOrder = i + 1
  })
  const grid = new T.GridHelper(100, 100, 0x363636, 0x222222)
  grid.position.set(0, -5, -5)
  world.add(grid)
  grid.material.transparent = true
  grid.material.opacity = 0.26
  const cables: T.Line[] = []
  const sparks: T.Mesh[] = []
  for (let i = 0; i < 28; i++) {
    const x = ((i % 7) - 3) * 2.12,
      y = (Math.floor(i / 7) - 1.5) * 2.22
    const path = new T.BufferGeometry().setFromPoints([new T.Vector3(x, y, -4.1), new T.Vector3(x, y, 4.1)])
    const cable = new T.Line(
      path,
      new T.LineBasicMaterial({ color: 0x96edff, transparent: true, opacity: 0.43, depthWrite: false }),
    )
    group.add(cable)
    cable.renderOrder = 5
    cables.push(cable)
    const spark = new T.Mesh(
      new T.SphereGeometry(0.052, 10, 8),
      new T.MeshBasicMaterial({ color: 0xe9ffff, transparent: true, depthWrite: false }),
    )
    spark.position.set(x, y, 0)
    group.add(spark)
    spark.renderOrder = 6
    sparks.push(spark)
  }
  const fragments = [home, decision].map((image) =>
    [
      [0, 0, 1920, 150],
      [0, 150, 1080, 535],
      [0, 685, 1080, 257],
      [1080, 150, 840, 792],
      [0, 942, 1920, 138],
    ].map(([x, y, w, h], i) => {
      const part = surface(image, w / 120, h / 120)
      const map = part.material.map!
      map.repeat.set(w / 1920, h / 1080)
      map.offset.set(x / 1920, 1 - (y + h) / 1080)
      part.renderOrder = 10 + i
      group.add(part)
      return { part, x: (x + w / 2 - 960) / 120, y: (540 - y - h / 2) / 120 }
    }),
  )
  const map = planes[0].material.map
  return (c: Ctx, q: number, reverse = false) => {
    const split = s(0.095, 0.41, q),
      tilt = s(0.135, 0.435, q),
      dive = s(0.754, 1, q)
    const reveal = tilt * (1 - dive)
    const expansion = s(0.2, 0.48, q) * (1 - s(0.8, 1, q))
    group.rotation.set(-1.178 * reveal, (-0.29 + 0.24 * q) * reveal, (-0.68 + q * 1.04) * reveal, 'YXZ')
    group.position.set(3.41 * reveal, 0.1 * reveal, -10.65 * reveal)
    const push = reverse ? 0 : s(0, 0.11, q) * (1 - s(0.104, 0.315, q))
    camera.position.set(-4.64 * push, -1.47 * push, z - 8.94 * push)
    planes[0].material.map = reverse ? reverseBase.material.map : map
    planes[0].rotation.x = reverse ? 0.39 * reveal : 0
    planes.forEach((plane, i) => {
      plane.position.z = (i - 1) * 4.1 * expansion - 0.03
      plane.material.opacity = i === 0 ? 1 : (0.83 - 0.05 * i) * s(0.125, 0.33, q) * (1 - s(0.77, 0.94, q))
    })
    cables.forEach((cable, i) => {
      cable.scale.z = expansion
      ;(cable.material as T.LineBasicMaterial).opacity = 0.36 * reveal
      sparks[i].position.z = (((q * (3.25 + (i % 3) * 0.4) + i * 0.68) % 1) - 0.5) * 8.2 * expansion
      ;(sparks[i].material as T.MeshBasicMaterial).opacity = reveal
    })
    fragments.forEach((set, n) =>
      set.forEach(({ part, x, y }, i) => {
        part.visible = n === Number(reverse) && split < 1
        part.position.set(
          x + [-2, -10, -14, 12, 2][i] * split,
          y + [10, 5, -4, 4, -10][i] * split,
          [5, 6, 9, 7, 3][i] * split,
        )
        part.rotation.set((i % 2 ? 0.28 : -0.55) * split, (i - 1.6) * split * 0.44, 0.2 * split * (i - 2))
        part.material.opacity = 1 - s(0.26, 0.401, q)
      }),
    )
    renderer.setClearColor(0x000000)
    renderer.render(world, camera)
    c.drawImage(renderer.domElement, 0, 0)
    local(c, s(0.28, 0.37, q) * (1 - s(0.785, 0.86, q)), () => {
      const shade = c.createLinearGradient(0, 0, 660, 0)
      shade.addColorStop(0, '#000000d0')
      shade.addColorStop(1, '#00000000')
      c.fillStyle = shade
      c.fillRect(0, 0, 660, 1080)
      const items = reverse
        ? ['Rev. B on file', 'New orders need C', 'Compare again']
        : ['Physical supply', 'Intelligence', 'Agent actions']
      const desc = reverse
        ? ['Guangzhou quote', '14 DEC 2026', 'BUYER REVIEW']
        : ['IMPELLER  /  3 PUMPS', 'CMP-ECP-003', 'ORDER  /  TERMS']
      for (let i = 0; i < 3; i++) {
        const y = 540 + (1 - i) * 229
        const point = new T.Vector3(-7.45, 0, (i - 1) * 4.1 * expansion)
          .applyMatrix4(group.matrixWorld)
          .project(camera)
        const ax = (point.x + 1) * 960,
          ay = (1 - point.y) * 540
        const tone = [amber, mint, blue][i]
        code(c, desc[i], 102, y - 41, tone, 'left', 22)
        label(c, items[i], 100, y + 12, 49, white)
        line(c, 102, y + 61, 522, y + 61, tone + '99', 1.5)
        line(c, 522, y + 61, ax, ay, tone + '99', 1.5)
        bead(c, ax, ay, 5, tone)
      }
    })
    local(c, 0.19 * Math.exp(-((q - 0.135) ** 2) / 0.00072), () => {
      c.fillStyle = '#d9d9d9'
      c.fillRect(0, 0, 1920, 1080)
    })
  }
}
