// The marks represent proportions, not the locations of individual manufacturers.
// Destatis, business register section C, reporting year 2025. See launch/STRATEGY.md.
import { feature } from 'topojson-client'
import type { Topology, GeometryCollection } from 'topojson-specification'
import atlas from 'world-atlas/countries-50m.json'
import {
  aura,
  bead,
  blue,
  amber,
  white,
  mint,
  light,
  tau,
  label,
  line,
  code,
  s,
  local,
  mix,
  type Ctx,
} from './ink'

const { sin, cos, sqrt } = Math
const all = 200623,
  middle = 16175,
  large = 4591,
  segment = middle + large
const price = 12000,
  fit = 0.1,
  sites = 30
const fmt = (n: number) => n.toLocaleString('en-US')
const millions = (n: number) => '€' + (n / 1e6).toFixed(1) + 'm'
const ice = '#d7d7d7',
  cobalt = '#bdbdbd'
const topology = atlas as unknown as Topology<{ countries: GeometryCollection }>
const germany = feature(
  topology,
  topology.objects.countries.geometries.find((g) => g.id === '276')!,
)
const outline = new Path2D()
if (germany.type !== 'Feature' || germany.geometry.type !== 'MultiPolygon')
  throw Error('Expected the German mainland and islands')
for (const polygon of germany.geometry.coordinates)
  for (const ring of polygon) {
    ring.forEach(([lon, lat], i) => {
      const x = (lon - 10.43) * 69,
        y = (51.12 - lat) * 107
      if (i === 0) outline.moveTo(x, y)
      else outline.lineTo(x, y)
    })
    outline.closePath()
  }

// A deterministic staggered lattice. Each frame can be rendered independently.
function field() {
  const probe = document.createElement('canvas').getContext('2d')!
  const pts = []
  let seed = 294
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let row = 0; row < 120; row++)
    for (let col = 0; col < 80; col++) {
      const x = (col - 40) * 8.55 + (row % 2) * 4.275,
        y = (row - 60) * 7.42
      if (!probe.isPointInPath(outline, x, y, 'evenodd')) continue
      pts.push({ x, y, key: rand(), phase: rand() * tau, depth: rand(), r: rand() })
    }
  pts.sort((a, b) => a.key - b.key)
  return pts
}
const marks = field()
const selected = Math.round((marks.length * segment) / all)
const serviceable = Math.round((marks.length * middle * fit) / segment)

function ring(c: Ctx, x: number, y: number, rx: number, ry: number, color: string, w = 1) {
  c.strokeStyle = color
  c.lineWidth = w
  c.beginPath()
  c.ellipse(x, y, rx, ry, 0, 0, tau)
  c.stroke()
}

function sky(c: Ctx, t: number) {
  c.fillStyle = '#000000'
  c.fillRect(0, 0, 1920, 1080)
  aura(c, 550 + 55 * sin(t * 0.4), 500, 850, '#222222', 0.51)
  aura(c, 760, 400, 630, '#0a0a0a', 0.19)
  // Fine curved graticule moving under the foreground geography.
  local(c, 0.68 - 0.36 * s(9.9, 11.7, t), () => {
    c.strokeStyle = '#c9c9c922'
    c.lineWidth = 1.2
    for (let i = -9; i < 11; i++) {
      const v = i * 145 + 65 * sin(0.11 * t)
      c.beginPath()
      c.moveTo(580 + v, -40)
      c.quadraticCurveTo(650 + v * 1.17, 465, 470 + v * 1.19, 1100)
      c.stroke()
      c.beginPath()
      c.moveTo(-50, 420 + v)
      c.quadraticCurveTo(580, 620 + v, 1440, 390 + v)
      c.stroke()
    }
    const shade = c.createLinearGradient(550, 0, 1330, 0)
    shade.addColorStop(0, '#00000000')
    shade.addColorStop(1, '#000000')
    c.fillStyle = shade
    c.fillRect(550, 0, 1400, 1080)
  })
  for (let i = 0; i < 148; i++) {
    const k = sin(i * 4372.81 + t * 0.17)
    const x = ((i * 751.735) % 1920) + (t * 1.2 + 30) * k
    const y = ((i * 227.54) % 1080) + 8 * cos(i * 27 + t * 0.16)
    bead(c, x, y, 1 + 0.65 * k, '#cfcfcf40')
  }
}

