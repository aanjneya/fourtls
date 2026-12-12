// One thread per tenth of the annual requirement. Only its origin can change.
// The outlet stays pinned to Yantian as prices and weighted lead time change.
import {
  type Ctx,
  W,
  H,
  s,
  mix,
  local,
  line,
  label,
  aura,
  bead,
  wheel,
  mint,
  light,
  amber,
  white,
  tau,
  pi,
} from '../ink'
import evidence from '../../../launch/v4/scout.json'

const { radar, reference: plan, toolingProposal: tooling } = evidence
const { sin, cos } = Math
const qty = (n: number) => Math.round(n).toLocaleString('en-US')
const share = (v: typeof plan.before) => v.units['SUP-0019'] / (v.units['SUP-0019'] + v.units['SUP-0029'])
const a = Math.round(share(plan.before) * 10)
const b = Math.round(share(plan.scenario) * 10)
const silver = '#e3e5e5'

function arc(c: Ctx, r: number, start: number, end: number, color: string, w: number) {
  c.beginPath()
  c.arc(0, 0, r, start, end)
  c.strokeStyle = color
  c.lineWidth = w
  c.stroke()
}

function reveal(c: Ctx, t: number, start: number, end: number, draw: () => void) {
  const up = s(start, start + 0.53, t)
  const out = s(end - 0.29, end, t)
  local(c, up * (1 - out), () => {
    c.translate(0, 43 * (1 - up) - 31 * out)
    draw()
  })
}

function fromSources(c: Ctx, t: number) {
  const compact = s(6.66, 7.68, t)
  const risk = s(14.86, 15.77, t)
  const scale = 1 - 0.478 * compact + 0.018 * sin(1.09 * t)
  const dock = mix(1450, 1600, compact)
  const route = s(-0.32, 1.08, t)
  const transfer = (i: number) => {
    if (i < b) return 0
    if (i >= a) return 1
    const start = 3.03 + (a - i - 1) * 0.52
    return s(start, start + 0.95, t)
  }
  let moving = 0
  for (let i = b; i < a; i++) moving += transfer(i)
  const dongguan = a - moving
  local(c, 1, () => {
    c.translate(mix(961, 570, compact), 507 + 9 * sin(0.68 * t))
    c.scale(scale, scale)
    c.translate(-960, -500)
    for (let i = 0; i < 10; i++) {
      const to = transfer(i)
      const fromY = mix(285 + (i - (dongguan - 1) / 2) * 41, 705 + (i - (9 + dongguan) / 2) * 41, to)
      const toY = 500 + (i - 4.5) * 12
      const color = to > 0.5 ? mint : silver
      const xx = (p: number) => 438 + (dock - 438) * p
      const yy = (p: number, u = 0) => {
        const flow = s(0.04, 0.94, p)
        const drift = 11 * sin(t * 1.41 + 4 * p + i * 0.063) * sin(pi * p)
        return mix(fromY + u * 18, toY + u * 5.2, flow) + drift
      }
      const path = (u: number) => {
        const shape = new Path2D()
        for (let j = 0; j <= 60; j++) {
          const p = (j / 60) * route
          shape.lineTo(xx(p), yy(p, u))
        }
        return shape
      }
      // A fine moving weave gives a clear direction without encoding an unmeasured speed.
      for (let j = -4; j <= 4; j++) {
        const wire = path(j * 0.25)
        c.lineWidth = j === 0 ? 3.5 : 1.55
        c.strokeStyle = color + (Math.abs(j) === 4 ? 'a0' : j === 0 ? '5e' : '32')
        c.stroke(wire)
      }
      for (let j = 0; j < 4; j++) {
        const p = (t * 0.361 + i * 0.313 + j * 0.25 + 2) % 1
        if (p > route) continue
        const u = 0.67 * sin(i * 3 + j * 2)
        const x = xx(p),
          y = yy(p, u)
        const trail = c.createLinearGradient(x - 142, 0, x, 0)
        trail.addColorStop(0, color + '00')
        trail.addColorStop(1, color)
        c.beginPath()
        for (let d = 0; d <= 12; d++) {
          const q = Math.max(0, p - 0.143 + (d * 0.143) / 12)
          c.lineTo(xx(q), yy(q, u))
        }
        c.strokeStyle = trail
        c.lineWidth = 3.1
        c.stroke()
        aura(c, x, y, 32, color, 0.23)
        bead(c, x, y, 3.8, white)
      }
      const x = xx(route),
        y = yy(route)
      bead(c, x, y, 5, color)
      aura(c, x, y, 56, color, 0.23)
      bead(c, 438, fromY, 5, color)
    }
    for (let i = 0; i < 2; i++) {
      const y = i ? 705 : 285
      const sourceShare = Math.round(10 * dongguan)
      const value = i ? 100 - sourceShare : sourceShare
      label(c, i ? 'Guangzhou' : 'Dongguan', 383, y - 62, 48 + 12 * compact, white, 'right')
      label(c, value + '%', 385, y + 34, 99, i ? mint : silver, 'right', 535)
    }
    local(c, s(0.55, 1.07, t), () => {
      c.translate(dock, 500)
      const col = risk > 0.22 ? amber : white
      const r = 73 + 12 * risk
      aura(c, 0, 0, 251, col, 0.21)
      bead(c, 0, 0, r, '#090a0a')
      for (let j = 0; j < 8; j++) {
        const p = t * 0.52 + (j * pi) / 4
        arc(c, r + 14, p, p + 0.69, col + '89', 2.4)
      }
      arc(c, r, 0, tau, col, 3)
      // Common port, shown as a gantry and three container stacks.
      line(c, -47, -30, 45, -30, col, 5)
      line(c, -24, -48, -24, 36, col, 5)
      line(c, -24, -48, 32, -30, col, 3)
      line(c, -35, -30, -44, 36, col, 4)
      line(c, 16, -30, 16, -15, col, 2)
      c.fillStyle = col
      c.fillRect(1, -15, 30, 12)
      for (let j = 0; j < 3; j++) c.fillRect(j === 2 ? 11 : j * 26 - 2, j === 2 ? 5 : 21, 22, 12)
      line(c, -49, 39, 47, 39, col, 4)
      const angle = (compact * pi) / 2
      const x = mix(209, 186, compact) * cos(angle)
      const y = 176 * sin(angle)
      label(c, 'Yantian', x, y, 51 + 18 * compact, col, 'center')
    })
  })
  reveal(c, t, 4.52, 6.98, () =>
    label(c, qty(plan.unitsMoved) + ' impellers reassigned', 959, 819, 45, mint, 'center'),
  )
}

