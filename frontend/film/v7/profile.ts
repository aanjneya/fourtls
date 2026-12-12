import { core, profile } from '../v5/profile'
import { profile as receiving } from '../v4/profile'
import {
  type Ctx,
  local,
  label,
  aura,
  bead,
  line,
  mint,
  light,
  white,
  amber,
  s,
  mix,
  gate,
  tau,
} from '../ink'
import { impellers } from '../../src/launch/profiles.json'
import { pilot } from '../../../launch/v4/profile.json'

const source = impellers[0]
const order = source.lines.find((row) => row.po === '4500318907' && row.line === 1)!
const shortDate = (stamp: string) =>
  new Date(stamp + 'T12:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const days = (Date.parse(order.actual) - Date.parse(order.requested)) / 86400000
const { sin } = Math

// The point travels from the reviewed letter to this supplier's record.
// Show one order against the factory's requested date before counting all 32.
export function origin(c: Ctx, t: number) {
  const form = s(-0.17, 1.35, t)
  const x = 600 + 24 * sin(0.57 * t),
    y = 504 + 16 * sin(0.77 * t)
  const spin = t - 1.42
  const r = 1.05 + 0.042 * sin(0.8 * t)
  local(c, form, () => {
    aura(c, x, y, 533, mint, 0.09)
    core(c, spin, x, y, r * (0.75 + 0.25 * form))
  })
  local(c, 1 - s(0.08, 0.98, t), () => {
    aura(c, x, y, 56 + 252 * form, mint, 0.85)
    bead(c, x, y, 6, white)
  })
  local(c, gate(t, 0.32, 9.22, 0.65), () => {
    const text = 1082 + 35 * (1 - s(0.32, 2.4, t)) - 9 * sin(t * 0.71)
    label(c, source.city, text, 264, 83, white)
    for (const [i, [what, date]] of [
      ['Needed', order.requested],
      [order.actual === order.promised ? 'Promised & delivered' : 'Delivered', order.actual],
    ].entries()) {
      const start = 1.71 + 1.79 * i
      const show = s(start, start + 0.84, t)
      const end = s(start + 0.16, start + 1.43, t)
      local(c, show, () => {
        const sy = 427 + i * 130 + 22 * (1 - show)
        const col = i ? amber : mint
        label(c, what, text, sy, i ? 39 : 45, light)
        label(c, shortDate(date), text + 655, sy, 60, white, 'right')
        const px = mix(text - 42, x + 220, end),
          py = mix(sy, y - 46 + i * 110, end)
        line(c, text - 42, sy, px, py, col + '88', 1.8)
        bead(c, text - 42, sy, 5, col)
        aura(c, px, py, 54, col, 0.6)
        bead(c, px, py, 5, white)
      })
    }
    const impact = s(5.04, 5.91, t)
    local(c, impact, () => {
      line(c, text, 651, text + 655 * impact, 651, '#51615d', 1.7)
      label(c, days + ' days late', text, 761 + 32 * (1 - impact), 83, amber, 'left', 542)
    })
  })
  local(c, s(9.21, 10, t), () => profile(c, 7.2 + 0.8 * (t - 9.18)))
}

// Both counts use the same positions, so the viewer can watch the lights go out.
export function tally(c: Ctx, t: number) {
  let u = 7.856
  const marks = [
    [0, u],
    [2.12, 10.38],
    [4.12, 12.41],
    [6.58, 15.88],
    [8.93, 16.81],
    [11.27, 20.83],
    [13.46, 24.83],
    [15.42, 28.27],
    [18.5, 31.12],
  ]
  for (let i = 1; i < marks.length; i++) {
    const [a, b] = marks[i - 1],
      [x, y] = marks[i]
    if (t <= x) {
      u = mix(b, y, (t - a) / (x - a))
      break
    }
  }
  const approach = s(17.39, 18.55, t)
  c.save()
  const scale = 1 + 0.092 * approach
  c.translate(960, 540)
  c.scale(scale, scale)
  c.translate(-960 - 37 * approach, -540)
  profile(c, u)
  c.restore()
}

export function warehouse(c: Ctx, t: number) {
  // The film exposes the actual two empty slots until the warehouse finds the boxes.
  const u =
    t < 4.2
      ? mix(18.14, 23.28, t / 4.2)
      : t < 8.5
        ? mix(23.28, 27.48, (t - 4.2) / 4.3)
        : t < 10.68
          ? mix(27.48, 33.23, (t - 8.5) / 2.18)
          : mix(33.23, 34.51, (t - 10.68) / 2.32)
  receiving(c, u)
}

// Two inputs orbit one profile. Its position and rotation continue into the agent scene.
export function experience(c: Ctx, t: number) {
  const x = 960,
    y = 500,
    d = 590 + 18 * sin(t * 0.8)
  const enter = s(-0.5, 0.7, t)
  const boom = s(4.72, 6, t)
  aura(c, x, y, 470, mint, 0.085 * (1 - boom))
  core(c, t + 3, x, y, 0.96 * (0.78 + 0.22 * enter) + 0.05 * sin(tau * boom))
  const seconds = pilot.firstReplySeconds.Dongguan
  const answer = Math.floor(seconds / 60) + 'm ' + (seconds % 60) + 's'
  for (const side of [-1, 1]) {
    const start = side === -1 ? 0.09 : 2.48
    const p = s(start, start + 0.71, t)
    const trail = s(start + 0.23, start + 1.78, t)
    const tone = side === -1 ? mint : amber
    local(c, p * (1 - boom), () => {
      const center = x + d * side,
        cy = 503 + 16 * sin(0.79 * t + 0.83 * side)
      const ready = center - 204 * side
      const px = mix(ready, x + 161 * side, trail)
      const py = cy - 65 * sin(trail * Math.PI)
      c.strokeStyle = tone + '73'
      c.lineWidth = 1.8
      c.beginPath()
      for (let j = 0; j <= 36; j++) {
        const q = (j / 36) * trail
        c.lineTo(mix(ready, x + 161 * side, q), cy - 65 * sin(q * Math.PI))
      }
      c.stroke()
      aura(c, px, py, 45, tone, 0.54)
      bead(c, px, py, 5, white)
      label(
        c,
        side < 0 ? 'First reply' : 'Deal that worked',
        center,
        cy - 68 + 22 * (1 - p),
        45,
        light,
        'center',
      )
      label(
        c,
        side < 0 ? answer : 'Bulk discount',
        center,
        cy + 46 + 19 * (1 - p),
        side < 0 ? 86 : 62,
        tone,
        'center',
      )
    })
  }
  local(c, gate(t, 2.85, 5.45, 0.42), () => label(c, 'Example', 1550, 720, 34, light, 'center'))
}
