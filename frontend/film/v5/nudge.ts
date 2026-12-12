import { type Ctx, label, aura, bead, mint, light, amber, white, s, gate, local, line, tau, pi } from '../ink'

// Illustration of the eligible cohort from test_material_hints_require_observations_over_time_and_reveal_no_competitors.
// The fourth record's short history is excluded. No individual peer data or score
// appears on this side of the glass. The moving light traces carry no numeric scale.
const { sin, cos } = Math
const alloy = '#e4e6e3'
function arc(c: Ctx, r: number, col: string, width: number, start = 0, end = tau) {
  c.beginPath()
  c.arc(0, 0, r, start, end)
  c.strokeStyle = col
  c.lineWidth = width
  c.stroke()
}

function seal(c: Ctx, t: number, turn: number, scale: number, col: string) {
  const u = t * 0.69
  const tilt = 0.07 * sin(t * 0.71) - 0.55 * (1 - s(0.14, 1.9, t))
  const rot = 0.09 * sin(t * 0.58) + 0.31 * (1 - s(0.14, 1.9, t))
  function project(radius: number, a: number, z: number) {
    const x = radius * cos(a),
      y = radius * sin(a)
    const p = x * cos(turn) + z * sin(turn),
      q = z * cos(turn) - x * sin(turn)
    const h = y * cos(tilt) - q * sin(tilt)
    const k = (scale * 2050) / (2050 - y * sin(tilt) - q * cos(tilt))
    return [(p * cos(rot) - h * sin(rot)) * k, (h * cos(rot) + p * sin(rot)) * k] as const
  }
  aura(c, 0, 0, 541 * scale, col, 0.114)
  for (const z of [-18, 18]) {
    for (const r of [300, 318, 342, 350, 354, 365]) {
      const lamp = c.createLinearGradient(-360 * cos(u), -360 * sin(u), 360 * cos(u), 360 * sin(u))
      for (const [i, tone] of [
        '#3b4544',
        '#f4f8f6',
        '#26302c',
        '#444648',
        '#0a1512',
        '#b5b9b8',
        '#22292a',
      ].entries())
        lamp.addColorStop(i / 6, tone)
      c.beginPath()
      for (let j = 0; j <= 180; j++) {
        c.lineTo(...project(r, (j * tau) / 180, z))
      }
      c.strokeStyle = lamp
      c.lineWidth = (r === 350 ? 5 : 1.55) * scale
      c.stroke()
    }
  }
  for (let i = 0; i < 180; i++) {
    const a = (i * tau) / 180 + t * 0.062
    const l = project(i % 5 === 0 ? 322 : 333, a, 19)
    const r = project(340, a, 19)
    line(c, ...l, ...r, i % 5 === 0 ? alloy : '#b7c8bd80', 1.8 * scale)
    const first = project(363, a, -18)
    const second = project(363, a, 18)
    line(c, ...first, ...second, '#85898879', 1.2 * scale)
  }
  // Diffused edge reflections on the rotating metal surround.
  for (let j = 0; j < 3; j++) {
    const head = u + (j * tau) / 3
    for (let i = 0; i <= 40; i++) {
      const p = project(357, head - i * 0.016, 18)
      local(c, (1 - i / 41) ** 2, () => bead(c, ...p, 3 * scale, col))
    }
    const p = project(357, head, 18)
    aura(c, ...p, 64 * scale, col, 0.47)
    bead(c, ...p, 4.7 * scale, white)
  }
}

