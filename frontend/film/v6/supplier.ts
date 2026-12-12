import { type Ctx, local, label, aura, bead, line, mint, light, white, s, mix, gate, pi, tau } from '../ink'

const { sin, cos } = Math
type Point = [number, number, number?]

// Project both metal bezels and the folded letter from the same lens. The
// third coordinate lets the hinge swing forward while the letter rises behind it.
function lens(c: Ctx, x: number, y: number, scale: number, yaw: number, tilt: number, roll: number) {
  function project([u, v, w = 0]: Point): [number, number] {
    const a = cos(yaw) * u + sin(yaw) * w
    const z = cos(yaw) * w - sin(yaw) * u
    const b = cos(tilt) * v - sin(tilt) * z
    const k = (scale * 1600) / (1600 - z * cos(tilt) - v * sin(tilt))
    return [x + k * (a * cos(roll) - b * sin(roll)), y + k * (a * sin(roll) + b * cos(roll))]
  }
  function finish(p: Point, q: Point, colors: string[]) {
    const g = c.createLinearGradient(...project(p), ...project(q))
    colors.forEach((value, i) => g.addColorStop(i / (colors.length - 1), value))
    return g
  }
  function plane(edges: Point[], surface: CanvasGradient, edge: string, width = 1.6) {
    c.beginPath()
    for (const p of edges) c.lineTo(...project(p))
    c.closePath()
    c.fillStyle = surface
    c.fill()
    c.lineWidth = width * scale
    c.strokeStyle = edge
    c.stroke()
  }
  function rule(p: Point, q: Point, color: string, w = 1) {
    line(c, ...project(p), ...project(q), color, w * scale)
  }
  function sweep(t: number) {
    const from: Point = [-322 * cos(t), -322 * sin(t)]
    const to: Point = [322 * cos(t), 322 * sin(t)]
    const glint = finish(from, to, [
      '#13201e',
      '#c3d6d1',
      '#35413d',
      '#101815',
      '#626e68',
      '#e2f6ec',
      '#27302e',
    ])
    for (const [r, w, z] of [
      [342, 1.4, -12],
      [342, 3.8, 12],
      [335, 1.1, 12],
      [318, 1.3, 12],
    ]) {
      c.beginPath()
      for (let j = 0; j <= 180; j++) {
        const a = (tau * j) / 180
        c.lineTo(...project([r * cos(a), r * sin(a), z]))
      }
      c.strokeStyle = glint
      c.lineWidth = w * scale
      c.stroke()
    }
    for (let i = 0; i < 240; i++) {
      const a = (i / 240) * tau + t * 0.086
      rule([342 * cos(a), 342 * sin(a), -12], [342 * cos(a), 342 * sin(a), 12], '#dcf7ed65', 1.22)
    }
    for (const a of [t, t + pi]) {
      const p = project([342 * cos(a), 342 * sin(a), 12])
      aura(c, ...p, 94 * scale, mint, 0.45)
      for (let i = 0; i < 48; i++) {
        const b = a - i * 0.008
        local(c, (1 - i / 48) ** 2, () =>
          bead(c, ...project([342 * cos(b), 342 * sin(b), 12]), 2.8 * scale, mint),
        )
      }
      bead(c, ...p, 4.1 * scale, white)
    }
  }
  function envelope(t: number, opening: number, lift: number) {
    // The overlap at the side seams casts a fine line onto the lower fold.
    const u = 64 * sin(t * 0.71)
    const v = -115
    const a: Point = [-185, v],
      b: Point = [185, v],
      e: Point = [185, 115],
      f: Point = [-185, 115]
    const seam = '#a3e6ce'
    const upper = () =>
      plane(
        [a, b, [0, v + 168 * cos(opening * pi), 168 * sin(opening * pi)]],
        finish([-182 + u, -112], [148 + u, 41], ['#031710', '#276452', '#89bfa8', '#154739', '#10231e']),
        seam,
      )
    const shade = finish([-176, -116], [82, 108], ['#0b241d', '#040807', '#27443a'])
    plane([a, b, e, f], shade, seam)
    if (opening > 0.5) upper()
    // The inside of the pocket brightens gradually as the flap uncovers it.
    local(c, s(0.06, 0.65, opening), () => {
      const y = -95 - lift * 120
      const paper = finish([-150 + u, y], [142, 123], ['#aac2ba', '#f7fcfa', '#e7f2ef', '#93aba3'])
      plane(
        [
          [-148, y, 2],
          [148, y, 2],
          [148, 96, 2],
          [-148, 96, 2],
        ],
        paper,
        white,
      )
      rule([-106, y + 42, 3], [-38, y + 42, 3], '#205a46', 10)
      for (let j = 0; j < 3; j++) {
        rule([-106, y + 76 + j * 24, 3], [105 - j * j * 18, y + 76 + j * 24, 3], '#517267', 5.3)
      }
    })
    plane(
      [a, [0, 20, 7], b, e, f],
      finish([-174, -60], [157, u], ['#174f3d', '#85b6a2', '#173529', '#396955', '#072b20']),
      seam,
    )
    plane(
      [f, [-15, 5, 9], [0, 17, 9], [15, 5, 9], e],
      finish([-180 + u, 40], [154 + u, 78], ['#235540', '#0d281e', '#50866e', '#236047']),
      seam,
    )
    rule([-169, 109, 9], [-14, 10, 9], '#253f36', 1.7)
    if (opening <= 0.5) upper()
  }
  function parcel() {
    const a: Point = [0, -139, 1],
      b: Point = [141, -72, 2],
      d: Point = [-141, -72, 2]
    const e: Point = [-141, 89, 2],
      f: Point = [0, 163, 23],
      g: Point = [141, 89, 2],
      m: Point = [0, 0, 23]
    plane([d, m, f, e], finish(d, f, ['#143429', '#317159', '#0b211c']), mint)
    plane([m, b, g, f], finish(m, g, ['#6baa92', '#174e3c', '#17322b']), mint)
    plane([a, b, m, d], finish(a, m, ['#a0d4c0', '#467c69', '#194335']), mint)
    rule([-71, -105, 2], [70, -35, 12], '#b3f3d7', 14)
    rule([70, -35, 12], [70, 32, 12], '#b3f3d7', 14)
  }
  return { sweep, envelope, parcel }
}

