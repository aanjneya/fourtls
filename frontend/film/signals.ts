// One 40-second move, through the order, into its geographic context and back to the parts.
// The coordinates below are for the graphics. Risk inputs come from the offline replay.
import { feature } from 'topojson-client'
import type { Topology, GeometryCollection } from 'topojson-specification'
import land from 'world-atlas/land-110m.json'
import evidence from '../src/launch/intelligence.json'
import proof from '../src/launch/proof.json'
import {
  aura,
  bead,
  blue,
  amber,
  white,
  mint,
  light,
  pi,
  tau,
  label,
  line,
  code,
  s,
  local,
  mix,
  wheel,
  type Ctx,
} from './ink'

const { sin, cos } = Math
const ice = '#eaeaea',
  green = '#83e2ba',
  gold = '#ffc079',
  lavender = '#d6bc9e'
const height = 487
const number = (v: number) => v.toLocaleString('en-US')
function circle(c: Ctx, x: number, y: number, r: number, color: string, w = 1, a = 0, b = tau) {
  c.strokeStyle = color
  c.lineWidth = w
  c.beginPath()
  c.arc(x, y, r, a, b)
  c.stroke()
}
function place(c: Ctx, x: number, y: number, scale: number, fn: () => void) {
  if (scale <= 0) return
  c.save()
  c.translate(x, y)
  c.scale(scale, scale)
  fn()
  c.restore()
}
function title(c: Ctx, text: string, x: number, y: number, size = 42, color = white) {
  label(c, text, x, y, size, color, 'center', 510)
}
function star(c: Ctx, x: number, y: number, tone: string, sz = 6) {
  aura(c, x, y, sz * 7, tone, 0.56)
  bead(c, x, y, sz, tone)
  bead(c, x, y, sz * 0.46, '#fff')
}
// A continuous path with a short, moving head. Flow is explanatory, not elapsed transit time.
function flow(
  c: Ctx,
  x: number,
  y: number,
  X: number,
  Y: number,
  t: number,
  col: string,
  amount = 1,
  curve = 0,
) {
  if (amount <= 0) return
  const dx = X - x,
    dy = Y - y
  const px = (u: number) => x + dx * (u * u * (3 - 2 * u) + 0.56 * u * (1 - u) * (1 - 2 * u))
  const py = (u: number) => y + dy * u * u * (3 - 2 * u) + 4 * curve * u * (1 - u)
  c.beginPath()
  for (let i = 0; i <= 64; i++) {
    const u = (i / 64) * amount
    c.lineTo(px(u), py(u))
  }
  c.lineWidth = 7
  c.strokeStyle = col + '0f'
  c.stroke()
  c.lineWidth = 1.6
  c.strokeStyle = col + '97'
  c.stroke()
  const phase = (t * 0.63 + 30) % 1
  for (let i = 0; i < 2; i++) {
    const p = (phase + 0.5 * i) % 1
    if (p >= amount) continue
    for (let k = 1; k <= 12; k++) {
      const q = p - k * 0.009
      if (q > 0)
        line(
          c,
          px(q),
          py(q),
          px(q + 0.009),
          py(q + 0.009),
          col +
            Math.round(222 * (1 - k / 13))
              .toString(16)
              .padStart(2, '0'),
          3,
        )
    }
    star(c, px(p), py(p), col, i === 0 ? 5 : 3)
  }
  if (amount < 1) star(c, px(amount), py(amount), col)
}
function dust(c: Ctx, t: number) {
  c.fillStyle = '#000000'
  c.fillRect(0, 0, 1920, 1080)
  aura(c, 1140 + 440 * cos(t * 0.272), 384 + 240 * sin(t * 0.4), 970, '#262626', 0.24)
  aura(c, 520 + 370 * cos(t * 0.25), 641, 880, '#131313', 0.1)
  const travel = s(4, 6, t) + s(8, 10, t) + s(12.5, 14, t) + s(20.3, 22, t) + s(28.8, 31, t) + s(34, 36, t)
  for (let i = 0; i < 540; i++) {
    const z = 0.4 + ((i * 997.37) % 1)
    const x = ((14000 + i * 375.23 - (t * 12 + travel * 350) * z) % 2150) - 110
    const y = ((i * 111.32 + 45 * sin(i + t * 0.31)) % 1180) - 50
    const r = (i % 31 === 0 ? 2.7 : 1.04) * z
    bead(c, x, y, r, i % 6 === 0 ? '#c7c7c765' : '#bababa36')
    if (i % 31 === 0) aura(c, x, y, r * 6, '#cecece', 0.17)
  }
}
function file(c: Ctx, kind: number, t: number, col: string) {
  const paper = new Path2D('M-65 -82L32 -82L65 -49L65 82L-65 82Z')
  for (let i = 2; i >= 0; i--) {
    c.save()
    c.translate(i * 10, -i * 8)
    c.rotate((i - 0.5) * 0.064 + 0.052 * sin(t))
    const ink = c.createLinearGradient(-65, -82, 65, 82)
    ink.addColorStop(0, i ? '#3a3a3a' : '#f8f8f8')
    ink.addColorStop(1, i ? '#1d1d1d' : '#c5c5c5')
    c.fillStyle = ink
    c.fill(paper)
    c.strokeStyle = i ? col + '75' : white
    c.lineWidth = 1.5
    c.stroke(paper)
    if (i === 0) {
      const dogear = new Path2D('M32 -82V-49H65Z')
      c.fillStyle = '#7f7f7f'
      c.fill(dogear)
      line(c, -49, -59, 13, -59, '#2f2f2f', 6)
      for (let j = 0; j < 7; j++) {
        const y = -37 + j * 14
        if (j === 3) {
          line(c, -52, y, 51, y, kind === 1 ? '#ffbf6e' : '#45d6bd', 14)
          line(c, -52, y, -52 + 104 * ((t * 0.54 + kind * 0.28) % 1), y, '#fafafa86', 14)
        }
        if (kind === 0) {
          line(c, -49, y - 7, 50, y - 7, '#5b5b5b90', 1.2)
          for (const px of [-20, 9]) line(c, px, y - 7, px, y + 7, '#5b5b5b9b', 1.2)
          line(c, -45, y, -29, y, '#4a4a4a', 3)
          line(c, -12, y, 2, y, '#4a4a4a', 3)
        } else line(c, -48, y, j % 3 === 0 ? -8 : 0, y, '#4a4a4a', 3.3)
        line(c, 21 + (j % 2) * 10, y, 45, y, '#4a4a4a', 3.3)
      }
      if (kind === 2) {
        circle(c, 37, 44, 28, '#0b736866', 4)
        c.strokeStyle = '#075449'
        c.lineWidth = 5
        c.stroke(new Path2D('M23 45 l9 8 l20 -20'))
      }
    }
    c.restore()
  }
}
function turbine(c: Ctx, t: number, r: number) {
  aura(c, 0, 0, r * 1.52, '#787878', 0.5)
  bead(c, 0, 0, r, '#161616')
  for (let i = 8; i > 0; i--) local(c, 0.2, () => wheel(c, -i * 1.7, i * 0.7, r, -t * 0.47, mint))
  wheel(c, 0, 0, r, -t * 0.47, ice)
  circle(c, 0, 0, r * 0.98, mint + '66', 3)
  star(c, 0, 0, mint, 5)
}
function book(c: Ctx, t: number) {
  const pull = s(4.1, 5.75, t)
  const X = mix(1320, 310, pull),
    Y = height
  const tone = [blue, amber, mint]
  const order = proof.order
  const names = ['Purchase order', 'Supplier letter', 'Receipt history']
  const values = [
    'PO ' + order.number + '  /  Line ' + order.line,
    'CNY ' + proof.letter.requested.toFixed(2) + ' requested',
    Math.round(proof.suppliers[0].onTime * 0.01 * proof.suppliers[0].matched) +
      ' of ' +
      proof.suppliers[0].matched +
      ' lines on time',
  ]
  const zoom = 1.045 - 0.045 * s(0, 4, t)
  place(c, X, Y, zoom, () => {
    for (let i = 0; i < 3; i++) {
      const a = s(i === 0 ? -0.75 : i * 1.22 - 0.05, i === 0 ? 0.34 : i * 1.22 + 0.92, t)
      const y = (i - 1) * 269
      local(c, a * (1 - s(4.25, 5.28, t)), () => {
        const x = -1070 - (1 - a) * 89
        place(c, x, y + 9 * sin(t + i), 1.04, () => file(c, i, t, tone[i]))
        label(c, names[i], x + 146, y - 28, 42, white)
        label(c, values[i], x + 146, y + 32, 35, tone[i])
        flow(c, x + 601, y, -224, y * 0.187, t + 0.4 * i, tone[i], s(i * 1.22 + 0.01, i * 1.22 + 1.23, t))
      })
    }
    local(c, s(-0.4, 0.74, t), () => {
      const k = 1 - 0.33 * pull
      place(c, 0, 0, k, () => turbine(c, t, 183))
      title(c, proof.part.id, 0, -253 * k, 35, ice)
      title(c, 'Impeller', 0, 255 * k, 46)
      local(c, s(0.6, 1.42, t) * (1 - s(4.25, 5.45, t)), () => {
        title(c, number(order.quantity) + ' × CNY ' + order.before.toFixed(2), 0, 318, 37, mint)
      })
    })
  })
  // Both supplier routes meet at the same observed origin.
  ;['Dongguan', 'Guangzhou'].forEach((text, i) => {
    const y = i ? 672 : 302,
      x = 825
    const a = s(5.22 + i * 0.32, 5.91 + i * 0.32, t)
    local(c, a * (1 - s(8.15, 9, t)), () => {
      flow(c, X + 141, Y + 36 * (i ? 1 : -1), x - 168, y, t + i, mint, a)
      title(c, text, x, y - 34, 48)
      title(c, proof.suppliers[i].shipments + ' shipments', x, y + 32, 32, light)
      flow(c, x + 169, y, 1306, Y, t + i, blue, s(5.52 + i * 0.33, 6.42 + i * 0.33, t))
    })
  })
}

