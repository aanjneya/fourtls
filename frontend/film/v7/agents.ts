// Three independent agents contribute evidence to the same supplier record.
// A single camera move leaves us inside the outreach agent's next message.
import { type Ctx, local, line, sheet, mint, white, aura, bead, mix, s, gate, pi, tau } from '../ink'
import { core } from '../v5/profile'
import { supplier } from '../v6/supplier'

const { sin, cos } = Math
type XY = [number, number]
type Point = [number, number, number]
type Ink = string | CanvasGradient

function gradient(c: Ctx, from: XY, to: XY, colors: string[]) {
  const g = c.createLinearGradient(...from, ...to)
  colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v))
  return g
}

function contour(c: Ctx, pts: XY[], paint: Ink, edge?: Ink, width = 1) {
  c.beginPath()
  for (const p of pts) c.lineTo(...p)
  c.closePath()
  c.fillStyle = paint
  c.fill()
  if (edge) {
    c.strokeStyle = edge
    c.lineWidth = width
    c.stroke()
  }
}

// Planar faces under a rotating three-quarter view. The barcode and two
// halves of the sealing band share the same vanishing points as the carton.
function delivery(c: Ctx, t: number) {
  const yaw = 0.68 + 0.23 * sin(t * 0.89)
  const tilt = 0.39 + 0.115 * cos(t * 1.04)
  function xyz([x, y, z]: Point): XY {
    const u = x * cos(yaw) + z * sin(yaw)
    const v = z * cos(yaw) - x * sin(yaw)
    const k = 1470 / (1470 - (v * cos(tilt) - y * sin(tilt)))
    return [k * u, k * (v * sin(tilt) + y * cos(tilt))]
  }
  function face(p: Point[], colors: string[], edge = '#a4d5c3', width = 1.65) {
    const corners = p.map(xyz)
    contour(c, corners, gradient(c, corners[0], corners[2], colors), edge, width)
  }
  const front = (x: number, y: number): Point => [x, y, 136]
  const top = (x: number, z: number): Point => [x, -122, z]
  const side = (z: number, y: number): Point => [-136, y, z]
  face(
    [side(-136, -122), side(136, -122), side(136, 122), side(-136, 122)],
    ['#154f40', '#539681', '#102d23', '#091b13'],
  )
  face(
    [front(-136, -122), front(136, -122), front(136, 122), front(-136, 122)],
    ['#2d6851', '#5b9880', '#275c4b', '#103429'],
  )
  face(
    [top(-136, -136), top(136, -136), top(136, 136), top(-136, 136)],
    ['#c5f7df', '#4c8a77', '#6ca28d', '#1b503e'],
  )
  face([top(-26, -136), top(26, -136), top(26, 136), top(-26, 136)], ['#547568', '#edfdf8', '#7d9c90'])
  face(
    [front(-26, -122), front(26, -122), front(26, -45), front(-26, -45)],
    ['#bdccbe', '#689483', '#8abfa8'],
  )
  face([side(-92, -58), side(48, -58), side(48, 31), side(-92, 31)], ['#acc3b6', '#f3fff7', '#b2cabf'])
  for (let j = 0; j < 20; j++) {
    const q = -78 + 5.33 * j
    line(c, ...xyz(side(q, -44)), ...xyz(side(q, 10)), '#17352b', 1.8 + ((j * 13) % 7) * 0.4)
  }
  const symbol = (x: number, y: number) => xyz(front(x, y))
  for (const z of [56, 87]) {
    line(c, ...symbol(z, 40), ...symbol(z, 77), '#082e24', 6)
    line(c, ...symbol(z, 35), ...symbol(z - 11, 49), '#082e24', 6)
    line(c, ...symbol(z, 35), ...symbol(z + 11, 49), '#082e24', 6)
  }
  line(c, ...symbol(38, 88), ...symbol(106, 88), '#082e24', 6)
  // Contact shadows along the top seam and bright rim on the leading edge.
  line(c, ...symbol(-136, -122), ...symbol(-136, 122), '#d0fff2', 2)
  line(c, ...symbol(-135, -118), ...symbol(135, -118), '#0c201c55', 5)
  line(c, ...symbol(-135, 116), ...symbol(135, 116), '#0c201c77', 5)
  line(c, ...xyz(top(0, -136)), ...xyz(top(0, 136)), '#31584c', 3)
  for (const i of [1, -1]) {
    const band = (n: number) => xyz(top(i * n, -136))
    line(c, ...band(26), ...xyz(top(26 * i, 136)), '#cdffed', 2)
    line(c, ...symbol(26 * i, -122), ...symbol(26 * i, -45), '#a6d9c690', 2)
  }
  const read = s(0.77, 2.77, t)
  const y = -116 + read * 232
  local(c, gate(t, 0.77, 2.77, 0.32), () => {
    for (const dy of [-1, 1]) {
      const down = Math.min(122, Math.max(-122, y + dy * 50))
      for (const [a, b, x, z] of [
        [side(-136, y), side(136, y), side(-136, down), side(136, down)],
        [front(-136, y), front(136, y), front(-136, down), front(136, down)],
      ]) {
        const p = xyz(a),
          q = xyz(b)
        contour(
          c,
          [p, q, xyz(z), xyz(x)],
          gradient(c, p, [p[0], p[1] + down - y], ['#81ffcc85', '#81ffcc00']),
        )
        line(c, ...p, ...q, '#cbfff1', 3)
      }
    }
    aura(c, ...xyz(front(-136, y)), 80, mint, 0.8)
  })
}

