// Walter subscription scenarios. Eurostat SBS, 2024 (EU enterprises, rounded).
// Destatis Unternehmensregister, 2025, section C (German legal units by size).
import { feature } from 'topojson-client'
import type { Topology, GeometryCollection } from 'topojson-specification'
import atlas from 'world-atlas/countries-50m.json'
import {
  type Ctx,
  local,
  label,
  code,
  mix,
  bead,
  line,
  aura,
  white,
  mint,
  amber,
  light,
  pi,
  tau,
  s,
} from '../ink'

const { sin, cos, sqrt } = Math
const eu = 2_200_000
const german = 46_515 + 16_175 + 4_591
const goal = 200
const price = 490
const annual = price * 12
const fmt = (n: number) => n.toLocaleString('en-US')
const tiers = [
  {
    tag: 'TAM',
    value: '€' + ((annual * eu) / 1e9).toFixed(1) + 'bn',
    detail: 'EU  ·  About 2.2 million manufacturers',
    r: 414,
    color: '#f2f4f3',
  },
  {
    tag: 'SAM',
    value: '€' + ((annual * german) / 1e6).toFixed(1) + 'm',
    detail: 'Germany  ·  ' + fmt(german) + ' firms with 10+ staff',
    r: 310,
    color: mint,
  },
  {
    tag: 'SOM',
    value: '€' + ((annual * goal) / 1e6).toFixed(3) + 'm',
    detail: 'Year 3 target  ·  ' + goal + ' paying plants',
    r: 188,
    color: amber,
  },
]

// Lambert azimuthal equal-area, centered on Germany. Exclude distant
// territories from this view. The particles illustrate the footprint only.
function geography() {
  const ids =
    '040 056 100 191 196 203 208 233 246 250 276 300 348 372 380 428 440 442 470 528 616 620 642 703 705 724 752'.split(
      ' ',
    )
  const topology = atlas as unknown as Topology<{ countries: GeometryCollection }>
  const paths = [new Path2D(), new Path2D()]
  const p0 = (51.1 * pi) / 180
  for (const id of ids) {
    const g = topology.objects.countries.geometries.find((v) => v.id === id)
    if (!g) throw Error('Missing EU country ' + id)
    const map = feature(topology, g)
    if (map.type !== 'Feature' || !['Polygon', 'MultiPolygon'].includes(map.geometry.type))
      throw Error('Missing EU geometry')
    const m = map.geometry
    const path = paths[id === '276' ? 1 : 0]
    const polygons = m.type === 'MultiPolygon' ? m.coordinates : m.type === 'Polygon' ? [m.coordinates] : []
    for (const polygon of polygons) {
      const [lon, lat] = polygon[0][0]
      if (lat < 34 || lon < -12 || lon > 36) continue
      for (const ring of polygon) {
        ring.forEach(([lon, lat], i) => {
          const l = ((lon - 10.4) * pi) / 180,
            b = (lat * pi) / 180
          const k = 1410 * sqrt(2 / (1 + sin(p0) * sin(b) + cos(p0) * cos(b) * cos(l)))
          const x = k * cos(b) * sin(l),
            y = k * (sin(p0) * cos(b) * cos(l) - cos(p0) * sin(b))
          if (i) path.lineTo(x, y)
          else path.moveTo(x, y)
        })
        path.closePath()
      }
    }
  }
  const cvs = document.createElement('canvas')
  cvs.width = cvs.height = 1024
  const probe = cvs.getContext('2d', { willReadFrequently: true })!
  probe.translate(512, 512)
  let state = 76
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
  const pins = paths.map((path, i) => {
    probe.clearRect(-512, -512, 1024, 1024)
    probe.fill(path, 'evenodd')
    const data = probe.getImageData(0, 0, 1024, 1024).data
    const pts = []
    for (let y = i ? -100 : -485; y < (i ? 100 : 376); y += i ? 2.16 : 4.7) {
      for (let x = i ? -75 : -384; x < (i ? 75 : 475); x += i ? 2.16 : 4.7) {
        const X = x + random() * 0.83,
          Y = y + random() * 0.83
        if (data[(512 + Math.floor(X) + 1024 * (512 + Math.floor(Y))) * 4 + 3] < 128) continue
        pts.push({ x: X, y: Y, z: random(), phase: random() * tau, theta: random() * tau, r: sqrt(random()) })
      }
    }
    return pts
  })
  return { paths, pins }
}
const { paths, pins } = geography()
const palette = tiers.map(({ color }) =>
  Array.from(
    { length: 64 },
    (_, i) =>
      color +
      Math.round(7 + 3.9 * i)
        .toString(16)
        .padStart(2, '0'),
  ),
)