const topology = land as unknown as Topology<{ land: GeometryCollection }>
const geometry = feature(topology, topology.objects.land).features[0].geometry
const rad = pi / 180
// Sample Natural Earth once into a spherical point cloud. No invented tracks or coastlines.
function sampleEarth() {
  const raw = document.createElement('canvas')
  raw.width = 1440
  raw.height = 720
  const p = raw.getContext('2d')!
  p.beginPath()
  if (geometry.type === 'MultiPolygon')
    for (const polygon of geometry.coordinates)
      for (const ring of polygon) {
        ring.forEach(([lon, lat], i) => {
          if (i) p.lineTo((lon + 180) * 4, (90 - lat) * 4)
          else p.moveTo((lon + 180) * 4, (90 - lat) * 4)
        })
        p.closePath()
      }
  p.fill('evenodd')
  const raster = p.getImageData(0, 0, 1440, 720).data
  const pts: number[][] = []
  for (let lat = -89; lat < 90; lat += 1.13)
    for (let lon = -180; lon < 180; lon += 1.13 / cos(lat * rad)) {
      if (raster[(Math.round((90 - lat) * 4) * 1440 + Math.round((lon + 180) * 4)) * 4 + 3] > 100)
        pts.push([cos(lon * rad) * cos(lat * rad), sin(lon * rad) * cos(lat * rad), sin(lat * rad)])
    }
  return pts
}
let earth: number[][] | undefined
function globe(c: Ctx, t: number) {
  const center = s(8.06, 9.43, t),
    dive = s(12.3, 14.4, t)
  const R = 207 + 124 * center + 705 * dive
  const xo = mix(1512, 960, center),
    yo = height
  const lon = (129 - 64 * center - 8 * (t - 8)) * rad,
    lat = 27 * rad
  const co = cos(lon),
    so = sin(lon),
    ca = cos(lat),
    sa = sin(lat)
  const project = (x: number, y: number) => {
    const dx = x * rad - lon,
      cosy = cos(y * rad)
    return [
      sin(dx) * cosy * R,
      (sa * cos(dx) * cosy - ca * sin(y * rad)) * R,
      ca * cos(dx) * cosy + sa * sin(y * rad),
    ]
  }
  function pin(x: number, y: number, col: string, tag: string, dir: number, show: number) {
    const [u, v] = project(x, y)
    local(c, show, () => {
      star(c, u, v, col, 7)
      const phase = t % 1
      circle(c, u, v, 10 + 32 * phase, col + '64', 1.8)
      const tx = dir * (R + 28)
      const ty = dir < 0 ? v + 102 : v
      line(c, u, v, tx, ty, col + 'b2', 1.3)
      label(c, tag, tx + 15 * dir, ty, 33, col, dir > 0 ? 'left' : 'right', 500)
    })
  }
  place(c, xo, yo, 1, () => {
    aura(c, 0, 0, R * 1.35, '#707070', 0.62)
    const halo = c.createRadialGradient(0, 0, R * 0.8, 0, 0, R * 1.16)
    halo.addColorStop(0, '#2a2a2a00')
    halo.addColorStop(0.57, '#bfbfbf4d')
    halo.addColorStop(0.62, '#8c8c8c29')
    halo.addColorStop(1, '#3e3e3e00')
    c.fillStyle = halo
    c.fillRect(-R * 1.2, -R * 1.2, R * 2.4, R * 2.4)
    const shade = c.createRadialGradient(-R * 0.49, -R * 0.52, 0, 0, 0, R)
    shade.addColorStop(0, '#393939')
    shade.addColorStop(0.7, '#141414')
    shade.addColorStop(0.975, '#060606')
    shade.addColorStop(1, '#2c2c2c')
    c.fillStyle = shade
    c.beginPath()
    c.arc(0, 0, R, 0, tau)
    c.fill()
    c.strokeStyle = '#cfcfcf3d'
    c.lineWidth = 0.85
    c.beginPath()
    for (let i = 0; i < 17; i++) {
      let down = false
      for (let j = 0; j <= 96; j++) {
        const [u, v, z] = i < 12 ? project(i * 30, j * 1.875 - 90) : project(j * 3.75, (i - 14) * 30)
        if (z < 0) {
          down = false
          continue
        }
        if (down) c.lineTo(u, v)
        else c.moveTo(u, v)
        down = true
      }
    }
    c.stroke()
    earth ??= sampleEarth()
    c.fillStyle = '#c7c7c7c2'
    for (const [x, y, z] of earth) {
      const along = x * co + y * so
      const d = along * ca + sa * z
      if (d < 0) continue
      const u = (y * co - x * so) * R,
        v = (along * sa - z * ca) * R
      const size = (0.0055 + 0.005 * d) * R
      c.fillRect(u - size * 0.5, v - size * 0.5, size, size)
    }
    circle(c, 0, 0, R, ice + '94', 1.6)
    circle(c, 0, 0, R * 1.08, blue + '3a')
    const [u, v] = project(114.27, 22.57)
    star(c, u, v, mint, 7)
    local(c, 1 - s(8.03, 8.65, t), () => {
      title(c, 'Yantian', 0, R + 72, 48)
      title(c, '7 shipments', 0, R + 131, 35, mint)
    })
    const seen = center * (1 - s(12.22, 12.85, t))
    pin(9.98, 53.54, ice, 'Hamburg', -1, seen)
    pin(114.27, 22.57, mint, 'Yantian', 1, seen)
  })
}
function icon(c: Ctx, i: number, t: number, col: string) {
  const paths = [
    'M-48 -20h64a12 12 0 1 0-12-12M-48 0h82a10 10 0 1 0-10-10M-35 20h50a13 13 0 1 1-13 13',
    'M-45 3l90 -8 -11 25H-27Z M-21 -1V-19H16V-3 M-11 -20V-34H4V-20 M-43 33q10 -8 20 0t20 0t20 0t20 0',
    'M-36 24V-13h12V24 M-6 24V-13H6V24 M24 24V-13H36V24 M-47 -23L0 -43 47 -23Z M-48 34H48 M-57 43H57',
    'M-37 -33H34V26Q34 35 25 35H-37Z M-37 -15H34 M-25 -1H-3V21H-25Z M8 0H25M8 11H25M8 22H25',
    'M-46 29L-20 1 -2 16 41 -25M14 -25H41V3M-47 -8L-26 -31 -7 -12',
  ]
  c.lineWidth = 4
  c.strokeStyle = col
  c.stroke(new Path2D(paths[i]))
  if (i === 1)
    for (let k = 0; k < 2; k++)
      circle(c, 0, -34, 20 + 15 * ((t * 1.7 + 0.5 * k) % 1), col + 'a0', 2, -1.38, 0.2)
}
function sources(c: Ctx, t: number) {
  const count = evidence.counts
  const rows: [string, string, number, number, string][] = [
    ['Open-Meteo', evidence.weather.gustKmh + ' km/h · simulated', 350, 192, blue],
    ['Tracking', evidence.stale.lagHours + ' h update gap', 362, 738, mint],
    ['Trade rules', count.regulations + ' simulated signals', 1564, 203, lavender],
    ['News', count.news + ' alert', 1560, 758, amber],
  ]
  rows.forEach(([name, detail, x, y, col], i) => {
    const a = s(8.68 + i * 0.46, 9.32 + i * 0.46, t)
    const dir = x < 960 ? -1 : 1
    const px = x + dir * 90 * (1 - a)
    local(c, a, () => {
      flow(c, px - 108 * dir, y, 960 + dir * 278, y < 500 ? 306 : 680, t + 0.36 * i, col, a)
      place(c, px, y - 24 + 4 * sin(t * 2 + i), 0.96, () => icon(c, i, t, col))
      title(c, name, px, y + 58, 40)
      title(c, detail, px, y + 110, 33, col)
    })
  })
  local(c, s(9.04, 9.7, t), () =>
    title(c, Object.values(count).reduce((a, b) => a + b, 0) + ' offline signals', 960, 93, 35, ice),
  )
}
function sweep(c: Ctx, r: number, start: number, amount: number, tone: string, width: number) {
  if (amount <= 0.0001) return
  circle(c, 0, 0, r, tone, width, -pi * 0.5 + start * tau, -pi * 0.5 + (start + amount) * tau)
}
function ticks(c: Ctx, r: number, step: number, count: number, fade: number) {
  for (let k = 0; k < count; k++) {
    const a = (tau * k) / count
    const rr = r + (k % step === 0 ? 18 : 7)
    line(
      c,
      sin(a) * r,
      -cos(a) * r,
      sin(a) * rr,
      -cos(a) * rr,
      k / count < fade ? ice + 'a6' : blue + '42',
      k % step === 0 ? 2 : 1.5,
    )
  }
}
function markets(c: Ctx, t: number) {
  const shrink = s(20.3, 21.82, t)
  const tone = [green, blue]
  const names = ['Tighter Chinese controls', 'Red Sea rerouting']
  const sub = ['on rare earths or tech?', 'to continue?']
  local(c, s(12.85, 13.8, t) * (1 - shrink), () => {
    title(c, 'Polymarket', 960, 129, 50, white)
    title(c, 'Simulated market prices', 960, 192, 34, light)
  })
  evidence.markets.slice(0, 2).forEach(({ yes }, i) => {
    const a = s(12.6 + i * 0.43, 14.16 + i * 0.43, t)
    const k = 1 + (0.5 - a * 0.5) - 0.368 * shrink + 0.045 * s(14, 20, t)
    const px = mix(i ? 1340 : 580, 318, shrink)
    const py = mix(486, i ? 683 : 291, shrink)
    const p = s(13.45 + i * 0.67, 15.28 + i * 0.67, t) * yes * 0.01
    const col = tone[i]
    local(c, a * (1 - s(23.48, 24.05, t)), () => {
      place(c, px, py, k, () => {
        aura(c, 0, 0, 309, col, 0.25)
        bead(c, 0, 0, 186, '#111111')
        ticks(c, 193, 10, 100, p)
        circle(c, 0, 0, 170, '#50505092', 14)
        sweep(c, 170, 0, p, col, 14)
        sweep(c, 155, 0, p, col + '88', 1)
        circle(c, 0, 0, 127, col + '2a', 1)
        star(c, sin(p * tau) * 170, -cos(p * tau) * 170, col, 9)
        title(c, yes + '%', 0, -15, 99, white)
        title(c, 'YES', 0, 64, 33, col)
      })
      local(c, 1 - s(20.15, 20.86, t), () => {
        title(c, names[i], i ? 1340 : 580, 782, 47, white)
        title(c, sub[i], i ? 1340 : 580, 840, 42, col)
      })
    })
  })
}