function geography(c: Ctx, t: number) {
  const x = 533 + 34 * sin(t * 0.29),
    y = 508 + 14 * cos(t * 0.27)
  const angle = 0.076 * sin(0.32 * t - 1)
  const factor = 1.12 - 0.13 * s(0, 2.1, t) + 0.06 * s(3, 10, t)

  local(c, 1 - s(9.82, 11.64, t), () => {
    c.translate(x, y)
    c.rotate(angle)
    c.scale(factor * 1.11, factor)
    c.lineJoin = 'round'
    for (let i = 7; i >= 0; i--) {
      c.save()
      c.translate(i * 1.1, i * 3.1)
      c.strokeStyle = i === 0 ? '#dfdfdfcf' : '#bcbcbc32'
      c.lineWidth = i === 0 ? 2 : 1.6
      c.stroke(outline)
      c.restore()
    }
    c.fillStyle = '#1a1a1aec'
    c.fill(outline, 'evenodd')
    c.clip(outline, 'evenodd')
    const scan = mix(-610, 600, s(4.62, 7.62, t))
    const wash = c.createLinearGradient(0, scan - 140, 0, scan + 18)
    wash.addColorStop(0, '#a5fff300')
    wash.addColorStop(0.85, '#77fce738')
    wash.addColorStop(1, '#a5fff300')
    c.fillStyle = wash
    c.fillRect(-360, scan - 140, 720, 160)
    line(c, -370, scan, 370, scan, '#acfff39a', 1.8)
  })
  const advance = s(16, 18.3, t)
  const cx = 560 + 10 * sin(t * 0.38)
  const high = mix(350, 257, advance),
    low = mix(656, 485, advance)
  const siteY = 750
  return { x, y, angle, factor, advance, cx, high, low, siteY }
}
type Stage = ReturnType<typeof geography>

function orbit(c: Ctx, t: number, d: Stage) {
  const { cx, high, low, advance } = d
  local(c, s(10.3, 11.75, t), () => {
    for (let tier = 0; tier < 2; tier++) {
      const q = tier ? s(11.9, 13.55, t) : 1
      const rx = tier ? 299 : 431,
        ry = rx * (0.224 + 0.012 * sin(t * 0.57)),
        y = tier ? low : high
      const tone = tier ? mint : ice
      local(c, q, () => {
        c.save()
        c.translate(cx, y)
        c.scale(1, 0.34)
        aura(c, 0, 0, rx * 1.35, tier ? '#7a7a7a' : '#4a4948', 0.5)
        c.restore()
        for (let l = 0; l < 4; l++)
          ring(c, cx, y + 5 * l, rx, ry, tone + (l === 0 ? 'a8' : '26'), l === 0 ? 2 : 1)
        ring(c, cx, y, rx * 0.83, ry * 0.83, tone + '5a')
        for (let n = 0; n < 4; n++) {
          const a = t * (tier ? -0.75 : 0.49) + (n * tau) / 4
          const x = cx + rx * cos(a),
            yy = y + ry * sin(a)
          aura(c, x, yy, 39, tone, 0.56)
          bead(c, x, yy, 4.2, white)
        }
      })
    }
    local(c, s(11.7, 13.35, t), () => {
      for (let j = 0; j < 20; j++) {
        const a = t * 0.22 + (j * tau) / 20
        const x1 = cx + 400 * cos(a),
          x2 = cx + 284 * cos(a),
          y1 = high + 89 * sin(a),
          y2 = low + 64 * sin(a)
        line(c, x1, y1, x2, y2, '#cbcbcb35', 1.3)
        const q = (t * 0.63 + j * 0.27) % 1
        bead(c, mix(x1, x2, q), mix(y1, y2, q), 2.6, mint + 'ad')
      }
    })
    local(c, advance, () => {
      for (let j = 0; j < sites; j++) {
        const a = (((j * 7) % sites) * tau) / sites
        const x1 = cx + 264 * cos(a),
          y1 = low + 56 * sin(a)
        const [x2, y2] = plantXY(j, d)
        line(c, x1, y1, x2, y2, amber + '22', 1.3)
        const q = (t * 0.57 + j * 0.08) % 1
        bead(c, mix(x1, x2, q), mix(y1, y2, q), 2.4, amber + 'ad')
      }
    })
  })
}