function ring(c: Ctx, t: number, i: number, x: number, y: number, d: number) {
  const { r, color } = tiers[i]
  local(c, 1, () => {
    c.translate(x, y)
    c.scale(1, d)
    const grad = c.createConicGradient(t * 0.41 + i, 0, 0)
    ;['18', '86', 'fa', '41', '26', 'cf', '18'].forEach((a, j) => grad.addColorStop(j / 6, color + a))
    aura(c, 0, 0, r * 1.26, color, 0.09)
    for (const offset of [11, 5, 0, -12, -36, -93]) {
      c.lineWidth = offset === 0 ? 4 : 1.75
      c.strokeStyle = offset === 0 ? grad : color + (offset > 0 ? '68' : '37')
      c.beginPath()
      c.arc(0, offset > 0 ? offset * 4 : 0, r + Math.min(offset, 0), 0, tau)
      c.stroke()
    }
    for (let j = 0; j < 180; j++) {
      const a = (tau * j) / 180 + t * 0.13
      const outer = j % 15 ? r + 11 : r + 21
      line(
        c,
        cos(a) * (r + 4),
        sin(a) * (r + 4),
        cos(a) * outer,
        sin(a) * outer,
        color + '72',
        j % 15 ? 1.5 : 3,
      )
    }
  })
  for (let j = 0; j < 3; j++) {
    const a = (j * tau) / 3 + (i === 1 ? -0.61 : 0.55) * t
    const px = x + cos(a) * r,
      py = y + d * r * sin(a)
    aura(c, px, py, 42, color, 0.65)
    bead(c, px, py, 4, white)
  }
}

function wires(c: Ctx, t: number, i: number, x: number, ys: number[], d: number) {
  const { r, color } = tiers[i]
  for (let j = 0; j < 30; j++) {
    const a = (j * tau) / 30 + t * 0.17
    const r0 = tiers[i - 1].r - 8
    const x1 = x + cos(a) * r0,
      x2 = x + cos(a) * r,
      y1 = ys[i - 1] + sin(a) * d * r0,
      y2 = ys[i] + sin(a) * d * r
    line(c, x1, y1, x2, y2, color + '2a', 1.3)
    const f = (t * 0.62 + 0.137 * j) % 1
    bead(c, mix(x1, x2, f), mix(y1, y2, f), 2.6, color + '9c')
  }
}

