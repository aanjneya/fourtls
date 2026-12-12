// Keep one subject in view. Its delivery history converges on a forecast,
// then the same circle pulls back to reveal the world around the order.
import { core } from '../v5/profile'
import {
  type Ctx,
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
export function forecast(c: Ctx, t: number) {
  const enter = s(-0.43, 0.62, t),
    move = s(3.21, 5.25, t),
    gather = s(9.43, 11.42, t)
  const exit = s(17.87, 21.21, t)
  const parallax = s(11.9, 15.77, t) * (1 - s(14.98, 22.66, t))
  const x = 960 - 372 * move * (1 - gather) - 59 * parallax
  const y = mix(463 + 52 * move + 11 * sin(0.75 * t), 494, exit)
  const r = mix(304 + 26 * move + 11 * gather - 8 * cos(t * 0.62), 340, exit) - 23 * parallax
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
  local(c, gate(t, 0.4, 4.02, 0.64), () => {
    label(c, 'Walter Intelligence', 960, 882 - 44 * s(0.35, 4.11, t), 81, white, 'center', 550)
  })
  local(c, gate(t, 4.21, 10.06, 0.65), () => {
    const base = 1078 + 14 * cos(0.6 * t)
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
    label(c, 'past order lines', x, y + 97, 56, white, 'center')
  })
  const angle = s(14.67, 16.24, t)
  local(c, s(14.51, 15.35, t) * (1 - s(21.48, 22.26, t)), () => {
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
    // A sliding specular reflection on the outer bezel pulls the eye toward
    // the same point on the edge of the Earth. The probability stays fixed.
    const shine = 2.95 + (t - 14.51) * 0.78
    local(c, s(14.51, 15.8, t) * (1 - s(21.33, 22.29, t)), () => {
      for (let j = 0; j < 24; j++) {
        const start = shine - 0.025 * j
        local(c, 0.67 * (1 - j / 24) ** 2, () => ring(c, x, y, r * 1.058, mint, 3.7, start, 0.025))
      }
      aura(c, x + r * 1.058 * cos(shine), y + r * 1.058 * sin(shine), 65, mint, 0.62)
      bead(c, x + r * 1.058 * cos(shine), y + r * 1.058 * sin(shine), 4, white)
    })
    const a = tau * (k - 0.25)
    ring(c, x, y, r, amber, 6, -pi / 2, tau * k)
    const u = x + r * cos(a),
      v = y + r * sin(a)
    aura(c, u, v, 91 + 16 * sin(t * 3), amber, 0.73)
    bead(c, u, v, 8, white)
    label(c, 'Guangzhou ProRotor', x, y - 146, 42, light, 'center')
    local(c, 1 - s(17.39, 17.84, t), () =>
      label(c, (100 * k).toFixed(1) + '%', x, y - 15, 126, amber, 'center', 550),
    )
    local(c, s(17.83, 18.19, t), () => label(c, '1 in 5', x, y - 15, 151, amber, 'center', 550))
    label(c, 'chance of delay', x, y + 123, 51, white, 'center')
  })
}
