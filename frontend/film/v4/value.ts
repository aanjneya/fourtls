import {
  type Ctx,
  code,
  label,
  aura,
  bead,
  line,
  s,
  mix,
  gate,
  local,
  tau,
  white,
  amber,
  light,
  mint,
} from '../ink'
import { industrial } from '../industrial'
import { initial, portal } from '../../../launch/v4/value.json'

const { sin, cos, abs, sqrt } = Math
const n = (x: number) => Math.round(x).toLocaleString('en-US')
const mm = (x: number) => (x / 1e6).toFixed(2) + 'm'
const orders = portal.lines
const max = Math.max(...orders.map(abs))
const total = orders.reduce((a, b) => a + b, 0)
if (
  abs(total - portal.orderCny) > 0.01 ||
  abs((total * portal.scenarioPercent) / 100 - portal.grossSavingCny) > 0.01
)
  throw Error('Check order book')

// Keep the result off the operator's button. The first snapshot is the one
// immediately preceding the notice run, not the later confirmed order book.
export function exposure(c: Ctx, t: number) {
  const g = c.createLinearGradient(948, 0, 1181, 0)
  g.addColorStop(0, '#00000000')
  g.addColorStop(1, '#000000')
  c.fillStyle = g
  c.fillRect(945, 0, 975, 1080)
  const x = 1504
  local(c, gate(t, 31.4, 35.34, 0.23), () => {
    const y = 467 + 27 * (1 - s(31.52, 32.37, t)) - 9 * s(32.4, 35.34, t)
    label(c, 'CNY ' + n(initial.noticeExposureCny), x, y, 87, amber, 'center', 548)
    label(c, 'Proposed increase', x, y + 97, 45, white, 'center')
    label(c, 'If accepted on ' + initial.noticeLines + ' open lines', x, y + 159, 37, light, 'center')
    code(c, '11 DEC    /    FOUR PARTS', x, y - 125, light, 'center', 27)
    for (let j = 0; j < initial.noticeLines; j++) {
      c.fillStyle = j < initial.noticeLines * s(31.49, 33.64, t) ? amber : '#38413d'
      c.fillRect(x - 294 + j * 25, y + 229, 10, 26 + (j % 6 === 0 ? 19 : 0))
    }
  })
}
// A line's height encodes order size on a square-root scale. The reversal
// descends below the plane. The upper trace isolates the same fraction of each entry.
export function value(c: Ctx, t: number) {
  const k = s(1.09, 2.38, t)
  const yieldAt = s(4.79, 5.67, t)
  if (k < 1) {
    c.drawImage(industrial('line', 0.04 + 0.17 * t), 0, 0)
    const g = c.createLinearGradient(0, 0, 1460, 0)
    g.addColorStop(0, '#000000f5')
    g.addColorStop(0.52, '#000000b1')
    g.addColorStop(1, '#00000000')
    c.fillStyle = g
    c.fillRect(0, 0, 1920, 1080)
    local(c, 1 - k, () => {
      label(c, 'Hamburg', 112 + 32 * t, 454, 119, white)
      label(c, 'One plant', 121 + 32 * t, 586, 61, mint)
    })
    local(c, k, () => {
      c.fillStyle = '#030404'
      c.fillRect(0, 0, 1920, 1080)
    })
  } else {
    c.fillStyle = '#030404'
    c.fillRect(0, 0, 1920, 1080)
  }
  const theta = 0.67 - 0.099 * t + 0.23 * yieldAt
  const enter = s(1.28, 2.38, t)
  const exit = s(8.13, 9.21, t)
  const radius = 344 + (1 - enter) * 417 - 16 * yieldAt + 24 * exit
  const centerX = mix(936, 499, enter) - 18 * yieldAt
  const centerY = 555 + 112 * yieldAt
  local(c, enter * (1 - exit * 0.94), () => {
    aura(c, centerX, centerY, 618, '#63dcba', 0.069)
    const rays = orders
      .map((amt, i) => {
        const a = (tau * i) / orders.length - t * 0.27
        const frac = s(1.31 + (i / orders.length) * 0.86, 2.51 + (i / orders.length) * 1.63, t)
        const depth = sin(a)
        const z = 1 + depth * 0.126
        const x = centerX + cos(a) * radius * z
        const y = centerY + sin(a) * sin(theta) * radius * z
        const h = Math.sign(amt) * z * (60 + 226 * sqrt(abs(amt) / max)) * frac * (1 - 0.38 * yieldAt)
        return { x, y, h, z, depth, amt, i }
      })
      .sort((a, b) => a.depth - b.depth)
    for (let j = 0; j < 4; j++) {
      c.beginPath()
      c.ellipse(
        centerX,
        centerY + 36,
        Math.max(1, radius + 20 * j),
        Math.max(1, (radius + 20 * j) * sin(theta)),
        0,
        0,
        tau,
      )
      c.lineWidth = 1.1
      c.strokeStyle = '#c2dfd53c'
      c.stroke()
    }
    for (const { x, y, h, z, depth, amt, i } of rays) {
      const glow = 0.5 + 0.5 * cos(((i * tau) / orders.length) * 6 - t * 5.2)
      const top = y - h
      const tint = amt < 0 ? amber : glow > 0.86 ? white : mint
      local(c, (0.47 + depth * 0.24 + 0.21 * glow) * (1 - yieldAt * 0.58), () => {
        line(c, x, y, x, top, '#0e201e', 11 * z)
        line(c, x, y, x, top, tint, 3.8 * z)
        bead(c, x, top, 3.5 * z, white)
      })
      if (yieldAt > 0) {
        const p = mix(top, top - 45 * yieldAt, yieldAt)
        line(c, x, top, x, p, tint + '49', 1.3 * z)
        bead(c, x, p, (2.3 + 2.6 * glow) * z * yieldAt, tint)
        aura(c, x, p, 17 * yieldAt, mint, 0.32 * glow)
      }
    }
    local(c, s(3.2, 3.89, t) * (1 - s(4.67, 5.23, t)), () => {
      label(c, orders.length + ' entries', centerX - 80, centerY + 187, 38, light, 'center')
    })
    local(c, yieldAt, () => {
      label(c, '1%', centerX, 175, 120, mint, 'center', 540)
      label(c, 'lower prices', centerX, 279, 40, white, 'center')
    })
  })
  const x = 1026 + 54 * (1 - k) - 6 * (t - 4)
  local(c, s(2.28, 2.64, t) * (1 - s(8.59, 9, t)), () => {
    code(c, 'ACME    /    HAMBURG    /    2026', x, 234, mint, 'left', 31)
    label(c, 'Dongguan  +  Guangzhou', x - 3, 322, 51, white)
    local(c, 1 - s(4.91, 5.29, t), () => {
      label(c, 'CNY ' + mm(total), x - 7, 503, 109, white)
      label(c, 'Order value through 11 December', x, 627, 43, white)
      label(c, 'Net of cancellation', x, 704, 38, light)
    })
    local(c, s(5.26, 5.77, t), () => {
      label(c, 'CNY ' + mm(portal.grossSavingCny), x - 7, 508, 125, mint)
      label(c, 'Potential gross savings', x, 640, 55, white)
      label(c, 'Same volume and mix, before costs', x, 728, 39, light)
      label(c, 'Scenario only', x, 808, 35, amber)
    })
  })
}
