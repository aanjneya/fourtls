// Keep one subject in view. Its delivery history converges on a forecast,
// then the same circle pulls back to reveal the world around the order.
import { feature } from 'topojson-client'
import type { Topology, GeometryCollection } from 'topojson-specification'
import land from 'world-atlas/land-110m.json'
import { core } from '../v5/profile'
import {
  type Ctx,
  code,
  label,
  line,
  bead,
  aura,
  s,
  gate,
  mix,
  local,
  tau,
  pi,
  mint,
  amber,
  white,
  light,
} from '../ink'
import { study, impellers } from '../../src/launch/profiles.json'
import feeds from '../../src/launch/intelligence.json'

const { cos, sin, pow } = Math
const source = impellers.find((v) => v.id === 'SUP-0029')!
const example = source.lines.find((v) => v.ordered === study.split)!
const estimate = study.predictions.find(
  (v) => v.po === example.po && v.line === example.line && v.supplier === source.id,
)!.withSupplier
const date = new Date(example.promised + 'T12:00Z').toLocaleDateString('en-GB', {
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
})
const facts = [
  ['Supplier', source.name],
  ['Order', example.qty.toLocaleString('en-US') + ' wheels'],
  ['Due', date],
]
const stone = '#c6d1cf'

function ring(c: Ctx, x: number, y: number, r: number, col: string, width: number, start = 0, arc = tau) {
  c.beginPath()
  c.arc(x, y, r, start, start + arc)
  c.strokeStyle = col
  c.lineWidth = width
  c.stroke()
}

// The exact sample size determines how many small points circulate through
// the profile. The points don't suggest that each row has the same weight.
function history(c: Ctx, x: number, y: number, r: number, t: number) {
  const form = s(8.69, 11.38, t)
  const settle = s(12.81, 15.88, t)
  const closing = s(14, 16.3, t)
  for (let i = 0; i < study.train; i++) {
    const k = i / study.train
    const rank = (i * 0.61803398875) % 1
    const turn = tau * (k - 0.25) + 0.06 * (t - 12) * (1 - settle)
    const phase = turn - 0.63 * (1 - settle)
    const pull = 1 - s(11.57 + rank * 2.7, 13.67 + rank * 2.7, t)
    const radius = r + pull * (20 + rank * 298)
    const a = phase + pull * (0.62 * sin(rank * 12) + 0.28 * t)
    const u = x + radius * cos(a)
    const v = y + radius * sin(a) * (0.6 + 0.4 * (1 - pull))
    const shine = pow(0.5 + 0.5 * cos(turn * 2 - 2 * t + rank), 6)
    const alpha = form * (1 - closing)
    if (alpha > 0) {
      local(c, alpha, () => {
        const color = rank > 0.51 ? mint : stone
        const trail = (0.018 + 0.12 * rank) * pull
        if (trail > 0.001) {
          const xx = x + (radius + trail * 283) * cos(a - trail)
          const yy = y + (radius + trail * 283) * sin(a - trail) * (1 - 0.4 * pull)
          line(c, xx, yy, u, v, color + '4b', 1.25)
        }
        if (shine > 0.52) aura(c, u, v, 19, color, 0.53 * shine)
        bead(c, u, v, 1.9 + shine * 1.6, color)
      })
    }
  }
}
function forecast(c: Ctx, t: number) {
  const enter = s(-0.27, 0.92, t),
    move = s(3.21, 5.25, t),
    gather = s(9.43, 11.42, t)
  const exit = s(20.95, 22.64, t)
  const x = 960 - 372 * move * (1 - gather) - 380 * exit - 66 * s(15.1, 21.65, t)
  const y = 463 + 52 * move + 11 * sin(0.75 * t) - 13 * s(16.8, 21.17, t)
  const r = 304 + 26 * move + 11 * gather - 8 * cos(t * 0.62) + 28 * s(15.17, 21.6, t)
  local(c, enter, () => {
    aura(c, x, y, 608, mint, 0.09)
    local(c, 1 - s(13.55, 15.92, t), () => core(c, t + 13, x, y, 0.73 + 0.39 * enter - 0.39 * s(9.3, 12, t)))
    const appear = s(0.12, 1.83, t)
    ring(c, x, y, r, '#76b69963', 1.7, -pi / 2, tau * appear)
    ring(c, x, y, r * 1.057, '#c8dcd934', 1.5, -pi / 2, tau * appear)
    for (let j = 0; j < 3; j++) {
      const a = t * 0.88 + (j * tau) / 3 - 0.5
      const tail = 1 - s(12.72, 14.55, t)
      if (tail > 0)
        local(c, tail, () => {
          ring(c, x, y, r, mint + '8d', 2.4, a - 0.38, 0.38)
          const u = x + r * cos(a),
            v = y + r * sin(a)
          aura(c, u, v, 56, mint, 0.45)
          bead(c, u, v, 5, white)
        })
    }
  })
  local(c, gate(t, 0.28, 4.14, 0.63), () => {
    label(c, 'Walter Intelligence', 960, 882 - 44 * s(0.35, 4.11, t), 81, white, 'center', 550)
  })
  local(c, gate(t, 4.21, 10.06, 0.65), () => {
    const base = 1078 + 14 * cos(0.6 * t)
    code(c, 'ORDER REPLAY    /    1 JUL 2026', base, 222, light, 'left', 29)
    for (const [j, [name, value]] of facts.entries()) {
      const q = s(4.84 + j * 1.52, 5.55 + j * 1.52, t)
      const yy = 359 + j * 177
      local(c, q, () => {
        const color = j === 2 ? mint : white
        label(c, name, base, yy + 7, 41, light)
        label(c, value, base + 719 + 36 * (1 - q), yy, j === 0 ? 48 : 62, color, 'right', 520)
        line(c, base, yy + 70, base + 709 * q, yy + 70, '#73948c69', 1.5)
        const end = s(5.14 + j * 1.52, 6.63 + j * 1.52, t)
        const a = -0.48 + 0.48 * j
        const u = mix(base - 54, x + cos(a) * r, end),
          v = mix(yy, y + r * sin(a), end)
        line(c, base - 54, yy, u, v, '#a4e7cd89', 1.6)
        bead(c, u, v, 5, mint)
        aura(c, u, v, 40, mint, 0.44)
      })
    }
  })
  history(c, x, y, r, t)
  local(c, gate(t, 10.26, 14.51, 0.54), () => {
    // The count sits inside the moving records.
    aura(c, x, y, 293, '#000000', 0.96)
    label(c, study.train.toLocaleString('en-US'), x, y - 41, 152, white, 'center', 550)
    label(c, 'past orders', x, y + 97, 56, white, 'center')
  })
  const angle = s(14.67, 16.24, t)
  local(c, s(14.51, 15.35, t) * (1 - s(21.09, 22.17, t)), () => {
    const k = estimate * angle
    for (let i = 0; i < 180; i++) {
      const a = tau * (i / 180 - 0.25)
      const depth = r - 13 - 6 * sin(3 * a + 1.9 * t)
      const radius = i % 9 ? depth - 16 : depth - 31
      line(
        c,
        x + cos(a) * radius,
        y + sin(a) * radius,
        x + cos(a) * depth,
        y + sin(a) * depth,
        i / 180 < k ? amber : '#c9dfdb6a',
        i % 9 ? 2.5 : 4.7,
      )
    }
    const a = tau * (k - 0.25)
    ring(c, x, y, r, amber, 6, -pi / 2, tau * k)
    const u = x + r * cos(a),
      v = y + r * sin(a)
    aura(c, u, v, 91 + 16 * sin(t * 3), amber, 0.73)
    bead(c, u, v, 8, white)
    label(c, 'ProRotor', x, y - 153, 53, light, 'center')
    local(c, 1 - s(17.39, 17.84, t), () =>
      label(c, (100 * k).toFixed(1) + '%', x, y - 15, 126, amber, 'center', 550),
    )
    local(c, s(17.83, 18.19, t), () => label(c, '1 in 5', x, y - 15, 151, amber, 'center', 550))
    label(c, 'chance of delay', x, y + 123, 51, white, 'center')
    label(c, 'Estimated from past deliveries', x, y + r + 46, 38, light, 'center')
  })
}

