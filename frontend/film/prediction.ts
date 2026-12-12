// Each spoke tracks one held-out order line in both model runs. Its length
// encodes predicted risk first, then that prediction's squared error.
import {
  amber,
  aura,
  bead,
  code,
  label,
  light,
  line,
  local,
  mint,
  mix,
  pi,
  s,
  tau,
  white,
  type Ctx,
} from './ink'
import { drawSignals } from './signals'
import profiles from '../src/launch/profiles.json'

const cases = profiles.study.predictions
const methods = ['withoutSupplier', 'withSupplier'] as const
const part = 'CMP-ECP-003'
const impellers = cases.filter((row) => row.part === part)
const example = cases.findIndex((row) => row.po === '4500318878' && row.line === 3)
const outcomes = [cases, impellers].map((set) => {
  const values = methods.map(
    (key) => set.reduce((sum, row) => sum + (row[key] - row.late) ** 2, 0) / set.length,
  )
  return { values, delta: (values[1] / values[0] - 1) * 100, count: set.length }
})

function arc(c: Ctx, radius: number, color: string, thickness = 1, start = 0, angle = tau) {
  c.strokeStyle = color
  c.lineWidth = thickness
  c.beginPath()
  c.arc(0, 0, radius, start, start + angle)
  c.stroke()
}

function tunnel(c: Ctx, t: number) {
  // Track through the axis of a helix. The camera pulls back to reveal the
  // circular row of observations that becomes the two comparison plots.
  const pull = s(3.35, 5.55, t)
  const fly = t - Math.max(0, t - 3.35) ** 2 / 4.4
  const rotate = (1 - pull) * (0.48 * fly + 1.07) - pi / 2
  local(c, 1 - s(5, 5.55, t), () => {
    c.translate(960, 484)
    const turns = mix(5.5, 1, pull)
    for (let i = cases.length - 1; i >= 0; i--) {
      const u = (i - example) / cases.length
      const depth = 1.7 * (i / cases.length) - 0.115 * fly + 0.2
      const k = 1 / Math.max(0.13, depth)
      const r = mix(392 * k, 232, pull)
      const a = rotate + tau * turns * u
      const mag = mix(k, 1, pull)
      const shade = mix(s(0.12, 0.28, depth) * (1 - s(1.25, 2.1, depth)), 1, pull)
      const length = (i % 5 === 0 ? 108 : 74) * mag
      local(c, shade, () => {
        c.rotate(a)
        c.translate(r, 0)
        const color = i % 5 === 0 ? mint : white
        line(c, -13 * mag, 0, length, 0, color + '2a', 14 * mag)
        line(c, 0, 0, length, 0, color + '75', 2.2 * mag)
        line(c, -2, 0, 17 * mag, 0, color, 4 * mag)
        aura(c, 0, 0, 29 * mag, color, 0.34)
        bead(c, 0, 0, 4.2 * mag, color)
        if (i % 3 === 0)
          local(c, (1 - s(3.18, 4.37, t)) * s(0.65, 1.22, k), () => {
            c.translate(length + 17 * mag, 0)
            const right = Math.cos(a) > 0
            if (!right) c.rotate(pi)
            code(c, cases[i].po + ' / ' + cases[i].line, 0, 0, color, right ? 'left' : 'right', 16 * mag)
          })
      })
    }
    const size = 1 + 0.033 * t - 0.28 * pull
    c.scale(size, size)
    local(c, 1 - s(3.93, 4.86, t), () => {
      label(c, String(cases.length), -5, -35, 148, white, 'center', 535)
      label(c, 'later order lines', 0, 70, 37, white, 'center')
      local(c, s(0.64, 1.35, t), () => code(c, 'OUTCOMES HIDDEN', 0, 132, mint, 'center', 21))
    })
  })
}

