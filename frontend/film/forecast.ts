// The inventory trace follows production days. No replenishment is assumed on the proposed bypass.
import intelligence from '../src/launch/intelligence.json'
import {
  type Ctx,
  local,
  line,
  label,
  aura,
  bead,
  wheel,
  s,
  mix,
  tau,
  mint,
  blue,
  amber,
  white,
  light,
} from './ink'

const { on_hand: stock, daily_demand: rate, closure } = intelligence.impeller
const [week, fortnight] = closure
const empty = stock / rate
const units = (n: number) => n.toLocaleString('en-US')
const sea = '#000000',
  gold = '#ffae65'
const { cos, sin, PI } = Math

function dot(c: Ctx, x: number, y: number, t: number, color: string, r = 9) {
  const phase = (t + 20) % 1
  aura(c, x, y, 56, color, 0.46)
  bead(c, x, y, r + 5, sea)
  bead(c, x, y, r, color)
  bead(c, x, y, r * 0.48, white)
  local(c, (1 - phase) ** 2, () => {
    c.lineWidth = 2.3
    c.strokeStyle = color
    c.beginPath()
    c.arc(x, y, r + 38 * phase, 0, tau)
    c.stroke()
  })
}

// Project the impeller through the same shaft as the physical assembly.
function rotor(c: Ctx, t: number) {
  const pull = s(0, 5.2, t)
  const x = mix(1328, 1510, pull)
  const y = mix(492, 412, pull)
  const r = mix(220, 167, pull)
  local(c, 1 - s(5.35, 7.24, t), () => {
    aura(c, x, y, 565, '#373737', 0.32)
    c.translate(x, y)
    c.rotate(-0.29 + pull * 0.18)
    c.scale(0.81 + pull * 0.11, 1)
    for (let j = 0; j < 3; j++) {
      const extent = r * (1.33 + j * 0.085)
      const phase = 0.2 * t * (j === 1 ? -1 : 1)
      for (let i = 0; i < 5; i++) {
        const a = (i * tau) / 5 + phase + j
        c.beginPath()
        c.strokeStyle = j === 0 ? '#e7e7e765' : '#ebe9e630'
        c.lineWidth = j === 1 ? 2 : 1
        c.arc(0, 0, extent, a, a + 0.93 - 0.19 * j)
        c.stroke()
        bead(c, extent * cos(a), extent * sin(a), j ? 2 : 4, blue)
      }
    }
    const turn = t * 0.46 + 0.15
    for (let i = 7; i >= 0; i--) {
      local(c, i ? 0.095 : 1, () => {
        wheel(c, i * 4.2, i * 2, r, turn, i ? blue : '#e2e2e2')
      })
    }
    aura(c, 0, 0, r * 0.25, '#62eacf', 0.37)
  })
}

function ship(c: Ctx, x: number, y: number, t: number) {
  local(c, 1, () => {
    c.translate(x, y + sin(t * 3) * 2)
    c.rotate(sin(t * 2.3) * 0.018)
    aura(c, 0, -31, 158, '#484848', 0.27)
    for (let j = 0; j < 3; j++) {
      const end = -142 - ((j * 17 + t * 38) % 51)
      line(c, end, j * 7 + 4, -48 + j * 48, j * 7 + 4, '#dedede7d', 1.65)
    }
    c.fillStyle = '#f2f2f2'
    c.fill(new Path2D('M-97 -26 H60 L68 -35 H106 L81 -3 H-82 Z'))
    c.fillStyle = '#8b8b8b'
    c.fill(new Path2D('M-92 -18 H90 L80 -3 H-82 Z'))
    c.fillStyle = white
    c.fillRect(-75, -57, 25, 30)
    c.fillRect(-80, -63, 35, 9)
    line(c, -63, -61, -63, -87, white, 3)
    line(c, -71, -76, -55, -76, white, 3)
    bead(c, -63, -87, 2.4, gold)
    for (let i = 0; i < 6; i++) {
      const count = [2, 3, 3, 2, 2, 2][i]
      for (let j = 0; j < count; j++) {
        const px = -46 + i * 19,
          py = -37 - j * 11
        c.fillStyle = [mint, '#949494', '#c3c3c3', '#858585'][(i + j * 3) % 4]
        c.fillRect(px, py, 17, 9)
        for (let k = 1; k < 5; k++) line(c, px + k * 3, py + 1, px + k * 3, py + 8, '#1f1f1f50', 1)
      }
    }
    line(c, -105, 0, 111, 0, mint, 2)
  })
}

