import { type Ctx, amber, aura, code, label, light, line, local, mint, mix, pi, s, tau, white } from './ink'
import { impellers } from '../src/launch/profiles.json'

// One vane per delivered line, in receipt order. The blade stays at its own angle
// throughout the date change so that the difference between the two tests is visible.
const lead = impellers[0].lines.findIndex((row) => row.po === '4500318907' && row.line === 1)
const month = 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ')
const date = (d: string) => d.slice(8) + ' ' + month[Number(d.slice(5, 7)) - 1] + ' ' + d.slice(0, 4)
type Point = { x: number; y: number; z: number }
function path(c: Ctx, pts: Point[], paint: string | CanvasGradient, stroke = 0) {
  c.beginPath()
  pts.forEach(({ x, y }, i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
  if (stroke) {
    c.lineWidth = stroke
    c.strokeStyle = paint
    c.stroke()
  } else {
    c.closePath()
    c.fillStyle = paint
    c.fill()
  }
}
function gradient(c: Ctx, a: Point, b: Point, ...colors: string[]) {
  const g = c.createLinearGradient(a.x, a.y, b.x, b.y)
  colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v))
  return g
}

function profile(c: Ctx, t: number, index: number) {
  const supplier = impellers[index]
  const divide = s(10.65, 13.28, t)
  const enter = index ? s(10.7, 13.32, t) : 1
  if (!enter) return
  const close = s(16.88, 18.3, t)
  const open = 1 - s(-0.26, 2.52, t)
  const change = s(4.87, 8.48, t)
  const yaw = 0.38 * Math.cos(0.82 * t) - 0.37 * open + 0.67 * (1 - enter) + 0.22 * divide * (index ? -1 : 1)
  const pitch =
    -0.14 - 0.23 * Math.sin(1.02 * t) - 0.65 * open - 0.2 * Math.sin(change * pi) + 0.43 * (1 - enter)
  const spin = 0.128 * t + 0.48 * change + 0.87 * divide + 0.9 * close - 0.22 * open - 0.96 * (1 - enter)
  const turn = tau / supplier.total
  const cos = Math.cos(yaw),
    sin = Math.sin(yaw),
    cy = Math.cos(pitch),
    sy = Math.sin(pitch)
  function project(theta: number, r: number, height = 0) {
    const x = r * Math.cos(theta),
      y = r * Math.sin(theta)
    const z = y * sy + height * cy
    const depth = z * cos - x * sin
    const k = 2450 / (2450 - depth)
    return { x: (x * cos + z * sin) * k, y: (y * cy - height * sy) * k, z: depth }
  }
  const theta = (i: number) => (i - lead) * turn - pi / 2 + spin
  const first = project(theta(lead), 414)
  const scale = 1 + 3.68 * open - 0.106 * divide + 0.031 * Math.sin(t * 1.53) + 3.8 * close
  const dx = index ? 1920 - 480 * enter + 890 * (1 - enter) : 960 - 480 * divide
  c.save()
  const aim = 960 + 480 * s(16.94, 17.84, t)
  c.translate(
    960 + (dx - aim) * (1 + 4.4 * close) - first.x * scale * open,
    485 - first.y * scale * open + 48 * open,
  )
  c.scale(scale, scale)
  const basis = s(4.95, 5.63, t)
  const arcs = supplier.lines.map((row, i) => {
    const phase = 5.1 + (2.39 * i) / (supplier.total - 1)
    const target = s(phase, phase + 0.55, t)
    const switchDate = target >= 0.5
    const metRequest = row.daysVsRequest <= 0
    const metPromise = row.daysVsPromise <= 0
    const changed = metRequest !== metPromise
    const met = switchDate ? metRequest : metPromise
    const late = mix(Number(!metPromise), Number(!metRequest), target)
    const angle = theta(i)
    const surge = target >= 1 ? 0 : Math.sin(target * pi)
    const radius = 317 + 74 * late + surge * 30
    const lift = 32 + surge * (changed ? 80 : 25)
    const focus = project(angle, radius, lift)
    return { angle, focus, row, lift, radius, met, changed, surge }
  })
  const count = arcs.filter((a) => a.met).length
  const curve = (a: number, b: number, r: number, h: number, n: number) =>
    Array.from({ length: n + 1 }, (_, i) => project(mix(a, b, i / n), r, h))
  // Fine engraved lines on the same axis as the impeller.
  const lightAngle = 1.28 * t + 0.26 * spin
  for (const [r, opacity] of [
    [255, 0.29],
    [262, 0.12],
    [282, 0.32],
    [352, 0.18],
    [428, 0.15],
    [439, 0.32],
  ]) {
    const shine = project(lightAngle, r)
    const glint = gradient(
      c,
      { ...shine, x: -shine.x, y: -shine.y },
      shine,
      '#f8fffc88',
      '#4d605b26',
      '#d5d9d89e',
      '#323a3888',
      '#edfffc',
    )
    local(c, opacity, () => path(c, curve(0, tau, r, 0, 180), glint, 1.3))
  }
  for (let i = 0; i < supplier.total * 6; i++) {
    const a = theta(i / 6)
    const A = project(a, 443),
      B = project(a, i % 6 === 0 ? 453 : 447)
    line(c, A.x, A.y, B.x, B.y, i % 6 === 0 ? '#d8e6e5a0' : '#b0c6c366', i % 6 === 0 ? 1.8 : 1)
  }
  for (const { angle, focus, row, lift, radius, met, changed, surge } of arcs.sort(
    (a, b) => a.focus.z - b.focus.z,
  )) {
    const color = met ? mint : amber
    const half = 0.414 * turn
    const shaft = project(angle - 0.055, 262, 0)
    const top = (r: number, h: number) => project(angle, r, h)
    const a = angle - half,
      b = angle + half
    const w = 30
    const inside = radius - w,
      outside = radius + w
    // A brushed, dark lower surface catches a moving key light. The short
    // vane is the order line itself, with a bright edge cut into its face.
    const shine = Math.pow(0.5 + 0.5 * Math.cos(angle + lightAngle), 5)
    const shine2 = Math.pow(0.5 + 0.5 * Math.sin(2 * angle - lightAngle), 4)
    const rail = [project(a - 0.055, 269), project(b - 0.055, 269), project(b, 420), project(a, 420)]
    path(c, rail, gradient(c, rail[0], rail[2], '#09100f', '#25322e', '#101314', '#050505'))
    local(c, 0.12 + 0.5 * shine, () => path(c, [rail[0], rail[3]], white, 1.15))
    local(c, 0.22, () => path(c, [shaft, focus], color, 1.8))
    local(c, 0.38 + 0.34 * shine2 + 0.18 * surge, () => {
      aura(c, focus.x, focus.y, 68 + 39 * surge, color, 0.38)
    })
    // Front and back rims stay rigid when the camera rolls.
    const corners = (height: number) => [
      project(a, inside, height),
      project(b, inside, height),
      project(b, outside, height),
      project(a, outside, height),
    ]
    const up = corners(lift),
      base = corners(lift - 31)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      const u = up[i],
        v = up[j]
      if ((v.x - u.x) * (base[i].y - u.y) - (v.y - u.y) * (base[i].x - u.x) < 0) continue
      path(c, [u, v, base[j], base[i]], gradient(c, base[i], u, '#090d0d', '#252d2b', color + 'b0'))
      path(c, [base[i], u], white + '44', 1.1)
    }
    path(c, up, gradient(c, up[0], up[2], '#2d3936', '#080e0c', '#0c110f', '#36413e'))
    path(c, [...up, up[0]], color + 'a8', 1.45)
    local(c, 0.13 + 0.4 * shine2, () => path(c, [up[0], up[1], up[2]], white, 1.7))
    const glow = gradient(
      c,
      top(inside, lift),
      top(outside, lift),
      color + '2a',
      color + '89',
      color + '55',
      color + '0a',
    )
    path(c, up, glow)
    const band = (r: number, h: number, span: number) =>
      curve(a + 0.007, b - 0.007, r, h, 6).concat(curve(b - 0.007, a + 0.007, r + span, h, 6))
    path(c, band(radius - 10, lift, 20), color)
    path(c, curve(a + 0.007, b - 0.007, radius - 10, lift, 6), '#ffffffb5', 1.8)
    local(c, 0.45 * shine + 0.5 * shine2 + surge * 0.4, () => aura(c, focus.x, focus.y, 32, white, 0.77))
    if (changed && surge > 0)
      local(c, surge, () => {
        const p0 = project(angle, 317, lift - 35)
        path(c, [p0, focus], gradient(c, p0, focus, mint + '00', amber), 3)
        aura(c, focus.x, focus.y, 82, amber, 0.62)
      })
    // The actual receipt date is engraved beside its mark in the macro shot.
    local(c, s(0.26, 0.65, open), () => {
      const center = top(468, 2)
      const end = project(b, 468, 2),
        start = project(a, 468, 2)
      c.translate(center.x, center.y)
      c.rotate(Math.atan2(end.y - start.y, end.x - start.x))
      code(c, date(row.actual), 0, 0, white, 'center', 9)
      code(c, row.po + ' / ' + row.line, 0, -13, light, 'center', 7)
    })
  }
  local(c, s(1.35, 2.18, t) * s(0.48, 0.97, enter) * (1 - s(16.83, 17.31, t)), () => {
    // The words remain normal to the camera as the mechanical ring turns.
    const lens = 1 - 0.6 * open
    c.scale(lens, lens)
    label(c, supplier.city, 0, -106, 56, white, 'center', 540)
    label(c, String(count), -74, -3, 119, mint, 'center', 545)
    label(c, 'of ' + supplier.total, 72, 10, 57, white, 'center', 465)
    local(c, 1 - s(0, 0.52, basis), () =>
      label(c, 'By promised date', 0, 100 - 35 * basis, 37, light, 'center'),
    )
    local(c, s(0.49, 1, basis), () =>
      label(c, 'By requested date', 0, 100 + 35 * (1 - basis), 37, light, 'center'),
    )
  })
  c.restore()
}

export function fingerprint(c: Ctx, t: number) {
  local(c, 1 - s(17.65, 18, t), () => {
    profile(c, t, 1)
    profile(c, t, 0)
  })
}