// Natural Earth coastline sampled into an illuminated, rotating sphere.
function landPoints() {
  const topo = land as unknown as Topology<{ land: GeometryCollection }>
  const geom = feature(topo, topo.objects.land).features[0].geometry
  const surface = document.createElement('canvas')
  surface.width = 1440
  surface.height = 720
  const g = surface.getContext('2d')!
  g.beginPath()
  if (geom.type === 'MultiPolygon')
    for (const polygon of geom.coordinates)
      for (const edge of polygon) {
        edge.forEach(([lon, lat], i) => {
          if (i) g.lineTo((lon + 180) * 4, (90 - lat) * 4)
          else g.moveTo((lon + 180) * 4, (90 - lat) * 4)
        })
        g.closePath()
      }
  g.fill('evenodd')
  const pixels = g.getImageData(0, 0, 1440, 720).data
  const pts: number[][] = []
  for (let i = 0; i < 69000; i++) {
    const z = 1 - (2 * (i + 0.5)) / 69000
    const a = (((i * 0.61803398875) % 1) - 0.5) * tau
    const u = Math.floor((a / tau + 0.5) * 1440),
      v = Math.floor((0.5 - Math.asin(z) / pi) * 720)
    if (pixels[(v * 1440 + u) * 4 + 3] > 64) {
      const lat = Math.sqrt(1 - z * z)
      pts.push([cos(a) * lat, sin(a) * lat, z])
    }
  }
  return pts
}
let earth: number[][] | undefined
function globe(c: Ctx, t: number) {
  const rise = s(21.72, 22.94, t)
  const x = 580 - 36 * s(23, 35, t)
  const y = 512 + 9 * cos(t * 0.61)
  const r = 345 + 57 * s(21.9, 27.56, t) + 18 * s(27.5, 38, t)
  const lon = 2.1 - 0.088 * (t - 21.4),
    lat = 0.47 + 0.12 * cos(t * 0.31)
  const co = cos(lon),
    so = sin(lon),
    cl = cos(lat),
    sl = sin(lat)
  local(c, rise, () => {
    aura(c, x, y, r * 1.61, '#64d6b1', 0.115)
    const g = c.createRadialGradient(x + r * 0.16, y - r * 0.27, 0, x, y, r)
    g.addColorStop(0, '#1c3130')
    g.addColorStop(0.68, '#091211')
    g.addColorStop(0.96, '#131d1c')
    g.addColorStop(1, '#476660')
    c.fillStyle = g
    c.beginPath()
    c.arc(x, y, r, 0, tau)
    c.fill()
    earth ??= landPoints()
    for (let i = 0; i < earth.length; i++) {
      const [a, b, z] = earth[i],
        f = a * co + b * so,
        d = f * cl + z * sl
      if (d <= 0) continue
      const u = x + (b * co - a * so) * r,
        v = y + (f * sl - z * cl) * r
      const bright = i % 13 === 0 || sin(15 * a + 4 * z + t * 1.77 + 43.5 * i) > 0.78
      const w = 1.6 + 1.85 * d + (bright ? 0.65 : 0)
      c.fillStyle = bright ? '#edfff4da' : d > 0.5 ? '#86b6a9c5' : '#59817ba4'
      c.fillRect(u - w / 2, v - w / 2, w, w)
    }
    for (let i = 0; i < 4; i++) {
      const a = t * 0.31 + (i * tau) / 4
      ring(c, x, y, r + 17, stone + '54', 1.6, a, 0.88)
      bead(c, x + (r + 17) * cos(a), y + (r + 17) * sin(a), 3.7, mint)
    }
    const pin = (east: number, north: number) => {
      const l = (east * pi) / 180 - lon,
        b = (north * pi) / 180
      return [x + r * sin(l) * cos(b), y + r * (sl * cos(l) * cos(b) - cl * sin(b))]
    }
    const [x0, y0] = pin(114.27, 22.57),
      [x1, y1] = pin(9.98, 53.54)
    const pos = (u: number) => [mix(x0, x1, u), mix(y0, y1, u) - 130 * sin(u * pi)]
    const end = s(23.1, 25.9, t)
    c.strokeStyle = mint
    c.lineWidth = 2.8
    c.beginPath()
    for (let j = 0; j <= 90; j++) {
      const [u, v] = pos((j / 90) * end)
      c.lineTo(u, v)
    }
    c.stroke()
    for (const p of [0, end, ((t - 21) * 0.43) % 1]) {
      if (p > end || p < 0) continue
      const [u, v] = pos(p)
      aura(c, u, v, 59, mint, 0.7)
      bead(c, u, v, 5, white)
    }
  })
}
export function intelligence(c: Ctx, t: number) {
  if (t < 23.2) forecast(c, t)
  if (t < 21.29) return
  globe(c, t)
  const x = 1094
  local(c, gate(t, 22.37, 25.66, 0.52), () => {
    label(c, 'What could delay', x, 431, 85, white)
    label(c, 'both suppliers?', x, 543 + 22 * (1 - s(21.8, 22.61, t)), 88, mint)
  })
  local(c, s(25.57, 26.24, t), () => {
    label(c, 'Shortage Radar', x, 242, 80, white, 'left', 530)
    local(c, 1 - s(30.42, 30.96, t), () => code(c, 'OFFLINE SIMULATION', x + 2, 322, light, 'left', 27))
    const list = ['Ship tracking', 'Weather', 'News', 'Trade rules']
    for (const [i, name] of list.entries()) {
      const at = [26.39, 27.56, 28.64, 29.52][i]
      const q = gate(t, at, 31.29, 0.49)
      local(c, q, () => {
        const y = 411 + 110 * i
        line(c, x, y, x + 51 * q, y, mint, 2)
        bead(c, x + 51 * q, y, 5, mint)
        aura(c, x + 51 * q, y, 33, mint, 0.52)
        label(c, name, x + 90 + 23 * (1 - q), y, 58, white)
      })
    }
    local(c, s(31.3, 31.95, t), () => {
      const lift = s(32.83, 35.42, t)
      label(c, 'Polymarket', x, 382, 62, amber)
      label(c, 'Simulated market odds', x, 469, 42, light)
      const v = mix(feeds.supplier.withoutMarkets, feeds.supplier.total, lift)
      label(c, v.toFixed(1), x - 7, 677, 150, lift > 0.04 ? amber : white)
      label(c, '/ 100', x + 339, 704, 64, light)
      label(c, 'ProRotor risk score', x, 830, 48, white)
    })
  })
}
