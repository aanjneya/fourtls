// The same points move from Germany to Walter's opportunity at a proposed price.
// Source, inclusion rules and scenarios are in launch/STRATEGY.md, section C.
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
  tau,
  s,
} from '../ink'

const { sin, cos, sqrt, PI } = Math
const manufacturers = 200623,
  midsize = 16175,
  segment = midsize + 4591
const monthly = 490,
  annual = monthly * 12,
  fit = 0.1,
  plants = 30
const fmt = (n: number) => n.toLocaleString('en-US')
const million = (n: number, d: number) => '€' + (n / 1e6).toFixed(d) + 'm'
const tiers = [
  {
    tag: 'TAM',
    price: million(annual * segment, 1),
    detail: fmt(segment) + ' firms with 50+ employees',
    color: '#f4f4f1',
    r: 417,
  },
  {
    tag: 'SAM',
    price: million(annual * midsize * fit, 2),
    detail: 'Assume 10% of ' + fmt(midsize) + ' midsize firms',
    color: mint,
    r: 295,
  },
  {
    tag: 'SOM',
    price: '€' + fmt(annual * plants),
    detail: 'Year 3 target  ·  30 paying plants',
    color: amber,
    r: 181,
  },
]
// World Atlas defines the silhouette. No point represents a real business address.
function geography() {
  const topology = atlas as unknown as Topology<{
    countries: GeometryCollection
  }>
  const map = feature(
    topology,
    topology.objects.countries.geometries.find((g) => g.id === '276')!,
  )
  if (map.type !== 'Feature' || map.geometry.type !== 'MultiPolygon')
    throw Error('Germany footprint unavailable')
  const path = new Path2D()
  for (const polygon of map.geometry.coordinates)
    for (const ring of polygon) {
      ring.forEach(([lon, lat], i) => {
        const x = (lon - 10.43) * 69,
          y = (51.12 - lat) * 107
        if (i) path.lineTo(x, y)
        else path.moveTo(x, y)
      })
      path.closePath()
    }
  // Sample the outline once. This avoids thousands of point-in-polygon tests per frame.
  const sample = document.createElement('canvas')
  sample.width = 700
  sample.height = 920
  const probe = sample.getContext('2d')!
  probe.translate(350, 460)
  probe.fill(path, 'evenodd')
  const pixels = probe.getImageData(0, 0, 700, 920).data
  let seed = 2026
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const pins = []
  while (pins.length < segment) {
    const x = 700 * rand(),
      y = 920 * rand()
    if (pixels[(Math.floor(x) + 700 * Math.floor(y)) * 4 + 3] < 128) continue
    pins.push({
      x: x - 350,
      y: y - 460,
      a: rand() * tau,
      r: sqrt(rand()),
      depth: rand(),
      phase: rand() * tau,
    })
  }
  return { path, pins }
}
const { path, pins } = geography()
const palette = tiers.map(({ color }) =>
  Array.from(
    { length: 31 },
    (_, i) =>
      color +
      Math.round(10 + i * 7.8)
        .toString(16)
        .padStart(2, '0'),
  ),
)
const L = 532
function plate(c: Ctx, t: number, x: number, y: number, i: number, show: number) {
  const { r, color } = tiers[i]
  const depth = 0.224 + 0.016 * sin(0.57 * t)
  local(c, show, () => {
    c.translate(x, y)
    c.scale(1, depth)
    aura(c, 0, 0, r * 1.35, color, 0.08)
    for (let j = 0; j <= 4; j++) {
      c.beginPath()
      c.arc(0, j * 15, r, 0, tau)
      c.strokeStyle = color + (j ? '38' : 'ba')
      c.lineWidth = j ? 1.8 : 3.3
      c.stroke()
    }
    for (let k = 0; k < 132; k++) {
      const a = (k * tau) / 132 + 0.105 * t
      const f = k % 11 ? 6 : 15
      line(
        c,
        cos(a) * (r + 6),
        sin(a) * (r + 6),
        cos(a) * (r + 6 + f),
        sin(a) * (r + 6 + f),
        color + '69',
        k % 11 ? 1.45 : 3.5,
      )
    }
  })
  local(c, show, () => {
    // On the last ring only the 30 target plants are lit.
    if (i === 2) return
    for (let j = 0; j < 4; j++) {
      const a = (i === 1 ? -0.61 : 0.55) * t + (j * tau) / 4
      const X = x + r * cos(a),
        Y = y + r * depth * sin(a)
      aura(c, X, Y, 41, color, 0.59)
      bead(c, X, Y, 3.8, white)
    }
  })
}

