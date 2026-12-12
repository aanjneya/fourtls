import {
  type Ctx,
  code,
  label,
  aura,
  bead,
  mint,
  light,
  amber,
  white,
  s,
  mix,
  local,
  line,
  tau,
  pi,
} from '../ink'
import { radar, reference as plan } from '../../../launch/v4/scout.json'

const { cos, sin } = Math
const silver = '#e3e5e5'
const share = ({ units }: typeof plan.before) => units['SUP-0019'] / (units['SUP-0019'] + units['SUP-0029'])
const before = 10 * share(plan.before),
  after = 10 * share(plan.scenario)
const money = plan.grossAnnualCny.toLocaleString('en-US')

// The port stays fixed in the space of the routes. The camera follows it
// into the comparison so the viewer never loses the shared constraint.
function port(c: Ctx, t: number, x: number, y: number, scale: number) {
  c.save()
  c.translate(x, y)
  c.scale(scale, scale)
  const flare = 0.5 + 0.5 * cos(t * tau)
  const color = amber
  aura(c, 0, 0, 245, color, 0.16 + 0.06 * flare)
  for (let i = 0; i < 2; i++) {
    const p = (t * 0.66 + i * 0.5) % 1
    local(c, 0.53 * (1 - p), () => {
      c.strokeStyle = color
      c.lineWidth = 1.6
      c.beginPath()
      c.arc(0, 0, 91 + 82 * p, 0, tau)
      c.stroke()
    })
  }
  bead(c, 0, 0, 83, '#080806')
  for (let j = 0; j < 16; j++) {
    const a = (j * tau) / 16 + 0.27 * t
    line(c, 86 * cos(a), 86 * sin(a), 92 * cos(a), 92 * sin(a), color + '95', 1.8)
  }
  c.strokeStyle = color
  c.lineWidth = 3
  c.beginPath()
  c.arc(0, 0, 80, 0, tau)
  c.stroke()
  line(c, -47, -30, 45, -30, color, 5)
  line(c, -24, -48, -24, 36, color, 5)
  line(c, -24, -48, 32, -30, color, 3)
  line(c, -35, -30, -44, 36, color, 4)
  const boom = 17 + 10 * sin(1.7 * t)
  const raised = -16 + 4 * sin(t * 2.7)
  line(c, boom, -30, boom, raised, color, 2)
  c.fillStyle = color
  c.fillRect(boom - 13, raised, 26, 10)
  for (let j = 0; j < 3; j++) c.fillRect(j === 2 ? 11 : j * 26 - 2, j === 2 ? 5 : 21, 22, 12)
  line(c, -49, 39, 47, 39, color, 4)
  c.restore()
}

// One stream per tenth of annual impeller demand. Transfer the streams
// one at a time. The old and new supplier shares always sum to 100%.
function strands(c: Ctx, t: number, move: number) {
  const dock = mix(1427, 845, move) + 9 * sin(0.68 * t)
  const origin = mix(436, 375, move)
  const axis = 500 + 13 * sin(0.8 * t)
  const reach = mix(204, 166, move)
  const pitch = mix(40, 26, move)
  const progress = s(-0.17, 0.82, t)
  const phase = (i: number) => {
    if (i < after) return 0
    if (i >= before) return 1
    const at = 1.06 + (before - i - 1) * 0.39
    return s(at, at + 0.9, t)
  }
  const upper = 10 - Array.from({ length: 10 }, (_, i) => phase(i)).reduce((a, b) => a + b, 0)
  const scale = 1 - 0.26 * move
  for (let i = 0; i < 10; i++) {
    const q = phase(i)
    const tone = q > 0.5 ? mint : silver
    const from = axis + mix(-reach + (i - (upper - 1) / 2) * pitch, reach + (i - (9 + upper) / 2) * pitch, q)
    const to = axis + (i - 4.5) * 11 * scale
    const x = (p: number) => mix(origin, dock, p)
    const y = (p: number, offset = 0) => {
      const curve = s(0.03, 0.93, p)
      const wiggle = sin(p * pi) * (12 * sin(t * 1.65 + p * 5 + i * 0.14) + 8 * cos(i * 2.3 + t))
      return mix(from + pitch * 0.42 * offset, to + 4.4 * scale * offset, curve) + wiggle
    }
    for (let j = -3; j <= 3; j++) {
      c.beginPath()
      for (let h = 0; h <= 56; h++) {
        const p = (progress * h) / 56
        c.lineTo(x(p), y(p, j / 3))
      }
      c.strokeStyle = tone + (Math.abs(j) === 3 ? '97' : '36')
      c.lineWidth = 1.25 * scale
      c.stroke()
    }
    for (let j = 0; j < 4; j++) {
      const p = (0.372 * t + 0.073 * i + j * 0.25) % 1
      if (p > progress) continue
      const u = sin(i * 4.08 + j * 3) * 0.65
      const X = x(p),
        Y = y(p, u)
      const trail = c.createLinearGradient(x(p - 0.118), 0, X, 0)
      trail.addColorStop(0, tone + '00')
      trail.addColorStop(1, tone)
      c.strokeStyle = trail
      c.lineWidth = 3.1 * scale
      c.beginPath()
      for (let k = 0; k <= 9; k++) {
        const v = Math.max(0, p - (0.118 * k) / 9)
        c.lineTo(x(v), y(v, u))
      }
      c.stroke()
      aura(c, X, Y, 35 * scale, tone, 0.25)
      bead(c, X, Y, 3.8 * scale, white)
    }
    aura(c, origin, from, 34, tone, 0.21)
    bead(c, origin, from, 4.4, tone)
  }
  const pct = Math.round(upper * 10)
  for (const i of [0, 1]) {
    const y = axis + (i ? 1 : -1) * reach
    const x = origin - 49
    label(c, i ? 'Guangzhou' : 'Dongguan', x, y - 58, 48 - 7 * move, white, 'right')
    label(c, (i ? 100 - pct : pct) + '%', x, y + 34, 99 - 16 * move, i ? mint : silver, 'right', 535)
  }
  local(c, s(0.39, 0.92, t), () => {
    port(c, t, dock, axis, scale)
    label(
      c,
      'Yantian',
      dock + 217 * cos((move * pi) / 2),
      axis + 132 * sin((move * pi) / 2),
      51 - 9 * move,
      amber,
      'center',
    )
  })
  local(c, s(0.7, 1.22, t) * (1 - s(3.08, 3.61, t)), () => {
    label(
      c,
      'Same port. Still out on day ' + radar.firstShortDay + '.',
      1178,
      878 - 27 * s(0.72, 1.3, t),
      52,
      white,
      'center',
    )
  })
}

