import { type Ctx, code, label, aura, bead, light, amber, white, s, mix, gate, local, line } from '../ink'
import feeds from '../../src/launch/intelligence.json'
import { drawSignals } from '../signals'
import { drawForecast } from '../forecast'
import { radar } from '../../../launch/v4/scout.json'

// Follow the camera through the supplier's shipping history into the
// globe. The score is a separate rule used to prioritize the next investigation.
export function network(c: Ctx, t: number) {
  const rush = s(8.7, 9.56, t)
  c.save()
  c.translate(960, 497)
  const z = 0.98 + 0.065 * s(0.2, 5.8, t) + 0.113 * rush
  c.scale(z, z)
  c.translate(-960, -497)
  drawSignals(c, 5.7 + 3.89 * s(-0.7, 3.69, t) + 2.57 * s(2.2, 9.5, t))
  c.restore()
  local(c, gate(t, 0.01, 8.52, 0.46), () => {
    label(c, 'Shortage Radar', 96, 55, 49)
  })
  local(c, gate(t, 3.18, 9.4, 0.51), () => {
    const k = s(3.21, 4.26, t)
    const y = 858 - 22 * k
    const g = c.createLinearGradient(0, 651, 0, 860)
    g.addColorStop(0, '#00000000')
    g.addColorStop(0.57, '#000000eb')
    g.addColorStop(1, '#000000')
    c.fillStyle = g
    c.fillRect(584, 643, 752, 437)
    code(c, 'GUANGZHOU   /   RISK POINTS', 960, y - 86, white, 'center', 26)
    const change = s(6.39, 7.88, t)
    const v = mix(feeds.supplier.withoutMarkets, feeds.supplier.total, change)
    label(c, v.toFixed(1), 960, y + 4, 91, change > 0.02 ? amber : white, 'center')
    local(c, 1 - s(5.36, 5.79, t), () => label(c, 'Before market signals', 960, y + 81, 37, light, 'center'))
    local(c, s(5.86, 6.2, t), () =>
      label(c, 'With simulated Polymarket odds', 960, y + 81, 37, amber, 'center'),
    )
    for (let i = 0; i < 2; i++) {
      const sign = i === 0 ? -1 : 1
      const x = 960 + 432 * sign
      const glow = s(5.58, 6.38, t)
      const u = (1.34 * t + 0.5 * i) % 1
      local(c, glow, () => {
        line(c, x, y, 960 + 135 * sign, y, amber + '65', 2.2)
        const p = mix(x, 960 + 135 * sign, u)
        aura(c, p, y, 27, amber, s(0.01, 0.32, u) * (1 - s(0.76, 1, u)))
        bead(c, p, y, 5, white)
      })
    }
  })
}

// The count is synchronized to the crossing in the forecast. One beat
// of near silence on day twelve lets the outcome land.
export function clock(c: Ctx, t: number) {
  const time =
    t < 1 ? 5.09 + 0.16 * t : t < 8.82 ? 5.25 + (2.63 * (t - 1)) / 7.82 : 7.88 + (1.95 * (t - 8.82)) / 2.18
  // Keep the eye on the last units as the stock trace empties.
  c.save()
  const drift = 1 + 0.031 * s(-0.8, 2.3, t) + 0.016 * s(2.6, 8.5, t) + 0.019 * s(8.42, 11.43, t)
  c.translate(980, 482)
  c.scale(drift, drift)
  c.translate(-980, -482)
  drawForecast(c, time)
  c.restore()
  const week = radar.zeroArrivals[0]
  const qty = Math.round(week.balance * (1 - s(5.54, 7.88, time)))
  const hit = s(8.6, 8.98, t)
  local(c, s(0.27, 0.79, t), () => {
    const y = 208 + 19 * s(0.85, 6, t)
    label(c, qty.toLocaleString('en-US'), 981, y, 122, hit > 0.64 ? amber : white, 'center', 565)
    label(c, 'impellers left', 981, y + 104, 48, light, 'center')
  })
  local(c, 0.27 * Math.exp(-(((t - 8.86) / 0.09) ** 2)), () => {
    c.fillStyle = amber
    c.fillRect(0, 0, 1920, 1080)
  })
  local(c, hit, () => {
    const grad = c.createLinearGradient(0, 369, 0, 612)
    grad.addColorStop(0, '#00000000')
    grad.addColorStop(1, '#000000ed')
    c.fillStyle = grad
    c.fillRect(0, 369, 1920, 711)
    label(
      c,
      'Day ' + radar.firstShortDay,
      983,
      605 + 15 * (t - 8.9),
      128 + 34 * (t - 8.9),
      amber,
      'center',
      550,
    )
  })
}