export function market(c: Ctx, t: number) {
  const q = s(2.4, 3.68, t),
    r = s(5.31, 6.65, t),
    u = s(8.43, 9.78, t)
  const top = 473 - 124 * r - 105 * u
  const center = L + 13 * sin(0.42 * t)
  const ys = [top, top + 253 - 23 * u, top + 462]
  const depth = 0.224 + 0.016 * sin(0.57 * t)
  const strength = [s(2.65, 3.48, t), r, u]
  const yaw = 0.109 * sin(0.51 * t - 0.8)
  const k = 1.09 - 0.12 * s(0, 2.4, t)
  const mapY = 485 + 17 * cos(0.55 * t)
  c.fillStyle = '#000'
  c.fillRect(0, 0, 1920, 1080)
  local(c, 1 - s(12.55, 13, t), () => {
    aura(c, center, 445, 720, '#323837', 0.29)
    for (let j = 0; j < 168; j++) {
      const a = j * 7 + t * 0.03
      const x = center + 156 * sin(12 * j) + 583 * cos(a)
      const y = 474 + 405 * sin(a) + 175 * cos(13 * j)
      bead(c, x, y, 1.3 + 0.64 * sin(a + t), '#e1e3e453')
    }
    local(c, 1 - s(2.25, 3.19, t), () => {
      c.translate(center, mapY)
      c.rotate(yaw)
      c.scale(k, k)
      c.strokeStyle = '#c9d1cfb5'
      c.lineWidth = 1.5
      c.stroke(path)
      c.clip(path, 'evenodd')
      const row = mix(-515, 575, s(0, 2.6, t))
      const trail = c.createLinearGradient(0, row - 215, 0, row)
      trail.addColorStop(0, '#83e2ba00')
      trail.addColorStop(1, '#83e2ba4b')
      c.fillStyle = trail
      c.fillRect(-355, row - 215, 710, 215)
      line(c, -355, row, 355, row, mint, 1.6)
    })

    // A travelling highlight links each expansion to the units it selects.
    for (let level = 1; level < 3; level++) {
      const count = level === 1 ? 22 : plants
      const tone = tiers[level].color
      local(c, strength[level], () => {
        for (let j = 0; j < count; j++) {
          const a = (j * tau) / count + t * 0.19
          const X1 = center + cos(a) * (tiers[level - 1].r - 14)
          const Y1 = ys[level - 1] + sin(a) * (tiers[level - 1].r - 14) * depth
          const X2 = center + cos(a) * (tiers[level].r - 9)
          const Y2 = ys[level] + sin(a) * (tiers[level].r - 9) * depth
          line(c, X1, Y1, X2, Y2, tone + '25', 1.25)
          const p = (j * 0.137 + t * 0.46) % 1
          bead(c, mix(X1, X2, p), mix(Y1, Y2, p), 2.1, tone + 'a9')
        }
      })
    }
    for (let i = 0; i < 3; i++) plate(c, t, center, ys[i], i, strength[i])
    const A = cos(yaw),
      B = sin(yaw)
    // Each particle on the first orbit represents one eligible firm. Second and
    // third samples illustrate the fit assumption and the year-three target.
    c.save()
    c.globalCompositeOperation = 'lighter'
    for (let i = segment - 1; i >= 0; i--) {
      const p = pins[i]
      const b = s(2.16, 3.35, t - 0.64 * p.depth)
      const m = i < Math.round(midsize * fit) ? s(5.26, 6.42, t - 0.55 * p.depth) : 0
      const n = i < plants ? s(8.44, 9.48, t - 0.62 * p.depth) : 0
      const orbit = p.a + t * (0.135 + p.depth * 0.075) + m * 1.24
      const ripple = sin(p.phase + 1.6 * t)
      const ring = mix(407, 284, m)
      const px = center + k * (A * p.x - B * p.y)
      const py = mapY + k * (A * p.y + B * p.x) + 1.5 * ripple
      const X = cos(orbit) * p.r * ring
      const Y = mix(ys[0], ys[1], m) + p.r * ring * sin(orbit) * depth + 6 * ripple
      const a = t * 0.19 + (i * tau) / plants
      const x = mix(mix(px, center + X, b) + 71 * sin(PI * b) * sin(p.phase), center + 172 * cos(a), n)
      const y = mix(mix(py, Y, b) + 138 * sin(PI * b) * cos(p.phase), ys[2] + 172 * depth * sin(a), n)
      const level = n > 0.48 ? 2 : m > 0.46 ? 1 : 0
      const z = 1.23 + p.depth * 1.24 + 0.34 * ripple + m * 0.7 + n * 5.8
      const power = (0.53 + 0.24 * ripple + 0.22 * p.depth) * mix(1, 0.51, b * (1 - m))
      c.fillStyle = palette[level][Math.round(30 * power)]
      if (level === 2) {
        aura(c, x, y, 21, amber, 0.56)
        bead(c, x, y, z * 0.66, amber)
        bead(c, x, y, z * 0.28, white)
      } else c.fillRect(x - z / 2, y - z / 2, z, z)
    }
    c.restore()
    const left = 1045
    label(c, 'Germany', left, 128, 49, white)
    label(c, '€' + monthly + ' per plant per month', 1810, 128, 37, light, 'right')
    local(c, 1 - s(2.56, 2.95, t), () => {
      label(c, 'Suppliers reply free', 1810, 197, 35, mint, 'right')
      c.translate(0, 12 - 28 * s(0, 2.96, t))
      label(c, fmt(manufacturers), left - 9, 370, 158, white)
      label(c, 'manufacturing firms', left, 503, 60)
      label(c, fmt(segment) + ' employ 50 or more', left, 614, 43, mint)
      label(c, 'Destatis 2025  ·  Manufacturing legal units', left, 762, 34, light)
    })
    local(c, s(2.97, 3.54, t), () => {
      code(c, 'ANNUAL REVENUE SCENARIO', left, 206, light, 'left', 28)
      label(c, 'Destatis 2025  ·  One plant per firm assumed', left, 854, 32, light)
    })
    tiers.forEach(({ tag, price, detail, color }, i) => {
      const show = s([2.94, 5.88, 8.94][i], [3.58, 6.52, 9.61][i], t)
      local(c, show, () => {
        const x = center + tiers[i].r,
          y = ys[i]
        const h = [435 - 71 * r - 58 * u, 617 - 118 * u, 695][i]
        const y0 = h + 13 * (1 - show)
        const x0 = left + 22 * (1 - show)
        line(c, x, y, x + 29, y, color + 'ae', 1.7)
        line(c, x + 29, y, left - 75, y0, color + 'ae', 1.7)
        line(c, left - 75, y0, left - 23, y0, color + 'ae', 1.7)
        aura(c, x, y, 34, color, 0.58)
        bead(c, x, y, 5.5, color)
        code(c, tag, x0, y0, color, 'left', 39)
        label(c, price, x0 + 141, y0, 104, color, 'left', 535)
        label(c, detail, x0, y0 + 82, 39, white)
      })
    })
  })
}