export function market(c: Ctx, t: number) {
  const rise = s(4.3, 6.65, t),
    germany = s(8.82, 10.64, t),
    final = s(11.19, 12.27, t)
  const center = 483 + mix(-17, 41, rise) + 16 * sin(t * 0.58)
  const cy = 531 + 8 * cos(0.52 * t) + 123 * rise
  const tilt = 0.105 * sin(t * 0.77 - 0.9) * (1 - rise)
  const A = cos(tilt),
    B = sin(tilt)
  const k = 0.95 + 1.48 * rise + 0.043 * sin(t * 0.96)
  const d = 0.235 + 0.025 * cos(t * 0.85)
  const ys = [267 - 14 * germany - 20 * final, 624 - 148 * final, 724]
  const strength = [s(5.15, 6.48, t), germany, final]
  c.fillStyle = '#000'
  c.fillRect(0, 0, 1920, 1080)
  local(c, 1 - s(15.56, 16, t), () => {
    aura(c, center, 484, 662, '#2b4240', 0.24)
    for (let j = 0; j < 300; j++) {
      const a = j * 0.631 + t * (0.04 + sin(j) * 0.016)
      const r = 419 + 148 * sin(j * 0.92) + 64 * cos(j * 81)
      bead(c, center + cos(a) * r, 469 + sin(a) * r, 1.22 + 0.56 * cos(t + j * 7), '#e1e3e445')
    }
    for (let i = 0; i < 3; i++)
      local(c, strength[i], () => {
        if (i > 0) wires(c, t, i, center, ys, d)
        ring(c, t, i, center, ys[i], d)
      })
    for (let i = 0; i < 2; i++) {
      const start = i ? 8.48 : 4.23,
        stop = i ? 10.3 : 6.16
      const a = s(start, stop, t)
      const color = tiers[i].color
      const { r } = tiers[i]
      const path = paths[i]
      const h = i ? k : 0.95 + 0.043 * sin(t * 0.96) + 0.08 * rise
      local(c, (1 - s(start, (stop + start) / 2, t)) * s(0.02, 0.84, t), () => {
        c.translate(center, cy)
        c.rotate(tilt)
        c.scale(h, h)
        c.strokeStyle = color + (i ? 'cd' : '87')
        c.lineWidth = 1.5 / h
        c.stroke(path)
        c.clip(path, 'evenodd')
        const y = i ? mix(-115, 137, s(5.62, 8.52, t)) : mix(-495, 561, s(0.42, 4.2, t))
        const tail = i ? 73 : 137
        const gradient = c.createLinearGradient(0, y - tail, 0, y)
        gradient.addColorStop(0, mint + '00')
        gradient.addColorStop(1, mint + '61')
        c.fillStyle = gradient
        c.fillRect(-493, y - tail, 985, tail)
        line(c, -493, y, 496, y, mint, 2 / h)
      })
      c.save()
      c.globalCompositeOperation = 'lighter'
      for (let j = 0; j < pins[i].length; j++) {
        const p = pins[i][j]
        const b = s(start, stop, t - 0.63 * p.z),
          launch = 1 - s(-0.13, 0.77, t - 0.39 * p.z)
        const phase = t * 0.17 + p.theta + 0.063 * t * p.z
        const px = center + h * (A * p.x - B * p.y),
          py = cy + h * (B * p.x + A * p.y)
        const wave = sin(p.phase + 1.8 * t)
        const focus = p.r * (r - 12)
        const u =
          mix(px, center + focus * cos(phase), b) +
          42 * sin(p.phase) * sin(pi * b) +
          launch * (px - center) * 0.42
        const v =
          mix(py, ys[i] + d * focus * sin(phase) + 5 * wave, b) - 142 * p.z * sin(pi * b) + launch * 331
        const soft = 0.6 + 0.19 * wave + 0.2 * p.z
        const size = i ? mix(1.1 * h, 2.4, b) + 1.4 * p.z : 1.8 + 1.6 * p.z - 0.92 * a
        c.fillStyle = palette[i][Math.floor(61 * soft * (1 - launch) * (1 - 0.26 * b))]
        c.fillRect(u - size * 0.5, v - size * 0.5, size, size)
      }
      c.restore()
    }
    // Twenty spirals of ten light points mark the 200-site adoption target.
    local(c, final, () => {
      for (let i = 0; i < goal; i++) {
        const n = i % 20
        const f = s(11.6, 12.82, t - 0.45 * (n / 20) - (0.34 * Math.floor(i / 20)) / 10)
        const r = 24 + Math.floor(i / 20) * 16
        const a = (n * tau) / 20 + 0.19 * t + Math.floor(i / 20) * 0.093
        const x = center + cos(a) * mix(287, r, f)
        const y = mix(ys[1], ys[2], f) + sin(a) * d * r
        const size = 2.8 + 0.65 * cos(a + 2 * t)
        aura(c, x, y, size * 6, amber, 0.44)
        bead(c, x, y, size, amber)
        bead(c, x, y, size * 0.57, white)
      }
    })
    const x = 1045
    local(c, s(0, 0.52, t) * (1 - s(4.31, 4.84, t)), () => {
      c.translate(0, 23 - 30 * s(0, 5, t))
      code(c, 'EUROPEAN UNION', x, 260, mint, 'left', 38)
      label(c, '2.2 million', x - 8, 439, 145, white, 'left', 550)
      label(c, 'manufacturing enterprises', x, 571, 53)
      label(c, 'Eurostat  ·  2024 estimate', x, 703, 37, light)
    })
    local(c, s(4.84, 5.35, t), () => {
      c.translate(0, (1 - s(5.53, 7.11, t)) * 287)
      label(c, '€' + price + ' per plant per month', x, 102, 52)
      label(c, 'Proposed price  ·  One plant per firm', x, 173, 39, light)
    })
    local(c, s(6.43, 7.15, t), () => {
      label(c, 'Annual subscription estimates', x, 845, 37, light)
      label(c, 'Eurostat 2024  ·  Destatis 2025', x, 898, 32, light)
    })
    tiers.forEach(({ detail, tag, color, r, value }, i) => {
      const start = [6.25, 9.78, 12.23][i]
      const visible = s(start, start + 0.57, t)
      local(c, visible, () => {
        const y = [385 - 33 * germany - 60 * final, 605 - 136 * final, 645][i] + 22 * (1 - visible)
        const bx = center + r,
          by = ys[i]
        const dx = x + 29 * (1 - visible)
        aura(c, bx, by, 38, color, 0.58)
        bead(c, bx, by, 5, color)
        line(c, bx, by, bx + 26, by, color + 'b5', 1.6)
        line(c, bx + 26, by, dx - 74, y, color + 'b5', 1.6)
        line(c, dx - 74, y, dx - 23, y, color + 'b5', 1.6)
        code(c, tag, dx, y, color, 'left', 39)
        label(c, value, dx + 128, y, 106, color, 'left', 530)
        label(c, detail, dx, y + 87, 39, white)
      })
    })
  })
}