function cloud(c: Ctx, t: number, d: Stage) {
  const { x, y, angle, factor, cx, high, low } = d
  const ca = cos(angle),
    sa = sin(angle)
  c.save()
  c.globalCompositeOperation = 'lighter'
  for (let i = 0; i < marks.length; i++) {
    const p = marks[i],
      focus = i < selected
    const hl = s(4.75, 5.31, t - (p.y + 442) / 358)
    const phase = t * 1.36 + p.phase
    const pulse = 0.5 + 0.5 * sin(phase)
    const wave = sin(p.x * 0.0184 + p.y * 0.013 + t * 1.55)
    const height = 2.9 * wave + (1 + p.depth * 3) * cos(phase)
    const px = x + factor * (1.11 * p.x * ca - p.y * sa) + height * 0.21
    const py = y + factor * (1.11 * p.x * sa + p.y * ca) + height
    const u = s(9.81, 11.5, t - p.depth * 0.58)
    const tier = i < serviceable ? s(11.8, 13.32, t - 0.47 * p.depth) : 0
    const a = p.phase + t * (0.16 + p.depth * 0.065) + tier * 1.5
    const radial = sqrt(p.r) * mix(423, 291, tier)
    const rx = cx + cos(a) * radial,
      ry = mix(high, low, tier) + sin(a) * radial * (0.224 + 0.012 * sin(t * 0.57))
    const jx = mix(px, rx, u) + 98 * sin(u * Math.PI) * sin(p.phase)
    const jy = mix(py, ry, u) + 110 * sin(u * Math.PI) * cos(p.phase) + u * height * 1.3
    const power = focus ? 1 : mix(1, 0.19, hl) * (1 - u) + 0.84 * u
    c.globalAlpha = power * (0.52 + 0.25 * pulse + 0.19 * wave)
    c.fillStyle = focus && hl > 0.45 && (u < 0.95 || i < serviceable) ? mint : p.depth > 0.72 ? ice : cobalt
    const r = mix(1.48 + 0.92 * pulse + hl * (focus ? 1.26 : -0.32), mix(1.58, 2.49, tier), u)
    c.beginPath()
    c.arc(jx, jy, r, 0, tau)
    c.fill()
    if (focus && p.depth > 0.72) {
      c.globalAlpha *= 0.16
      c.beginPath()
      c.arc(jx, jy, r * 2.7, 0, tau)
      c.fill()
    }
  }
  c.restore()
}

function plantXY(i: number, d: Stage) {
  const x = (i % 6) - 2.5,
    y = Math.floor(i / 6) - 2
  return [d.cx + x * 80 - y * 68, d.siteY + x * 19 + y * 24]
}
function plants(c: Ctx, t: number, d: Stage) {
  for (let i = 0; i < sites; i++) {
    const [x, y] = plantXY(i, d)
    const q = s(16.55, 17.48, t - (y - d.siteY + 100) * 0.009 - (i % 4) * 0.048)
    local(c, q, () => {
      c.translate(x, y - 38 * (1 - q))
      c.scale(0.75 + 0.25 * q, 0.75 + 0.25 * q)
      aura(c, 0, 3, 68, '#ed9236', 0.23)
      // Tiled campus, lit facade, three roof bays and a chimney.
      const face = (points: number[], color: string) => {
        c.fillStyle = color
        c.beginPath()
        for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1])
        c.closePath()
        c.fill()
      }
      face([-63, 2, -1, -15, 63, 0, 1, 18], '#3e3e3e')
      face([-33, -19, 6, -10, 6, 9, -33, -1], '#9c603e')
      face([6, -10, 32, -20, 32, 0, 6, 9], '#524034')
      for (let j = 0; j < 3; j++) {
        const u = -33 + j * 13,
          v = -19 + j * 3
        face([u, v, u + 13, v - 6, u + 13, v + 3], '#b57649')
        face([u, v, u + 25, v - 9, u + 38, v - 15, u + 13, v - 6], '#ffd996')
        line(c, u + 3, v + 5, u + 10, v + 7, '#fff0ba', 3.3)
      }
      face([18, -18, 24, -20, 24, -43, 18, -41], '#bc7335')
      face([12, -19, 18, -18, 18, -41, 12, -42], '#ffcf89')
      face([12, -42, 18, -41, 24, -43, 18, -44], '#fff4cd')
      local(c, 0.3 + 0.15 * sin(t * 3 + i), () => aura(c, 18, -41, 14, amber))
    })
  }
}

