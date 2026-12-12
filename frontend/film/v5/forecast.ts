import { type Ctx, code, line, label, mint, white, amber, local, light, s, tau, bead, aura } from '../ink'
import { core } from './profile'
import { study, impellers } from '../../src/launch/profiles.json'

// Take the first test-day impeller line from each source. These are stored
// forecasts for the individual orders, not reliability ratings or error rates.
const orders = impellers.map((v) => {
  const l = v.lines.find((o) => o.ordered === study.split)!
  const forecast = study.predictions.find((p) => p.po === l.po && p.line === l.line && p.supplier === v.id)!
  return { supplier: v.city, qty: l.qty, late: forecast.withSupplier }
})
export function forecast(c: Ctx, t: number) {
  const build = s(0.78, 3.54, t)
  const push = s(3.52, 8.57, t)
  const h = 537 - 6 * build
  const r = 263 + 33 * build + 12 * push
  code(c, 'IMPELLER ORDERS    /    1 JUL 2026    /    REPLAY', 960, 83, light, 'center', 28)
  label(c, 'Chance of missing the promised date', 960, 168, 64, white, 'center')
  for (const [i, row] of orders.entries()) {
    const x = 960 + (i ? 1 : -1) * (376 + 43 * build + 65 * push)
    const z = s(1.6 + i * 0.24, 3.91 + i * 0.3, t)
    const tone = i === 0 ? amber : mint
    local(c, 1 - s(0.7, 1.97, t), () => core(c, t + i * 5, x, h, 1.03))
    const spin = (1 - z) * tau * 0.19
    for (let j = 0; j < 200; j++) {
      const a = tau * (j / 200 - 0.25) + spin
      const rad = r + 3 * Math.sin(j * 0.1 + 2.7 * t)
      const u = Math.cos(a),
        v = Math.sin(a)
      const k = rad - (j % 10 ? 14 : 28)
      line(
        c,
        x + u * k,
        h + v * k,
        x + u * rad,
        h + v * rad,
        j < row.late * z * 200 ? tone : '#bcdcd530',
        j % 10 ? 2.5 : 4.5,
      )
    }
    const a = tau * (row.late * z - 0.25) + spin
    const x1 = x + r * Math.cos(a),
      y1 = h + r * Math.sin(a)
    aura(c, x1, y1, 68 + 21 * Math.cos(4 * t), tone, 0.64)
    bead(c, x1, y1, 8, white)
    local(c, s(1.67, 2.29, t), () => {
      label(c, row.supplier + (i ? ' ProRotor' : ''), x, h - 96, i ? 39 : 47, white, 'center')
      label(c, (100 * row.late * z).toFixed(1) + '%', x, h + 7, 111, tone, 'center', 548)
      label(c, row.qty.toLocaleString('en-US') + ' units', x, h + 108, 37, light, 'center')
    })
  }
  local(c, s(3.41, 4.12, t), () => {
    label(c, 'Past deliveries  ·  Supplier, part, quantity and timing', 960, 902, 40, light, 'center')
  })
}