// Enamel folds, hinge and letter share a common origin. The letter rises
// from inside the envelope, always behind its lower fold.
function mail(c: Ctx, t: number, open: number) {
  const edge = cos(t * 1.5)
  c.save()
  c.scale(1 + 0.016 * edge, 1)
  c.translate(0, 18 + 24 * open + 6 * sin(1.7 * t))
  const face = (vertices: number[][], colors: string[], stroke: string) => {
    const g = c.createLinearGradient(-150 + 30 * edge, -138, 105, 129)
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v))
    c.beginPath()
    for (const [x, y] of vertices) c.lineTo(x, y)
    c.closePath()
    c.fillStyle = g
    c.fill()
    c.lineWidth = 2.3
    c.strokeStyle = stroke
    c.stroke()
  }
  const flap = () =>
    face(
      [
        [-176, -112],
        [176, -112],
        [0, 38 - 281 * open],
      ],
      ['#192c27', '#729a8b', '#223b31'],
      mint,
    )
  face(
    [
      [-176, -112],
      [176, -112],
      [176, 110],
      [-176, 110],
    ],
    ['#0b1410', '#08241f'],
    mint,
  )
  if (open > 0.48) flap()
  local(c, s(0.45, 0.7, open), () => {
    c.translate(0, 114 * (1 - open))
    const y = -185
    face(
      [
        [-139, y],
        [139, y],
        [139, 45],
        [-139, 45],
      ],
      ['#a7c8bc', '#fff', '#acbfbb'],
      white,
    )
    for (let i = 0; i < 4; i++) {
      const q = s(8.27 + i * 0.21, 8.78 + i * 0.21, t)
      line(
        c,
        -101,
        y + 45 + i * 29,
        -101 + q * [100, 203, 178, 138][i],
        y + 45 + i * 29,
        '#374c47',
        i ? 5.7 : 10,
      )
    }
  })
  face(
    [
      [-176, -112],
      [0, 30],
      [176, -112],
      [176, 110],
      [-176, 110],
    ],
    ['#22483b', '#0a1d17', '#609e84'],
    mint,
  )
  face(
    [
      [-176, 110],
      [-32, -1],
      [0, 27],
      [32, -1],
      [176, 110],
    ],
    ['#162923', '#5e927d', '#132721'],
    mint,
  )
  if (open <= 0.48) flap()
  c.restore()
}

function dial(c: Ctx, t: number) {
  const pulse = 0.38 + 0.24 * sin(3 * t)
  aura(c, 0, 0, 291, mint, pulse * 0.32)
  for (let i = 0; i < 3; i++) {
    const r = 245 - i * 27
    const a = t * (i === 0 ? -0.92 : 0.73) + i * 2.7
    arc(c, r, '#c8dcd422', 2)
    for (let j = 1; j <= 48; j++) {
      local(c, (j / 48) ** 2, () =>
        arc(c, r, i ? mint : amber, 3, a + (j - 1) * 0.024, a + j * 0.024 + 0.007),
      )
    }
    const x = r * cos(a + 48 * 0.024),
      y = r * sin(a + 48 * 0.024)
    aura(c, x, y, 43, i ? mint : amber, 0.5)
    bead(c, x, y, 5, white)
  }
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12
    line(c, 151 * cos(a), 151 * sin(a), 166 * cos(a), 166 * sin(a), alloy, 3)
  }
  const hand = (a: number, w: number, r: number, col: string) => line(c, 0, 0, r * cos(a), r * sin(a), col, w)
  hand(-2.21 + t * 0.043, 10, 87, white)
  hand(-1.07 + t * 0.81, 7, 130, mint)
  bead(c, 0, 0, 11, white)
}
function threads(c: Ctx, t: number, distance: number) {
  const q = s(13.57, 14.61, t)
  const gap = distance - 248
  for (const sign of [-1, 1]) {
    const col = sign > 0 ? mint : alloy
    const pt = (p: number, j: number) => {
      const x = sign * gap * (1 - 2 * p)
      const y = sign * (59 + 89 * sin(pi * p) + 8 * sin(t * 1.8)) + j * (1 + sin(pi * p) * 1.5)
      return [x, y] as const
    }
    for (let j = -4; j <= 4; j++) {
      c.beginPath()
      for (let k = 0; k <= 70; k++) c.lineTo(...pt((q * k) / 70, j * 4))
      c.strokeStyle = col + (j ? '43' : 'b7')
      c.lineWidth = j ? 1.2 : 2
      c.stroke()
    }
    for (let i = 0; i < 7; i++) {
      const p = ((t + 0.42 * sign) * 0.53 + i / 7) % 1
      if (p > q) continue
      const j = sin(i * 4.8) * 14
      const [x, y] = pt(p, j)
      for (let k = 0; k < 14; k++)
        local(c, 1 - k / 14, () => line(c, ...pt(p - k * 0.007, j), ...pt(p - (k + 1) * 0.007, j), col, 2.1))
      aura(c, x, y, 32, col, 0.57)
      bead(c, x, y, 4.4, white)
    }
  }
}
function buyer(c: Ctx, t: number) {
  c.lineWidth = 5
  c.strokeStyle = alloy
  c.strokeRect(-128, -151, 256, 302)
  for (let i = 0; i < 3; i++) {
    const x = -88,
      y = -108 + 32 * i
    line(c, x, y, x + [98, 170, 135][i], y, i ? '#cdd7d3' : mint, 8)
  }
  c.translate(0, 51)
  arc(c, 57, mint, 4, 0, tau * s(14.55, 15.46, t))
  const a = t * 2
  bead(c, 24 * cos(a), 24 * sin(a), 5, mint)
  bead(c, 24 * cos(a + pi), 24 * sin(a + pi), 5, mint)
}