// A turned brass token. Project both faces and the milled edge with the
// same yaw as the raised mark, so the reflection slides across the bevel.
function pricing(c: Ctx, t: number) {
  const a = 0.43 + 0.33 * sin(1.47 * t + 0.89)
  const shine = 0.08 + sin(0.63 * t) * 1.3
  const p = (u: number, v: number, h = 0): XY => [u * cos(a) + h * sin(a), v]
  const slit = (r: number, h: number, b: number): XY => p(r * cos(b), r * sin(b), h)
  const polar = (r: number, h: number) => Array.from({ length: 160 }, (_, i) => slit(r, h, (i * tau) / 160))
  const brass = ['#321c11', '#ba7f43', '#fff1bb', '#916032', '#52301c', '#e5b774', '#53361b']
  const g = gradient(c, [-30, -171], [58, 185], brass)
  const face = gradient(c, slit(180, 0, shine), slit(-180, 0, shine), [
    '#3c250f',
    '#d3a462',
    '#634225',
    '#edc58b',
    '#4a2911',
  ])
  c.save()
  c.rotate(-0.16 + 0.1 * cos(t))
  contour(c, polar(177, -34), g, g, 4)
  for (let i = 0; i < 180; i++) {
    const th = (i * tau) / 180
    line(c, ...slit(177, -34, th), ...slit(177, 0, th), '#09130f', 7)
    line(c, ...slit(177, -34, th), ...slit(177, 0, th), i % 2 ? '#eec78f' : '#9a7046', 3.6)
  }
  contour(c, polar(177, 0), face, g, 9)
  contour(c, polar(164, 1), '#17070055', '#fbdfae', 2.4)
  contour(c, polar(155, 1), '#381c0796', g, 3)
  for (let j = 0; j < 120; j++) {
    const th = (j * tau) / 120
    line(c, ...slit(151, 3, th), ...slit(145, 3, th), '#fff3c788', 2.5)
  }
  c.scale(cos(a), 1)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = '550 213px "Inter Variable"'
  for (let i = 0; i < 8; i++) {
    c.fillStyle = i === 7 ? '#fff1c8' : '#3e220f'
    c.fillText('%', i * sin(a), 17 - i)
  }
  c.restore()
}

function bezel(c: Ctx, t: number, angle: number, active: number) {
  const at = (a: number, r: number): XY => [r * cos(a) * cos(angle), r * sin(a)]
  const g = gradient(c, at(t * 0.61, 320), at(t * 0.61, -320), [
    '#489980',
    '#b7d0c6',
    '#29322f',
    '#7a9286',
    '#223731',
    '#e4ece9',
    '#0d3728',
  ])
  aura(c, 0, 0, 525, mint, 0.07 + 0.099 * active)
  for (const [radius, width] of [
    [340, 4],
    [331, 1.8],
    [317, 1.5],
  ]) {
    c.beginPath()
    c.ellipse(0, 0, radius * cos(angle), radius, 0, 0, tau)
    c.strokeStyle = g
    c.lineWidth = width
    c.stroke()
  }
  for (let i = 0; i < 240; i++) {
    const a = (i * tau) / 240 + t * 0.06
    line(c, ...at(a, 335), ...at(a, 349), '#c3d5ce6c', 1.4)
  }
  for (const a of [t * 0.85, t * 0.85 + pi]) {
    const pos = at(a, 339)
    aura(c, ...pos, 112, mint, 0.49 + 0.22 * active)
    bead(c, ...pos, 7, white)
  }
}