function comparison(c: Ctx, t: number) {
  const focus = s(6.88, 7.78, t)
  const delta = s(14.96, 15.5, t)
  local(c, 1, () => {
    c.translate(132 + 21 * sin(0.44 * t), 128)
    label(c, 'Sourcing Scout', 0, 0, 59, white, 'left', 530)
  })
  label(c, '2027 impeller scenario', 1780, 126, 37, light, 'right')
  fromSources(c, t)
  local(c, focus, () => {
    const x = 1062 + 15 * sin(0.93 * t)
    const col = delta > 0.37 ? amber : mint
    aura(c, x + 320, 519, 535, col, 0.067)
    reveal(c, t, 6.9, 12.67, () => {
      label(c, 'Annual gross savings', x, 320, 49, white)
      const q = s(7.21, 9.42, t)
      label(c, 'CNY ' + qty(plan.grossAnnualCny * q), x - 6, 489, 112, mint, 'left', 530)
      label(c, 'At reference prices', x, 644, 44, light)
    })
    reveal(c, t, 12.52, 15.48, () => {
      label(c, 'Weighted lead time', x, 320, 49, white)
      label(c, '−' + plan.weightedDaysSaved + ' days', x - 6, 489, 116, mint, 'left', 530)
      label(
        c,
        plan.before.weightedLeadDays + ' → ' + plan.scenario.weightedLeadDays + ' days',
        x,
        644,
        47,
        light,
      )
    })
    reveal(c, t, 15.3, 18.3, () => {
      label(c, 'Impeller risk out of 100', x, 320, 49, white)
      label(c, radar.partPoints + ' → ' + radar.modeledPartPoints, x - 6, 489, 110, amber, 'left', 530)
      label(c, 'Still ' + radar.modeledGrade + '  ·  Same port', x, 644, 47, light)
    })
    // The light strikes the value on each change of the comparison basis.
    const elapsed = t < 12.5 ? t - 7 : t < 15.32 ? t - 12.5 : t - 15.32
    const u = s(0, 1.28, elapsed)
    line(c, x, 578, x + 690, 578, '#ffffff2e', 2)
    line(c, x, 578, x + 690 * u, 578, col + 'bc', 2)
    aura(c, x + 690 * u, 578, 80, col, 0.5 * (1 - u))
    bead(c, x + 690 * u, 578, 4, col)
  })
}