export function trade(c: Ctx, t: number) {
  c.save()
  c.fillStyle = '#000'
  c.fillRect(0, 0, 1920, 1080)
  const move = s(3.18, 4.31, t)
  const effort = s(7.98, 8.83, t)
  label(c, 'Sourcing Scout', 125 + 15 * sin(0.71 * t), 110, 59, white, 'left', 530)
  code(c, 'IMPELLER VOLUME   /   2027 SCENARIO', 1788, 110, light, 'right', 27)
  strands(c, t, move)
  const x = 1060 + 10 * cos(0.98 * t)
  const basis = 1 - s(8.05, 8.47, t)
  const costs = s(8.43, 8.92, t)
  const draw = (cost: boolean) => {
    const ink = cost ? amber : mint
    const reveal = cost ? costs : s(3.8, 4.48, t)
    const second = cost ? s(9.12, 9.81, t) : s(5.1, 5.75, t)
    local(c, cost ? costs : reveal * basis, () => {
      c.translate(x + 36 * (1 - reveal), 0)
      code(c, cost ? 'ESTIMATED TRANSITION' : 'AT REFERENCE PRICES', 0, 251, ink, 'left', 30)
      label(
        c,
        cost ? plan.rampWeeks + ' weeks' : '−' + plan.weightedDaysSaved + ' days',
        -5,
        390,
        118,
        ink,
        'left',
        525,
      )
      label(c, cost ? 'To shift production' : 'Average lead time', 0, 499, 47)
      const h = s(cost ? 8.69 : 4.18, cost ? 9.61 : 5.12, t)
      line(c, 0, 571, 680, 571, white + '35', 2)
      line(c, 0, 571, h * 680, 571, ink, 2.1)
      aura(c, h * 680, 571, 75, ink, 0.5 * (1 - h))
      bead(c, h * 680, 571, 4, ink)
      local(c, second, () => {
        c.translate(0, 30 * (1 - second))
        label(
          c,
          cost ? plan.buyerHours + ' hours' : 'CNY ' + money,
          -4,
          687,
          cost ? 115 : 104,
          ink,
          'left',
          525,
        )
        label(c, cost ? 'Buyer time' : 'Potential annual gross savings', 0, 800, 45)
      })
    })
  }
  aura(c, x + 320, 519, 535, effort > 0.5 ? amber : mint, 0.068 * move)
  draw(false)
  draw(true)
  // Cost in EUR covers buyer work and a tooling allowance. Gross spend is
  // a separate CNY calculation and becomes invalid with a different revision.
  const setup = plan.buyerHours * plan.buyerHourlyEur + plan.toolingEur
  local(c, s(4.04, 4.73, t) * basis, () => {
    label(
      c,
      'Part risk   ' + radar.partPoints + ' → ' + radar.modeledPartPoints + ' / 100',
      503,
      805,
      44,
      white,
      'center',
    )
  })
  local(c, costs, () => {
    label(c, '€' + setup.toLocaleString('en-US') + ' estimated setup cost', 503, 789, 44, amber, 'center')
  })
  local(c, s(9.29, 10.07, t), () => {
    label(
      c,
      'Both suppliers still need managing',
      503,
      857 + 29 * (1 - s(9.29, 10.07, t)),
      42,
      light,
      'center',
    )
  })
  c.restore()
}