function risk(c: Ctx, t: number) {
  const r = evidence.supplier,
    f = r.factors
  const fold = s(23.76, 24.81, t),
    cap = s(25.48, 26.67, t)
  const spend = s(26.65, 27.7, t),
    go = s(29.35, 30.77, t)
  const X = mix(1385, 315, go),
    Y = height
  const gx = 213
  const left = 1 - s(29.15, 29.95, t)
  local(c, s(21.16, 22.17, t) * left, () => {
    const terms = [
      ['Markets', green, f.external_politics],
      ['Weather', blue, f.weather],
      ['Tracking', ice, f.telemetry],
      ['Trade rules', lavender, f.regulatory_change],
    ] as const
    // Merge the two market tracks into one weighted factor.
    local(c, 1 - s(23.69, 24.31, t), () => {
      for (let i = 0; i < 2; i++) flow(c, 480, 291 + i * 392, 762, 487, t + i * 0.4, i === 0 ? green : blue)
      const average = (evidence.markets[0].yes + evidence.markets[1].yes) / 2
      title(c, average + '%', 920, 469, 87, white)
      title(c, 'Average', 920, 557, 41, light)
      flow(c, 1075, 487, 1360, 487, t, mint, s(21.54, 22.26, t))
      title(c, '× 16 pts', 1221, 414, 43, mint)
      aura(c, 1554, 476, 269, green, 0.14)
      title(c, 'Risk points', 1554, 541, 40)
      title(c, 'before the cap', 1554, 599, 36, light)
    })
    // The value itself travels to the top row of the detailed breakdown.
    const pointX = mix(1554, gx + 389 - 47, fold)
    title(c, f.external_politics.toFixed(1), pointX, mix(441, 300, fold), mix(99, 49, fold), green)
    for (let i = 0; i < terms.length; i++) {
      const [name, col, value] = terms[i]
      const a = s(23.98 + 0.24 * i, 24.8 + 0.24 * i, t)
      const y = 300 + i * 154
      local(c, a, () => {
        place(c, gx - 56, y, 0.62 + 0.09 * (1 - fold), () => icon(c, [4, 0, 1, 2][i], t, col))
        label(c, name, gx + 13, y, 39, ice)
        if (i > 0) label(c, value.toFixed(1), gx + 389, y, 49, col, 'right', 520)
        const x = gx + 428
        if (i > 0 || fold > 0.4) flow(c, x, y, 1015, 455, t + i * 0.26, col, i ? a : s(0.4, 1, fold))
      })
    }
    local(c, s(24.2, 25.22, t), () => {
      const kx = 1020
      const dx = mix(0, 65, cap)
      line(c, kx, 336, kx, 562, '#7d7d7d', 1.5)
      star(c, kx, 455, ice, 9)
      line(c, kx + dx + 27, 363, kx + dx + 27, 546, amber, 3)
      label(c, r.external_raw.toFixed(1) + ' pts', 948, 277, 36, light, 'right')
      local(c, cap, () => {
        label(c, 'Cap ' + r.external_cap, kx + dx + 24, 611, 38, amber, 'center')
        flow(c, kx + dx + 30, 455, 1182, 455, t, amber, cap)
      })
    })
  })
  local(c, s(24.19, 25.23, t), () => {
    place(c, X, Y, 1 - go * 0.26, () => {
      aura(c, 0, 0, 308, '#353535', 0.31)
      bead(c, 0, 0, 207, '#050505')
      circle(c, 0, 0, 190, '#393939', 16)
      const a = (cap * r.external) / 100,
        b = (spend * r.internal) / 100
      sweep(c, 190, 0, a, amber, 16)
      sweep(c, 190, a + 0.005, b, mint, 16)
      ticks(c, 205, 10, 100, a + b)
      star(c, 190 * sin(tau * (a + b)), -190 * cos(tau * (a + b)), ice, 5)
      title(c, 'Guangzhou', 0, -306, 53)
      local(c, 1 - s(26.65, 27.04, t), () => {
        title(c, 'External', 0, -54, 36, light)
        title(c, cap < 0.85 ? r.external_raw.toFixed(1) : String(r.external), 0, 32, 93, amber)
      })
      local(c, s(27.02, 27.51, t), () => {
        title(c, r.total + '', 0, -26, 103)
        title(c, 'Risk / 100', 0, 62, 37, light)
      })
      local(c, cap * left, () => {
        title(c, 'External   ' + r.external, 0, 283, 38, amber)
        local(c, spend, () => title(c, 'Internal    ' + r.internal, 0, 344, 38, mint))
      })
    })
  })
}