// Curved light guides make information flow legible in both directions.
// Each pulse follows a projected curve rather than a straight screen tween.
function stream(c: Ctx, t: number, i: number, a: XY, b: XY) {
  const bend = [-87, 34, -87][i]
  const offset: XY = [b[1] - a[1], a[0] - b[0]]
  const len = Math.max(1, Math.hypot(...offset))
  function pos(q: number, delta: number): XY {
    const d = ((bend + delta) * sin(pi * q)) / len
    return [mix(a[0], b[0], q) + d * offset[0], mix(a[1], b[1], q) + d * offset[1]]
  }
  const start = [1.43, 2.75, 4.17][i]
  const into = s(start, start + 1.92, t)
  const out = s(6.39 + 0.22 * i, 8.16 + 0.22 * i, t)
  for (let j = -4; j <= 4; j++) {
    const amp = j * 3.1 + sin(j * 3 + t * 2) * 4
    c.beginPath()
    for (let n = 0; n <= 50; n++) c.lineTo(...pos((n * into) / 50, amp))
    c.lineWidth = j ? 1.13 : 2.4
    c.strokeStyle = j ? '#72c6aa36' : '#95b9a741'
    c.stroke()
    for (const [q, dir] of [
      [into, -1],
      [1 - out, 1],
    ]) {
      const strength = sin(pi * q) ** 0.67
      if (strength < 0.001) continue
      const u = q + dir * 0.014 * Math.abs(j)
      if (u <= 0 || u >= 1) continue
      const pt = pos(u, amp)
      local(c, strength, () => {
        const x = pos(mix(u, Math.min(1, Math.max(0, u + dir * 0.18)), 0.94), amp)
        const g = gradient(c, x, pt, ['#8bfddd00', '#9dfeceaa', '#dcfff2'])
        c.beginPath()
        for (let l = 0; l <= 15; l++)
          c.lineTo(...pos(Math.min(1, Math.max(0, u + (dir * 0.18 * l) / 15)), amp))
        c.lineWidth = j ? 1.7 : 4
        c.strokeStyle = g
        c.stroke()
        if (!j) aura(c, ...pt, 79, mint, 0.58)
        bead(c, ...pt, j ? 2.3 : 6, white)
      })
    }
  }
}

// The recorded run includes eleven agents. As the profile updates, eight
// quieter points light up beyond the three in the foreground.
function distant(c: Ctx, t: number, center: XY, orbit: number) {
  const [x, y] = center
  const spread = s(4.5, 6.17, t)
  const theta = 0.14 * orbit
  for (const [j, side] of [-1, 1].entries()) {
    for (let i = 0; i < 4; i++) {
      const n = 2 * i + j
      const dep = 1 / (1 - side * sin(theta) * 0.67)
      const reach = [350, 627, 433, 735][i]
      const lift = [-465, -542, 149, 183][i]
      const xx = x + side * reach * dep * cos(theta)
      const yy = y + lift * dep + 16 * sin(n * 1.17 + 0.54 * t)
      const r = dep * (i % 2 ? 34 : 54)
      const angle = Math.atan2(yy - y, xx - x)
      const illum = gate(t, 6.67 + n * 0.08, 8.6 + n * 0.09, 0.6)
      const trace = (u: number): XY => {
        const off = r * side
        const rise = [7, -16, -23, -49][i]
        const v = 1 - u
        const sx = x + 125 * cos(angle),
          sy = y + 125 * sin(angle)
        return [
          v * v * v * sx +
            3 * u * v * v * (x + side * (i === 0 ? 350 : 242)) +
            3 * u * u * v * (xx - off - 132 * side) +
            u * u * u * (xx - off),
          v * v * v * sy +
            3 * u * v * v * (y + (i < 2 ? -205 : 100)) +
            3 * u * u * v * yy +
            u * u * u * yy +
            rise * sin(pi * u),
        ]
      }
      local(c, 0.42 + 0.45 * illum, () => {
        c.strokeStyle = '#6eb7988e'
        c.lineWidth = 1.6
        c.beginPath()
        for (let l = 0; l <= 61; l++) c.lineTo(...trace((l * spread) / 61))
        c.stroke()
        const pulse = s(5.74 + n * 0.089, 7.36 + n * 0.089, t)
        const power = sin(pi * pulse)
        const p = trace(pulse)
        aura(c, ...p, 55, mint, power * 0.46)
        bead(c, ...p, 3.8 * power, white)
        c.translate(xx, yy)
        c.rotate(theta)
        bead(c, 0, 0, r * 0.91, '#010303')
        for (let g = 0; g < 2; g++) {
          c.beginPath()
          c.ellipse(0, 0, r * 0.91, r - g * 6, theta, 0, tau)
          c.strokeStyle = g ? '#d4ebde70' : '#b1cbc5'
          c.stroke()
        }
        const u = t * 1.07 + n * 4
        const dot: XY = [r * 0.91 * cos(u), r * sin(u)]
        aura(c, ...dot, 42, mint, 0.45)
        bead(c, ...dot, 3, mint)
        aura(c, 0, 0, 110, mint, 0.33 * illum)
        bead(c, 0, 0, 6 + 4 * illum, mint)
        bead(c, 0, 0, 3 + 4 * illum, white)
      })
    }
  }
}