export function nudge(c: Ctx, t: number) {
  c.save()
  c.fillStyle = '#000'
  c.fillRect(0, 0, 1920, 1080)
  c.lineJoin = 'round'
  c.lineCap = 'round'
  const slide = s(2.28, 4.29, t),
    flip = pi * (1 - s(0.27, 2.64, t)),
    split = s(12.76, 14.61, t)
  const zoom = 1 + 0.64 * (1 - s(-0.33, 1.96, t)) - 0.06 * slide - 0.24 * split + 0.023 * sin(t * 0.96)
  const x = 960 - 465 * slide - 51 * split + 9 * sin(0.86 * t)
  const y = 521 - 56 * split + 11 * cos(t * 0.81)
  const right = 1920 - x
  const colorAt = s(6.76, 7.99, t)
  local(c, gate(t, 2.38, 20.7, 0.51), () => {
    label(c, 'Example  ·  3 suppliers', 960, 83, 44, light, 'center')
  })
  local(c, s(13.32, 14.39, t), () => {
    c.save()
    c.translate(960, y)
    threads(c, t, 960 - x)
    c.restore()
  })
  c.save()
  c.translate(x, y)
  seal(c, t, flip, zoom, colorAt > 0.43 ? mint : amber)
  local(c, 1 - s(6.73, 7.64, t), () => {
    c.scale(cos(flip) * zoom, zoom)
    dial(c, t)
  })
  local(c, s(7.11, 7.86, t), () => {
    c.scale(zoom, zoom)
    mail(c, t, s(7.63, 8.71, t) * (1 - s(12.7, 14.06, t)))
  })
  c.restore()
  const startX = 1008 + 31 * cos(t * 0.66)
  local(c, gate(t, 3.55, 7.71, 0.5), () => {
    label(c, 'On-time delivery', startX, 346, 80, white)
    const q = s(4.05, 5.08, t)
    line(c, startX, 454, startX + 712 * q, 454, light, 2)
    local(c, q, () => {
      label(c, 'Below peer median', startX, 559, 74, amber)
      label(c, 'Same part  ·  Anonymous peers', startX, 683, 44, light)
    })
  })
  local(c, gate(t, 7.54, 13.35, 0.49), () => {
    const x0 = 970 + 16 * sin(t * 0.86)
    label(c, 'Email draft for buyer review', x0, 242, 42, mint)
    for (const [i, txt] of [
      'Your on-time delivery rate',
      'trails your peers.',
      'Can we check the dates',
      'and agree on a plan?',
    ].entries()) {
      const at = [7.76, 8.74, 10.06, 10.85][i]
      const q = s(at, at + 0.43, t)
      local(c, q, () =>
        label(c, txt, x0, 381 + 92 * i + 50 * Number(i >= 2) + 23 * (1 - q), 65, i === 1 ? amber : white),
      )
    }
  })
  local(c, s(13.32, 14.39, t), () => {
    c.translate(right + 560 * (1 - split), y)
    seal(c, t + 1.23, (-(1 - split) * pi) / 2, zoom, mint)
    c.scale(zoom * 1.12, zoom * 1.12)
    c.translate(0, -3)
    buyer(c, t)
  })
  for (const [i, title] of ['Supplier', 'Buyer'].entries()) {
    const at = i ? 15.83 : 13.58
    const q = s(at, at + 0.76, t)
    const px = i ? right : x
    local(c, q, () => {
      label(c, title, px, 799 + 22 * (1 - q), 69, white, 'center')
      label(
        c,
        i ? 'Could avoid switching costs' : 'Can compete for the next order',
        px,
        889 + 14 * (1 - q),
        40,
        mint,
        'center',
      )
    })
  }
  c.restore()
}
