import {
  type Ctx,
  local,
  s,
  mix,
  line,
  label,
  aura,
  code,
  tau,
  bead,
  mint,
  light,
  white,
  gate,
  amber,
} from '../ink'
import { core } from './profile'

const { cos, sin } = Math
const silver = '#dde2df'
function bezel(c: Ctx, x: number, y: number, r: number, t: number, ink: string) {
  const brush = c.createConicGradient(t * 0.59, x, y)
  ;[ink + '90', '#535451', '#f6f7f6', '#303635', '#171c1a', ink, '#141816', ink + '90'].forEach((col, i) =>
    brush.addColorStop(i / 7, col),
  )
  for (const [d, width] of [
    [1, 2.4],
    [0.955, 1],
    [1.04, 1.3],
  ]) {
    c.strokeStyle = brush
    c.lineWidth = width
    c.beginPath()
    c.arc(x, y, r * d, 0, tau)
    c.stroke()
  }
}
// Three people's observations travel along helical paths to one supplier.
// Different orbit phases keep the details legible as the camera moves.
export function people(c: Ctx, t: number) {
  const rise = s(0, 1.1, t)
  const center = s(3.64, 5.51, t)
  const exit = s(7.43, 8.92, t)
  const x = 951 + 21 * sin(0.71 * t) - 385 * exit
  const y = 496 + 25 * sin(0.82 * t)
  const r = 145 + 107 * center + 36 * exit
  c.fillStyle = '#020303'
  c.fillRect(0, 0, 1920, 1080)
  const roles = [
    ['Warehouse', 'Delivery verified', 382, 322, 0.05],
    ['Buyer', 'Terms reviewed', 1541, 337, 1.87],
    ['Supplier', 'Offer received', 1502, 766, 3.8],
  ] as const
  for (const [role, event, cx, cy, start] of roles) {
    const q = s(start, start + 0.49, t) * (1 - s(6.91, 7.63, t))
    const a = cx + (cx > 900 ? 1 : -1) * 51 * (1 - q) + 19 * cos(0.61 * t + cx)
    const b = cy + 19 * sin(0.85 * t + cy)
    const dir = a < x ? 1 : -1
    const target = Math.atan2(b - y, a - x)
    local(c, q, () => {
      const X = a + dir * 6,
        Y = b + 89
      const xt = x + cos(target) * r,
        yt = y + sin(target) * r
      label(c, role, a, b - 41, 68, white, 'center')
      label(c, event, a, b + 31, 41, light, 'center')
      aura(c, X, Y, 46, mint, 0.45)
      bead(c, X, Y, 8, mint)
      for (let j = 0; j < 21; j++) {
        const point = (u: number) => {
          const angle = 6 * u + 2.55 * t + (j * tau) / 21
          const scale = 53 * sin(u * Math.PI)
          return [
            mix(X, xt, u) + sin(angle) * scale * 0.29,
            mix(Y, yt, u) + sin(u * Math.PI) * ((cy > 600 ? 125 : 74) + cos(angle) * scale),
          ]
        }
        c.beginPath()
        for (let d = 0; d < 61; d++) {
          const [px, py] = point(d / 60)
          c.lineTo(px, py)
        }
        c.strokeStyle = j % 3 ? '#a1ebcf41' : '#bbdfd154'
        c.lineWidth = j % 3 ? 1 : 1.75
        c.stroke()
        const u = (t * 0.65 + j * 0.389) % 1
        const [px, py] = point(u)
        bead(c, px, py, 1 + 2.2 * sin(Math.PI * u), white)
      }
      aura(c, xt, yt, 53, mint, 0.6)
      bead(c, xt, yt, 7, white)
    })
  }
  aura(c, x, y, 496, mint, 0.094)
  bezel(c, x, y, r, t, silver)
  core(c, t, x, y, r / 343)
  for (let i = 0; i < 144; i++) {
    const a = (i / 144) * tau + 0.25 * t
    const p = r * 1.08
    const end = p + (i % 12 ? 5 : 19)
    line(
      c,
      x + p * cos(a),
      y + p * sin(a),
      x + end * cos(a),
      y + end * sin(a),
      i % 12 ? '#8aa39b83' : mint,
      1.5,
    )
  }
  local(c, gate(t, 4.52, 7.86, 0.52), () =>
    label(c, 'One supplier profile', x, 887 - 23 * s(4.5, 7.8, t), 61, white, 'center'),
  )
  local(c, 1 - rise, () => {
    c.fillStyle = '#fbfbf8'
    c.fillRect(0, 0, 1920, 1080)
  })
}

// This is the explicitly labelled buyer-feedback example from
// backend/tests/test_learning.py. A review is not an invoice.
export function memory(c: Ctx, t: number) {
  const z = s(0, 1.03, t)
  const end = s(7.18, 8.28, t)
  const x = 564 + 19 * sin(0.74 * t) + 30 * end
  const y = 511 + 15 * cos(t * 0.81)
  const r = 302 + 12 * sin(0.92 * t)
  aura(c, x, y, 490, mint, 0.072)
  core(c, t + 9, x, y, (1.08 - 0.32 * end) * (0.81 + 0.19 * z))
  bezel(c, x, y, r, t + 4, silver)
  const outcomes = [false, false, true, true, true]
  let count = 0
  for (let i = 0; i < outcomes.length; i++) {
    const a = -1.9 + (i / 5) * tau + 0.21 * t
    const px = x + r * cos(a),
      py = y + r * sin(a)
    const register = s(2.84 + 0.75 * i, 3.15 + 0.75 * i, t)
    if (register > 0.5 && outcomes[i]) count++
    const tone = register < 0.4 ? '#6a7774' : outcomes[i] ? mint : amber
    local(c, s(0.51 + 0.23 * i, 1.18 + 0.23 * i, t), () => {
      aura(c, px, py, 120, tone, 0.37 * register)
      bead(c, px, py, 55, '#0c1110')
      bezel(c, px, py, 48, t, tone)
      local(c, register, () => {
        c.lineCap = 'round'
        if (outcomes[i]) {
          line(c, px - 19, py + 1, px - 6, py + 14, tone, 6)
          line(c, px - 6, py + 14, px + 21, py - 15, tone, 6)
        } else line(c, px - 17, py, px + 17, py, tone, 6)
      })
    })
  }
  const tx = 1032 + 32 * (1 - z) + 14 * cos(0.8 * t)
  code(c, 'BUYER FEEDBACK    /    EXAMPLE', tx, 198, light, 'left', 29)
  local(c, 1 - s(6.91, 7.52, t), () => {
    label(c, 'Volume discount', tx - 4, 328, 80, white)
    local(c, 1 - s(2.86, 3.42, t), () => {
      label(c, 'Did it work?', tx - 9, 566, 103, white)
      label(c, 'Five negotiations reviewed', tx, 697, 46, light)
    })
    local(c, s(3.19, 3.83, t), () => {
      label(c, String(count), tx - 4, 564, 182, mint)
      label(c, 'of 5', tx + 135, 587, 98, white)
      label(c, 'Marked successful by buyers', tx, 741, 43, light)
    })
  })
  local(c, s(7.5, 8.1, t), () => {
    label(c, 'Next negotiation', tx - 4, 328, 80, white)
    line(c, tx, 423, tx + 674 * s(7.52, 8.73, t), 423, mint, 2)
    const yy = 538 + 25 * (1 - end)
    label(c, 'Ask about a', tx, yy, 77, white)
    label(c, 'volume discount.', tx, yy + 97, 77, mint)
    label(c, 'Worked in 3 of 5 reviews', tx, 801, 45, light)
  })
}