function spokeSet(c: Ctx, t: number, side: number) {
  const split = s(5, 6.85, t)
  const focus = s(6.6, 7.45, t)
  const reveal = s(9.68, 11.38, t)
  const subset = s(15.3, 16.33, t)
  const end = s(side ? 18.22 : 17.98, 19, t)
  const dir = side ? 1 : -1
  const x = mix(960, 960 + dir * (415 + 130 * reveal), split)
  const key = methods[side]
  const tone = side ? (subset > 0.5 ? amber : mint) : white
  const k =
    (0.9 + 0.2 * split - 0.15 * reveal + 0.031 * Math.sin(1.12 * t)) * (1 + (side ? 0.58 : -0.43) * end)
  const angle0 =
    -pi / 2 +
    dir * (0.31 * Math.sin(t * 0.51 - 4.1) + 0.67 * reveal + 0.37 * Math.max(0, t - 10.4) + end * 0.47)
  const ring = 234
  const hot = cases[example]
  const result = outcomes[Number(subset > 0.5)]
  local(c, s(4.96, 5.55, t), () => {
    c.translate(x + (side ? 960 : 51) * end, 485 + 5 * Math.sin(t * 1.1))
    c.scale(k, k)
    arc(c, ring, white + '34', 1.8)
    arc(c, ring - 14, white + '13')
    const arcStart = t * 1.19
    arc(c, ring - 14, tone + '81', 1.8, arcStart, 1.5)
    arc(c, ring - 14, tone + '32', 1.8, arcStart + pi, 1.5)
    // The marker follows the same line across both probability estimates.
    for (let i = 0; i < cases.length; i++) {
      const row = cases[i]
      const u = ((i - example + cases.length) % cases.length) / cases.length
      const angle = angle0 + tau * u
      const active = example === i
      const keep = row.part === part
      const p = row[key]
      const scanned = s(9.68 + u * 1.26, 10.05 + u * 1.26, t)
      const length = mix(57, mix(p * 253, (row.late - p) ** 2 * 158, scanned), split)
      const gain = Math.exp(-((u - reveal) ** 2) / 0.003) * 4 * reveal * (1 - reveal)
      const opacity = mix(active ? 1 : 0.66, 1, scanned) * (keep ? 1 : 1 - 0.93 * subset)
      const tip = ring + length
      local(c, opacity, () => {
        c.rotate(angle)
        const color = side ? mint : white
        const mark = keep && subset > 0.5 ? amber : color
        const emphasis = active ? focus * (1 - reveal) : 0
        line(c, ring, 0, tip, 0, mark + '22', 10)
        line(c, ring, 0, tip, 0, mark + 'ba', 2.4 + emphasis * 4 + gain * 2 + subset * (keep ? 3 : 0))
        const size = 2.8 + emphasis * 5 + gain * 4 + subset * (keep ? 2 : 0)
        aura(c, tip, 0, size * 5, mark, 0.27 + gain * 0.22)
        bead(c, tip, 0, size, mark)
        bead(c, tip, 0, size * 0.45, white)
      })
    }
    local(c, s(6.11, 6.64, t) * (1 - s(18.04, 18.4, t)), () => {
      label(c, side ? 'With supplier ID' : 'Without supplier ID', 0, -67, 38, white, 'center')
      const a = 1 - s(9.75, 10.52, t)
      local(c, a * focus, () => {
        label(c, Math.round(hot[key] * 100) + '%', 0, 18, 87, tone, 'center')
        label(c, 'risk of delay', 0, 96, 34, white, 'center')
      })
      local(c, s(10.47, 11.19, t) * (1 - Math.sin(subset * pi)), () => {
        label(c, result.values[side].toFixed(4), 0, 23, 88, tone, 'center')
        code(c, 'BRIER SCORE', 0, 104, light, 'center', 25)
      })
    })
  })
}

export function prediction(c: Ctx, t: number) {
  c.fillStyle = '#000000'
  c.fillRect(0, 0, 1920, 1080)
  const subset = s(15.3, 16.33, t)
  const fade = s(18.45, 19, t)
  // Match the left cluster to the opening impeller in the geographic trace.
  if (fade > 0) drawSignals(c, 5.35 - 0.065 * (1 - fade))
  local(c, 1 - fade, () => {
    if (fade > 0) {
      c.fillStyle = '#000000'
      c.fillRect(0, 0, 1920, 1080)
    }
    tunnel(c, t)
    if (t < 4.96) return
    for (const side of [0, 1]) spokeSet(c, t, side)
    local(c, s(5.9, 6.71, t) * (1 - s(9.93, 10.52, t)), () => {
      const row = cases[example]
      code(c, 'PO ' + row.po + '   /   LINE ' + row.line, 960, 90, white, 'center', 30)
      local(c, s(8.12, 8.82, t), () => {
        label(c, row.late ? 'Delivered late' : 'On time', 960, 884, 45, amber, 'center')
      })
    })
    local(c, s(10.45, 11.38, t) * (1 - Math.sin(subset * pi)) * (1 - s(18.04, 18.4, t)), () => {
      const sub = subset > 0.5
      const result = outcomes[Number(sub)]
      const tone = sub ? amber : mint
      const v = 0.945 + 0.087 * s(10.45, 13.95, t) + 0.022 * Math.sin(t * 1.4)
      c.translate(960, 485)
      c.scale(v, v)
      code(
        c,
        sub ? result.count + ' IMPELLER LINES' : 'ALL ' + result.count + ' LINES',
        0,
        -134,
        white,
        'center',
        27,
      )
      label(c, Math.abs(result.delta).toFixed(1) + '%', 0, -19, 128, tone, 'center', 510)
      label(c, (result.delta < 0 ? 'lower' : 'higher') + ' error', 0, 97, 53, white, 'center')
    })
  })
}