// Isolate the letter's opaque black plate during its additive composite.
let envelope: Ctx | undefined

export function agents(c: Ctx, t: number) {
  c.save()
  c.fillStyle = '#000'
  c.fillRect(0, 0, 1920, 1080)
  c.lineCap = 'round'
  c.lineJoin = 'round'
  const open = s(0.04, 2.55, t)
  const flight = s(7.98, 10, t)
  const orbit = 0.54 * sin(0.64 * t - 2.37)
  const z = 1 + 0.19 * (1 - s(1.3, 5.75, t))
  const ox = 960 - 114 * sin(0.68 * t - 2.06) * open
  const oy = 500 + 189 * open
  const center: XY = [ox, oy]
  // Smooth dolly from the profile to the outreach agent. The original
  // supplier geometry is reused through the entire shot for an exact match.
  const mail: XY = [ox + 85 * sin(t * 0.57), oy - 436 + 9 * sin(t * 0.86)]
  const size = 0.41 + 0.014 * sin(t * 1.6)
  const zoom = (1 / size) ** flight
  c.translate(mix(ox, 960, flight), mix(oy, 536, flight))
  c.scale(zoom, zoom)
  c.translate(-mix(ox, mail[0], flight), -mix(oy, mail[1], flight))
  local(c, gate(t, 4.76, 8.81, 0.94), () => distant(c, t, center, orbit))
  const positions: XY[] = []
  const scales: number[] = []
  for (const i of [0, 1, 2]) {
    const side = i - 1
    const lens = 1 / (1 - side * sin(orbit) * 0.49)
    positions.push(
      i === 1 ? mail : [ox + side * 599 * lens * cos(orbit), oy - 147 * lens + 22 * sin(0.83 * t + i)],
    )
    scales.push(i === 1 ? size : 0.529 * lens * z)
    const pt = positions[i]
    const len = Math.max(1, Math.hypot(ox - pt[0], oy - pt[1]))
    const along = (f: number): XY => [mix(pt[0], ox, f / len), mix(pt[1], oy, f / len)]
    local(c, 1 - s(8.15, 9.32, t), () => {
      stream(c, t, i, along(scales[i] * (i === 1 ? 405 : 342)), along(len - 118))
    })
  }
  local(c, 1 - s(8.4, 9.7, t), () => {
    const sync = gate(t, 5.27, 8.02, 0.92)
    aura(c, ...center, 430, mint, 0.067 + 0.071 * sync)
    const scale = 0.96 - 0.383 * open + 0.112 * sync
    core(c, 9 + t, ...center, scale)
    for (const at of [3.05, 4.39, 5.78, 6.35]) {
      const u = s(at, at + 1.56, t)
      local(c, sin(pi * u) ** 2, () => {
        aura(c, ...center, 390, mint, 0.121)
        c.strokeStyle = '#adffda6d'
        c.lineWidth = 1.8
        c.beginPath()
        c.arc(...center, 106 + 180 * u, 0, tau)
        c.stroke()
      })
    }
  })
  for (const i of [0, 2]) {
    const strength = gate(t, i ? 3.12 : 0.45, i ? 5.76 : 2.86, 0.57)
    const lit = 0.69 + 0.31 * strength
    const enter = s(i ? 2.21 : 0.11, i ? 3.84 : 1.55, t)
    local(c, lit * enter * (1 - s(8.4, 9.5, t)), () => {
      c.translate(...positions[i])
      const scale = scales[i] * (0.67 + 0.33 * enter)
      c.scale(scale, scale)
      c.rotate(0.064 * sin(0.8 * t + i))
      bead(c, 0, 0, 306, '#000')
      bezel(c, t + i, 0.36 * orbit + (i ? -0.33 : 0.33), strength)
      if (i) pricing(c, t)
      else delivery(c, t)
    })
  }
  local(c, s(0.99, 2.66, t), () => {
    c.translate(...mail)
    c.scale(size, size)
    bead(c, 0, 0, 306, '#000')
    local(c, gate(t, 2.1, 4.2, 0.88), () => aura(c, 0, 0, 475, mint, 0.18))
    c.translate(-960, -536)
    c.globalCompositeOperation = 'lighter'
    envelope ??= sheet()
    supplier(envelope, t - 10)
    c.drawImage(envelope.canvas, 0, 0)
  })
  c.restore()
}