// Project the magnetic rotor as a cutaway with a moving highlight across its poles.
function rotor(c: Ctx, t: number) {
  c.rotate(-0.27)
  const shaft = c.createLinearGradient(0, -16, 0, 16)
  ;['#4f4f4f', '#e4e4e4', '#7c7c7c', '#414141'].forEach((col, i) => shaft.addColorStop(i / 3, col))
  c.fillStyle = shaft
  c.fillRect(-142, -13, 285, 26)
  c.strokeStyle = ice + 'af'
  c.lineWidth = 1.5
  c.strokeRect(-142, -13, 285, 26)
  for (let i = 0; i < 7; i++) {
    const x = -76 + i * 22
    const g = c.createLinearGradient(x, -59, x, 59)
    for (const [j, color] of ['#363636', '#b36635', '#ffcca1', '#de8447', '#7b3b22', '#492e2d'].entries())
      g.addColorStop(j / 5, color)
    c.fillStyle = g
    c.fillRect(x, -59, 20, 118)
  }
  for (let i = 0; i < 16; i++) {
    const a = t * 1.6 + (i * tau) / 16
    if (cos(a) < 0) continue
    line(c, -80, sin(a) * 59, 76, sin(a) * 59, '#ffecdb77', 2)
  }
  for (const sign of [-1, 1]) {
    c.fillStyle = shaft
    c.fillRect(76 * sign - 8, -67, 16, 134)
    c.strokeStyle = ice
    c.strokeRect(76 * sign - 8, -67, 16, 134)
  }
  // Schematic magnetic field, drawn behind the text layer.
  for (let i = 0; i < 6; i++)
    for (const side of [-1, 1]) {
      const radius = 50 + i * 15
      c.beginPath()
      c.moveTo(-92, side * 33)
      c.bezierCurveTo(-146, side * radius * 1.36, 146, side * radius * 1.36, 92, side * 33)
      c.strokeStyle = i === 3 ? '#ffd1808a' : '#dda96555'
      c.lineWidth = 1.4
      c.stroke()
    }
}
function pump(c: Ctx, t: number) {
  const shell = c.createLinearGradient(0, -56, 0, 56)
  shell.addColorStop(0, '#606060')
  shell.addColorStop(0.4, '#252525')
  shell.addColorStop(0.9, '#161616')
  shell.addColorStop(1, '#4c4c4c')
  c.lineWidth = 2.2
  c.strokeStyle = '#cdcdcd'
  c.fillStyle = shell
  const shape = new Path2D(
    'M-65 -53L-38 -53L-25 -37H51L70 -27H86V28H69L52 37H-25L-41 53H-65Z M-39 -50V48M-25 -37V37M52 37V-37M70 -27V27 M-63 -53V-77H-38V-53 M-71 -76H-31 M-97 -17H-64V17H-97Z M-98 -26V26 M-43 50V60H57V50 M-61 61H72 M0 -37V-53H38V-37',
  )
  c.fill(shape)
  c.stroke(shape)
  for (let i = -3; i <= 3; i++) line(c, -23, i * 9, 51, i * 9, blue + 'b4', 2)
  line(c, -95, 0, 68, 0, mint, 1.8)
  const u = (t * 0.86) % 1
  star(c, -35 + u * 93, 0, mint, 3)
}
function chain(c: Ctx, t: number) {
  const a = s(30.15, 30.92, t)
  const z = s(34.15, 35.63, t)
  const xu = mix(915, 430, z),
    yu = mix(665, 471, z)
  local(c, a * (1 - s(34.15, 34.9, t)), () => {
    place(c, 915, 284, 0.97, () => turbine(c, t, 103))
    title(c, 'Impeller', 915, 119, 42)
    title(c, 'Two suppliers', 915, 443, 34, light)
    flow(c, 475, 448, 779, 290, t, mint, a)
    flow(c, 475, 526, 769, 665, t, gold, s(30.17, 31.12, t))
    title(c, 'Magnetic rotor', 915, 818, 41)
    local(c, s(30.85, 31.68, t), () => title(c, 'Only one supplier', 915, 868, 35, gold))
    proof.part.products.forEach((id, i) => {
      const y = 229 + 263 * i
      const q = s(30.49 + i * 0.28, 31.8 + i * 0.28, t)
      local(c, q, () => {
        flow(c, 1047, 284, 1411, y - 22, t + 1.11 * i, mint, q)
        flow(c, 1075, 665, 1411, y + 22, t + 1.11 * i, gold, q)
        place(c, 1532, y, 1, () => pump(c, t))
        label(c, id.replace('FG-', ''), 1670, y, 38, white)
      })
    })
  })
  local(c, s(30.1, 31.19, t), () => {
    place(c, xu, yu, 1 + z * 0.91, () => {
      aura(c, 0, 0, 230, '#f87838', 0.21)
      rotor(c, t)
    })
  })
  local(c, s(34.88, 35.65, t), () => {
    title(c, 'Magnetic rotor', 430, 777, 42, white)
    label(c, 'Guangzhou', 946, 250, 42, light)
    label(c, number(evidence.rotor.confirmed) + ' rotors', 942, 367, 85, white)
    code(c, evidence.rotor.shipment, 949, 469, ice, 'left', 32)
    const q = s(35.64, 36.98, t)
    flow(c, 732, 550, 1619, 550, t, gold, q)
    local(c, s(35.69, 36.59, t), () => {
      place(c, 815, 699, 1.07, () => icon(c, 2, t, lavender))
      label(c, 'Trade alert', 946, 664, 40, lavender)
      label(c, 'Check customs clearance', 946, 732, 50, white)
      label(c, 'Draft only', 946, 817, 37, mint)
    })
  })
}
export function drawSignals(c: Ctx, t: number) {
  c.save()
  c.lineCap = 'round'
  c.lineJoin = 'round'
  dust(c, t)
  local(c, 1 - s(8.06, 9.12, t), () => book(c, t))
  local(c, s(5.52, 6.6, t) * (1 - s(12.59, 13.91, t) * 0.86) * (1 - s(20, 22, t)), () => globe(c, t))
  local(c, 1 - s(12.3, 12.99, t), () => sources(c, t))
  local(c, s(12.54, 13.02, t), () => markets(c, t))
  local(c, s(20.8, 21.69, t) * (1 - s(34.12, 34.92, t)), () => risk(c, t))
  if (t > 29.55) chain(c, t)
  c.restore()
}