function bypass(c: Ctx, t: number) {
  const turn = s(10.08, 11.02, t)
  const u = s(10.35, 15.2, t)
  const y = (q: number) => 365 - 72 * sin(PI * q)
  const x = (q: number) => 750 + 946 * q
  local(c, turn, () => {
    label(c, 'Alternate route unverified', 1150, 159, 39, white, 'center')
    line(c, x(0), y(0), x(1), y(1), '#98989874', 2)
    const mx = x(0.5),
      my = y(1)
    bead(c, mx, my, 20, sea)
    line(c, mx - 10, my - 10, mx + 10, my + 10, amber, 4)
    line(c, mx + 10, my - 10, mx - 10, my + 10, amber, 4)
    local(c, 1, () => {
      c.lineDashOffset = -41 * t
      c.setLineDash([12, 12])
      c.strokeStyle = blue
      c.lineWidth = 2.8
      c.beginPath()
      for (let j = 0; j <= 90; j++) {
        const along = (j / 90) * s(10.48, 12.4, t)
        c.lineTo(x(along), y(along))
      }
      c.stroke()
    })
    for (const n of [0, 1]) dot(c, x(n), y(n), t + n * 0.47, blue, 6)
    ship(c, x(0.07 + 0.78 * u), y(0.07 + 0.78 * u), t)
  })
}