// An eight-segment ramp, with one marker for each budgeted hour of buyer time.
// The clock turns on its side and the impeller lifts clear of its tooling.
function insert(c: Ctx, t: number, push: number) {
  const pitch = 1 - 0.496 * push
  const rotate = (t - 27) * 0.35
  const offset = (depth: number) => depth * push
  local(c, push, () => {
    c.translate(0, offset(153))
    c.scale(1, pitch)
    c.rotate(rotate)
    const ring = c.createLinearGradient(-294, -93, 294, 128)
    ring.addColorStop(0, '#262421')
    ring.addColorStop(0.24, '#696054')
    ring.addColorStop(0.47, '#292725')
    ring.addColorStop(0.82, '#a0876f')
    ring.addColorStop(1, '#302d2a')
    // An illustrative, machined ring seat, with its radial bolt holes.
    for (let i = 40; i >= 0; i -= 2) {
      const theta = -rotate
      const x = -i * sin(theta),
        y = i * cos(theta)
      const block = new Path2D()
      block.arc(x, y, 308, 0, tau)
      block.arc(x, y, 175, 0, tau, true)
      c.fillStyle = i === 0 ? '#151412' : ring
      c.fill(block, 'evenodd')
    }
    for (const r of [308, 296, 252, 239, 209, 196, 175])
      arc(c, r, 0, tau, r === 308 || r === 175 ? amber : amber + '89', 2.2)
    for (let i = 0; i < 16; i++) {
      c.rotate(tau / 16)
      bead(c, 0, 275, 14, amber + 'a0')
      bead(c, 0, 275, 11, '#090909')
      line(c, 0, 195, 0, 181, amber, 2)
    }
  })
  for (let i = 0; i < 4; i++) {
    const a = rotate + (i * pi) / 2
    const x = 211 * cos(a)
    const y = 211 * pitch * sin(a)
    local(c, push * 0.64, () => {
      c.setLineDash([6, 9])
      c.lineDashOffset = -32 * t
      line(c, x, y + offset(-137), x, y + offset(155), amber, 2)
    })
  }
  local(c, push, () => {
    c.translate(0, offset(-137))
    c.scale(1, pitch)
    for (let j = 7; j >= 0; j--) wheel(c, 0, j * 6, 232, rotate, j ? '#252c29' : mint)
  })
}

function budget(c: Ctx, t: number) {
  const weeks = s(27, 28.77, t)
  const hours = s(28.55, 30.23, t)
  const hold = s(31.3, 32.13, t)
  const toolingShift = s(34.15, 35.65, t)
  const active = s(26.62, 27.23, t)
  local(c, active, () => {
    const zoom = 1 + 0.08 * sin(t * 1.17)
    c.translate(1390 + 29 * sin(t * 0.71), 515 + 13 * sin(0.9 * t))
    c.scale(zoom, zoom)
    aura(c, 0, 0, 546, toolingShift > 0.52 ? amber : mint, 0.068)
    insert(c, t, toolingShift)
    local(c, 1 - s(34, 34.61, t), () => {
      const u = (t - 27) * 0.19
      const radius = 326 - 54 * toolingShift
      for (let j = 0; j < plan.rampWeeks; j++) {
        const a = u + (j * tau) / plan.rampWeeks - pi / 2
        const b = a + tau / plan.rampWeeks - 0.043
        const progress = s(j, j + 1, weeks * plan.rampWeeks)
        arc(c, radius, a, b, '#222322', 23)
        arc(c, radius, a, mix(a, b, progress), mint, 23)
        const x = radius * cos(a),
          y = radius * sin(a)
        aura(c, x, y, 66, mint, 0.16 * progress)
      }
      for (let j = 0; j < plan.buyerHours; j++) {
        local(c, 1, () => {
          c.rotate((j * tau) / plan.buyerHours - u)
          const active = j < hours * plan.buyerHours
          line(c, 0, -280, 0, j % 3 === 0 ? -228 : -253, active ? white : '#383838', active ? 6 : 3)
        })
      }
      local(c, 1 - s(0, 0.5, hold), () => {
        label(c, plan.rampWeeks + ' weeks', 0, -44, 74, mint, 'center')
        local(c, s(28.53, 29.24, t), () => label(c, plan.buyerHours + ' hours', 0, 48, 70, white, 'center'))
      })
      local(c, s(0.5, 1, hold), () => {
        label(c, 'Dongguan', 0, -45, 54, white, 'center')
        label(c, 'Guangzhou', 0, 45, 54, mint, 'center')
      })
    })
  })
  const budget = plan.toolingEur + plan.buyerHours * plan.buyerHourlyEur
  c.translate(150 + 22 * sin(0.74 * t), 0)
  reveal(c, t, 26.8, 31.75, () => {
    label(c, 'Planning estimate', 0, 288, 54, white)
    label(c, '€' + qty(budget), -6, 434, 118, mint, 'left', 535)
    label(c, 'Samples, tooling and buyer time', 0, 573, 43, white)
    label(c, 'Before inventory buffer', 0, 658, 40, light)
  })
  reveal(c, t, 31.63, 34.59, () => {
    label(c, 'Admin time saved', 0, 291, 54, white)
    label(c, '0 hours', -4, 442, 114, amber, 'left', 530)
    label(c, 'Both suppliers stay', 0, 583, 49, white)
  })
  reveal(c, t, 34.47, 40.18, () => {
    label(c, 'Revision C tooling proposal', 0, 260, 52, white)
    label(c, tooling.currency + ' ' + qty(tooling.amount), -4, 412, 109, amber, 'left', 525)
    local(c, s(36.8, 37.63, t), () => {
      label(c, 'About ' + tooling.additional_weeks + ' extra weeks', 0, 561, 62, white)
      label(c, 'Net savings unknown', 0, 684, 44, light)
    })
  })
}

// The product's revision check plays from local seconds 18 to 27.
export function scout(c: Ctx, t: number) {
  c.save()
  c.fillStyle = '#000'
  c.fillRect(0, 0, W, H)
  if (t < 18) comparison(c, t)
  else if (t >= 27) budget(c, t)
  c.restore()
}
