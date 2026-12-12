import { build as buildV5 } from '../v5/cut'
import { createRotor } from '../v5/rotor'
import { core, profile } from '../v5/profile'
import { profile as receipt } from '../v4/profile'
import { memory } from '../v5/memory'
import { value } from '../v4/value'
import {
  type Ctx,
  local,
  s,
  mix,
  label,
  code,
  mint,
  light,
  white,
  sheet,
  gate,
  aura,
  bead,
  line,
} from '../ink'
import { createOpening } from './opening'
import { supplier } from './supplier'
import { createTyre } from './tyre'
import { trade } from './trade'
import { intelligence } from './intelligence'
import { impellers } from '../../src/launch/profiles.json'

// All edit times are absolute seconds. Hold moving shots through a word or pause,
// without repeating a still or disturbing the stop on the twelfth day.
function at(t: number, ...p: number[]) {
  for (let i = 2; i < p.length; i += 2) {
    if (t <= p[i]) return mix(p[i - 1], p[i + 1], (t - p[i - 2]) / (p[i] - p[i - 2]))
  }
  return p.at(-1)!
}
const record = impellers[0].lines.find((v) => v.po === '4500318907' && v.line === 1)!
function profileOrigin(c: Ctx, t: number) {
  const pulse = s(-0.41, 1.26, t)
  const x = 600 + 24 * Math.sin(t * 0.58)
  const y = 504 + 16 * Math.sin(0.82 * t)
  local(c, pulse, () => {
    aura(c, x, y, 520, mint, 0.09)
    core(c, t, x, y, 1.05 + 0.22 * (1 - pulse) + 0.052 * Math.sin(0.95 * t))
  })
  const start = 1075 + 34 * (1 - s(0.25, 2, t))
  local(c, gate(t, 0.39, 7.72, 0.65), () => {
    const yy = 300 - 58 * s(1.71, 4.52, t)
    code(c, 'SUPPLIER PROFILE', start + 2, yy - 67, mint, 'left', 32)
    label(c, impellers[0].city, start, yy + 40, 94, white)
    for (const [i, [what, date]] of [
      ['Needed', record.requested],
      ['Promised', record.promised],
      ['Arrived', record.actual],
    ].entries()) {
      const a = s(2.94 + i * 1.41, 3.54 + i * 1.41, t),
        sy = yy + 227 + i * 117
      local(c, a, () => {
        const tone = i === 2 ? mint : white
        label(c, what, start, sy + 22 * (1 - a), 49, light)
        label(
          c,
          new Date(date + 'T12:00Z').toLocaleDateString('en-GB', {
            day: 'numeric',
            month: 'short',
            timeZone: 'UTC',
          }),
          start + 604,
          sy + 22 * (1 - a),
          60,
          tone,
          'right',
          520,
        )
        const q = s(3.13 + i * 1.41, 4.08 + i * 1.41, t)
        const endX = mix(start - 46, x + 225, q),
          endY = mix(sy, y + (i - 1) * 100, q)
        line(c, start - 46, sy, endX, endY, '#88dfbc5e', 1.8)
        bead(c, start - 46, sy, 5, mint)
        aura(c, endX, endY, 39, mint, 0.6)
        bead(c, endX, endY, 5, white)
      })
    }
  })
}
export async function build() {
  const source = await buildV5()
  const open = createOpening()
  const wheel = createRotor()
  const tyre = createTyre(wheel)
  const c = sheet()
  const play = async (t: number) => c.drawImage(await source(t * 24), 0, 0)
  return async (n: number) => {
    const t = n / 24
    c.save()
    c.fillStyle = '#000'
    c.fillRect(0, 0, 1920, 1080)
    if (t < 6.5) open(c, t)
    else if (t < 10.15) local(c, s(6.43, 6.85, t), () => wheel(c, at(t, 6.5, 1.68, 8.22, 4.44, 10.15, 6.2)))
    else if (t < 13.12) await play(at(t, 10.15, 8.66, 11.46, 10.13, 13.12, 12.49))
    else if (t < 15.2) await play(at(t, 13.12, 13.43, 14.9, 14.96, 15.2, 15.2))
    else if (t < 19.5) await play(at(t, 15.2, 15.83, 17.1, 17.35, 19.5, 19.5))
    else if (t < 38) await play(t)
    else if (t < 46.5) {
      profileOrigin(c, t - 38)
      if (t > 45.72) local(c, s(45.72, 46.5, t), () => profile(c, at(t, 45.72, 7.27, 46.5, 7.95)))
    } else if (t < 70) {
      profile(
        c,
        at(
          t,
          46.5,
          7.95,
          49,
          9.24,
          52.3,
          12.05,
          56.9,
          16.62,
          60.9,
          21.04,
          64.5,
          25.37,
          66.94,
          28.6,
          70,
          31.2,
        ),
      )
      local(c, s(69.53, 70, t), () => {
        c.fillStyle = '#fcfcfa'
        c.fillRect(0, 0, 1920, 1080)
      })
    } else if (t < 84) {
      receipt(c, at(t, 70, 18.1, 72.23, 20, 74.59, 22.94, 78.5, 27.75, 79.7, 30.23, 81.49, 32.28, 84, 34.93))
    } else if (t < 89) {
      receipt(c, at(t, 84, 9.24, 87.33, 13.15, 89, 13.7))
      local(c, 1 - s(84.02, 84.4, t), () => {
        c.fillStyle = '#fcfcfa'
        c.fillRect(0, 0, 1920, 1080)
      })
    } else if (t < 98) memory(c, at(t, 89, 0, 93.72, 7.02, 98, 11.77))
    else if (t < 114) supplier(c, t - 98)
    else if (t < 152) intelligence(c, t - 114)
    else if (t < 178) await play(t)
    else if (t < 190.5) trade(c, t - 178)
    else if (t < 202) await play(t)
    else if (t < 210) {
      tyre(c, t - 202)
      local(c, gate(t, 207.39, 209.76, 0.39), () => {
        const g = c.createLinearGradient(0, 640, 801, 450)
        g.addColorStop(0, '#000000c7')
        g.addColorStop(1, '#00000000')
        c.fillStyle = g
        c.fillRect(0, 0, 1920, 1080)
        const x = 108 + 24 * (t - 207.39)
        label(c, 'Hamburg', x, 730, 115, white)
        label(c, 'One plant', x + 5, 823, 58, mint)
      })
      local(c, s(209.53, 210, t), () => value(c, mix(2.39, 2.52, s(209.53, 210, t))))
    } else await play(t)
    c.restore()
    return c.canvas
  }
}