export function drawForecast(c: Ctx, t: number) {
  c.save()
  const top = s(1.48, 4.78, t)
  const x0 = 173,
    zero = mix(704, 667, top)
  const step = mix(156, 109, top),
    size = mix(380, 395, top) / stock
  const x = (day: number) => x0 + day * step
  const y = (day: number) => zero - size * (stock - rate * day)
  const here =
    week.days * s(0.6, 5.25, t) +
    (empty - week.days) * s(5.54, 7.88, t) +
    (fortnight.days - empty) * s(8.33, 9.94, t)
  const warning = s(6.76, 7.86, t)
  c.fillStyle = '#000000'
  c.fillRect(0, 0, 1920, 1080)
  aura(c, 235 + here * 17, 444, 900, '#222222', 0.22)
  aura(c, 1493, 705, 540, '#b65319', warning * 0.125)

  // A low horizon grounds the graph. Every full grid interval is one production day.
  for (let i = -11; i < 31; i++) {
    const dx = x(i) - 960
    line(c, 960 + dx * 0.5, 710, 960 + dx * 2.7, 1080, '#c7c7c713')
  }
  for (let i = 0; i < 23; i++) {
    const py = 710 + ((i + t * 0.27) % 23) ** 2 * 0.75
    line(c, 0, py, 1920, py, '#c7c7c70b')
  }
  for (let i = 0; i < 202; i++) {
    const r = 1 + 0.63 * sin(i * 4.9)
    bead(
      c,
      ((773.9 * i + 2010 - r * (0.71 * t + top * 38)) % 1980) - 30,
      (221.34 * i + t * 1.7) % 1080,
      r,
      '#d7d7d735',
    )
  }
  rotor(c, t)
  bypass(c, t)
  c.lineCap = 'round'
  local(c, s(0, 0.37, t), () => {
    dot(c, 147, 107, t, amber, 6)
    label(c, 'Yantian closure simulation', 173, 107, 35, light)
    local(c, s(0.51, 1.08, t), () => {
      label(c, units(rate) + ' per production day', 1783, 107, 37, mint, 'right')
    })
  })

  const floor = 812
  const grid = s(0.08, 1.5, t)
  const right = x0 + grid * 1612
  for (let i = 0; i <= fortnight.days; i++) {
    if (x(i) > right) continue
    const px = x(i)
    line(c, px, Math.min(floor, Math.max(244, y(i) - 150)), px, floor, '#bdbdbd20')
    line(c, px, floor - 7, px, floor + 7, i % 7 === 0 ? light : '#aeaeae7f', i % 7 === 0 ? 3 : 2)
    for (let k = 1; k < 5; k++) {
      if (i === fortnight.days) break
      const xx = x(i + k * 0.2)
      line(c, xx, floor - 2.5, xx, floor + 2.5, '#aeaeae60')
    }
    if (i % 7 === 0)
      local(c, s(px, px + 54, right), () => {
        label(c, i ? 'Day ' + i : 'Start', px, 859, 34, light, 'center')
      })
  }
  line(c, x0 - 35, floor, right, floor, '#c2c2c25e', 1.8)
  line(c, x0 - 28, zero, right, zero, '#c2c2c28b', 1.9)
  label(c, '0', 113, zero, 34, light, 'center')
  for (const deficit of [false, true]) {
    const a = deficit ? empty : 0,
      b = deficit ? here : Math.min(empty, here)
    if (b <= a) continue
    const color = deficit ? gold : mint

    const area = new Path2D()
    area.moveTo(x(a), zero)
    area.lineTo(x(a), y(a))
    area.lineTo(x(b), y(b))
    area.lineTo(x(b), zero)
    area.closePath()
    if (deficit) {
      local(c, 1, () => {
        c.clip(area)
        c.fillStyle = gold + '24'
        c.fillRect(x(a), zero, x(b) - x(a), y(b) - zero)
        for (let px = x(a); px < x(b) + 120; px += 15) line(c, px, zero, px - 112, zero + 112, gold + '88', 3)
      })
    } else {
      const tint = c.createLinearGradient(0, y(a), 0, zero)
      tint.addColorStop(0, mint + '55')
      tint.addColorStop(1, mint + '05')
      c.fillStyle = tint
      c.fill(area)
      for (let i = 0; i <= b; i += 0.2) {
        if (i > empty) break
        line(c, x(i), y(i), x(i), zero, mint + (Math.abs(i - Math.round(i)) < 0.01 ? '5e' : '1c'), 1.8)
      }
    }
    for (const [w, opacity] of [
      [22, '10'],
      [12, '20'],
      [5, 'fa'],
    ] as const) {
      line(c, x(a), y(a), x(b), y(b), color + opacity, w)
    }
    for (let i = Math.ceil(a); i <= b; i++) bead(c, x(i), y(i), 4.8, white)
  }
  if (here < fortnight.days && here > 0) {
    const color = here > empty ? gold : mint
    line(c, x(here), y(here), x(here), floor, color + 'a0', 2)
    dot(c, x(here), y(here), t, color, 8)
  }
  dot(c, x0, y(0), t * 0.85, mint)
  local(c, s(0.13, 0.74, t), () => {
    label(c, units(stock), x0 - 4, y(0) - 63, 72, white)
    label(c, 'impellers', x0 + 243, y(0) - 58, 39, light)
  })
  local(c, s(4.5, 5.21, t), () => {
    const px = x(week.days),
      py = y(week.days)
    dot(c, px, py, t, mint)
    label(c, units(week.balance) + ' left', px + 41, py - 62, 44, mint, 'center')
    line(c, px, py - 30, px, py - 13, mint, 2)
  })
  local(c, warning, () => {
    const px = x(empty)
    line(c, px, zero - 97, px, zero, amber, 2)
    dot(c, px, zero, t, amber)
    label(c, empty.toFixed(2) + ' days', px, zero - 197, 55, amber, 'center')
    label(c, 'Runout on day ' + Math.ceil(empty), px, zero - 137, 35, white, 'center')
  })
  local(c, s(9.1, 10.06, t), () => {
    const px = x(fortnight.days)
    dot(c, px, y(fortnight.days), t, gold)
    line(c, px, zero - 41, px, y(fortnight.days) - 17, gold + 'b8', 2)
    label(c, units(fortnight.shortage) + ' short', px + 88, zero - 76, 46, amber, 'right')
  })
  c.restore()
}