function mapCopy(c: Ctx, t: number, d: Stage) {
  const q = s(4.81, 5.92, t)
  local(c, 1 - s(9.98, 10.86, t), () => {
    line(c, d.x + 194, d.y - 92, 946, 251, ice + '8f', 1.6)
    line(c, 946, 251, 1033, 251, ice + '8f', 1.6)
    bead(c, d.x + 194, d.y - 92, 6, white)
    aura(c, d.x + 194, d.y - 92, 47, ice, 0.77)
    label(c, 'Germany', 1066, 251, 46, ice)
    local(c, 1 - s(4.77, 5.25, t), () => {
      c.translate(0, -32 * q + 18 * (1 - s(0, 0.66, t)))
      label(c, fmt(all), 1054, 404, 166, white, 'left', 520)
      label(c, 'manufacturing businesses', 1066, 546, 51)
      label(c, 'All employment sizes', 1067, 615, 36, light)
    })
    local(c, s(5.15, 5.82, t), () => {
      c.translate(0, 42 * (1 - q))
      label(c, fmt(segment), 1054, 404, 166, mint, 'left', 520)
      label(c, 'with 50 or more employees', 1066, 539, 49)
      const width = 666
      const a = s(5.71, 6.69, t)
      line(c, 1069, 617, 1069 + width, 617, blue + '3a', 23)
      line(c, 1069, 617, 1069 + ((width * segment) / all) * a, 617, mint, 23)
      label(c, ((100 * segment) / all).toFixed(1) + '% of all ' + fmt(all), 1066, 683, 39, mint)
      local(c, s(6.76, 7.45, t), () => label(c, fmt(middle) + ' have 50–249 employees', 1066, 756, 36, light))
    })
    label(c, 'Destatis 2025 · Manufacturing legal units', 1066, 857, 33, light)
  })
}

function modelCopy(c: Ctx, t: number, d: Stage) {
  const { cx, high, low, siteY, advance } = d
  local(c, s(10.6, 11.4, t), () => {
    code(c, 'ILLUSTRATIVE MODEL', 1128, 117, amber, 'left', 33)
    label(c, '€' + fmt(price) + ' per plant per year', 1124, 181, 48)
  })
  const branch = (
    start: number,
    y: number,
    width: number,
    tag: string,
    amount: string,
    detail: string,
    color: string,
  ) => {
    const show = s(start, start + 0.78, t)
    local(c, show, () => {
      const depth = 0.224 + 0.012 * sin(t * 0.57)
      const dy = tag === 'TAM' ? y - high : tag === 'SAM' ? y - low : 0
      const u = cx + width * sqrt(1 - (dy / (width * depth)) ** 2)
      line(c, u, y, 1111, y, color + 'ad', 1.8)
      bead(c, u, y, 5.5, color)
      aura(c, u, y, 42, color, 0.67)
      c.translate(30 * (1 - show), 0)
      code(c, tag, 1133, y, color, 'left', 33)
      label(c, amount, 1240, y, 82, color, 'left', 540)
      label(c, detail, 1132, y + 78, 36, white)
    })
  }
  branch(
    11.35,
    high + 54 * advance,
    431,
    'TAM',
    millions(segment * price),
    fmt(segment) + ' firms × one plant each',
    ice,
  )
  branch(
    13.13,
    low + 25 * advance,
    299,
    'SAM',
    millions(middle * price * fit),
    '10% of ' + fmt(middle) + ' mid-sized firms',
    mint,
  )
  branch(
    16.82,
    siteY - 29,
    350,
    'SOM',
    '€' + fmt((price * sites) / 1000) + 'k',
    '30 plants · Year three ARR target',
    amber,
  )
}

export function drawMarket(c: Ctx, t: number) {
  c.save()
  sky(c, t)
  const stage = geography(c, t)
  orbit(c, t, stage)
  cloud(c, t, stage)
  plants(c, t, stage)
  mapCopy(c, t, stage)
  modelCopy(c, t, stage)
  c.restore()
}