// An anonymous comparison for an eligible group, after buyer approval.
// The reply is an illustrative offer. No shipment is confirmed here.
export function supplier(c: Ctx, t: number) {
  c.save()
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.fillStyle = '#000'
  c.fillRect(0, 0, 1920, 1080)
  const turn = s(-0.39, 2.52, t)
  const read = s(1.95, 4.06, t)
  const join = s(12.54, 14.2, t)
  const travel = s(13.13, 15.28, t)
  const arrive = s(14.86, 15.65, t)
  const x = 960 - 465 * read + 28 * join + 24 * sin(0.57 * t)
  const y = 520 + 16 * cos(0.77 * t) - 64 * join
  const size = 1.18 - 0.21 * turn - 0.048 * read - 0.216 * join + 0.028 * sin(1.42 * t)
  const yaw = 0.68 * (1 - turn) + 0.13 * sin(1.06 * t)
  const tilt = 0.17 * (1 - turn) + 0.068 * cos(0.85 * t)
  const roll = -0.28 * (1 - turn) + 0.04 * sin(0.91 * t)
  aura(c, x, y, 545 * size, mint, 0.111)
  const rim = lens(c, x, y, size, yaw, tilt, roll)
  rim.sweep(0.63 * t)
  local(c, s(12.93, 13.95, t), () => {
    aura(c, 1920 - x, y, 527 * size, mint, 0.102)
    lens(c, 1920 - x, y, size, -yaw + 0.81 * (1 - join), tilt, -roll).sweep(0.63 * t + 1)
  })
  // A single reply crosses the gap and lands in the buyer's inbox.
  local(c, s(13.44, 14.19, t), () => {
    const p = (u: number, d: number): [number, number] => [mix(x, 1920 - x, u), y - 109 * sin(u * pi) + d]
    for (const d of [-5, 0, 5]) {
      c.beginPath()
      for (let i = 0; i <= 80; i++) c.lineTo(...p(mix(0.249, 0.751, i / 80), d))
      c.strokeStyle = d ? '#83e2ba37' : '#83e2baaa'
      c.lineWidth = d ? 1.4 : 2.2
      c.stroke()
    }
    for (let i = 0; i < 3; i++) {
      const u = 0.25 + 0.5 * ((t * 0.53 + i / 3) % 1)
      const z = sin((u - 0.25) * tau)
      aura(c, ...p(u, 0), 38, mint, 0.53 * z)
      bead(c, ...p(u, 0), 5 * z, white)
    }
    rim.parcel()
  })
  const fly = sin(travel * pi)
  const opened = s(0.65, 2.34, t) * (1 - s(11.98, 13.28, t))
  const letter = s(1.75, 2.84, t) * (1 - s(11.85, 12.76, t))
  const mailX = mix(x, 1920 - x, travel)
  const mailY = y + 47 * size * letter - 109 * fly
  lens(
    c,
    mailX,
    mailY,
    size * (1 - 0.49 * fly + 0.085 * sin(pi * arrive)),
    yaw - 0.33 * fly,
    tilt,
    roll - 0.23 * sin(travel * tau),
  ).envelope(t, opened, letter)
  const left = 922 + 25 * cos(t * 0.62)
  local(c, s(0.19, 1, t), () => label(c, 'Example', 1796, 104, 39, light, 'right'))
  local(c, gate(t, 3.55, 9.12, 0.46), () => {
    label(c, 'Walter  ·  Buyer approved', left, 285, 45, mint)
    for (const [i, txt] of ['Others deliver on time', 'more often.', 'Can you ship earlier?'].entries()) {
      const at = [3.78, 4.14, 6.12][i]
      const f = s(at, at + 0.55, t)
      local(c, f, () =>
        label(c, txt, left, 433 + i * 98 + (i === 2 ? 49 : 0) + 19 * (1 - f), 80, i === 2 ? mint : white),
      )
    }
  })
  local(c, gate(t, 9, 13.27, 0.46), () => {
    label(c, 'Supplier reply', left, 305, 47, mint)
    for (const [i, txt] of ['We can send half', 'tomorrow.'].entries()) {
      const at = 9.33 + i * 0.92
      const f = s(at, at + (i ? 0.59 : 0.86), t)
      local(c, f, () => {
        const n = Math.floor(txt.length * f)
        const y = 472 + i * 117
        const msg = txt.slice(0, n)
        label(c, msg, left, y, 98, i ? mint : white)
        const next = i ? 12.46 : 10.24
        if (t < next) {
          c.font = '510 98px "Inter Variable"'
          c.letterSpacing = '-5.194px'
          const x = left + c.measureText(msg).width + 11
          local(c, 1 - s(next - 0.18, next, t), () => line(c, x, y - 42, x, y + 39, mint, 4))
        }
      })
    }
  })
  local(c, s(13.24, 14.09, t), () => {
    label(c, 'Supplier', x, y + 338, 65, white, 'center')
    label(c, 'Buyer', 1920 - x, y + 338, 65, white, 'center')
  })
  c.restore()
}
