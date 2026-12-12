import {
  type Ctx,
  W,
  H,
  clamp,
  code,
  line,
  label,
  cursor,
  local,
  s,
  mix,
  amber,
  white,
  mint,
  bead,
  gate,
  aura,
  tau,
} from './ink'
import { impellers } from '../src/launch/profiles.json'
import proof from '../src/launch/proof.json'

export type Box = { x: number; y: number; width: number; height: number }
export type Key = [number, number, number, number]
export function tween(path: Key[], t: number) {
  const a = path.filter((k) => k[0] <= t).at(-1) ?? path[0],
    b = path.find((k) => k[0] > t) ?? a
  const p = a === b ? 0 : clamp((t - a[0]) / (b[0] - a[0]))
  const q = 0.24 * p + 0.76 * s(0, 1, p)
  return [mix(a[1], b[1], q), mix(a[2], b[2], q), mix(a[3], b[3], q)]
}
export function camera(
  c: Ctx,
  t: number,
  path: Key[],
  inside: (zoom: number) => void,
  fill = '#000',
  crop = false,
) {
  const [x, y, z] = tween(path, t)
  const offset = (v: number, sz: number) =>
    crop ? Math.min(0, Math.max(sz * (1 - z), sz * 0.5 - v * z)) : sz * 0.5 - v * z
  local(c, 1, () => {
    c.fillStyle = fill
    c.fillRect(0, 0, W, H)
    c.translate(offset(x, W), offset(y, H))
    c.scale(z, z)
    inside(z)
  })
}
export function hover(
  c: Ctx,
  t: number,
  at: number,
  b: Box,
  z: number,
  from: [number, number],
  click = true,
) {
  const p = s(at - 1.42, at - 0.055, t)
  local(c, gate(t, at - 1.47, at + 0.45, 0.24), () => {
    c.translate(
      mix(from[0], b.x + b.width * 0.57, p),
      mix(from[1], b.y + b.height * 0.53, p) - Math.sin(p * Math.PI) * 93,
    )
    c.scale(1 / z, 1 / z)
    cursor(c, 0, 0, click ? s(at, at + 0.39, t) : 0)
  })
}
export function scan(c: Ctx, t: number, a: number, b: number, r: Box, color = '#007658') {
  const p = s(a, a + 0.65, t)
  local(c, gate(t, a, b, 0.21), () => {
    const { x, y, width: w, height: h } = r
    c.fillStyle = color + '1f'
    c.fillRect(x - 4, y - 2, (w + 8) * p, h + 4)
    line(c, x - 4, y + h + 3, x - 4 + (w + 8) * p, y + h + 3, color, 2)
    local(c, 1 - s(0.86, 1, p), () =>
      line(c, x - 4 + (w + 8) * p, y - 2, x - 4 + (w + 8) * p, y + h + 3, color, 3),
    )
  })
}
const receipt = impellers[0].lines.find((v) => v.po === '4500318907' && v.line === 1)!
const d = (date: string) =>
  new Date(date + 'T12:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
export function dates(c: Ctx, photo: HTMLImageElement, t: number) {
  const drop = s(7.37, 8.94, t),
    pull = s(8.42, 10.45, t)
  c.fillStyle = '#fff'
  c.fillRect(0, 0, W, H)
  local(c, 1, () => {
    const [x, y, z] = tween(
      [
        [5.12, 850, 433, 1.21],
        [6.9, 1465, 455, 1.89],
        [7.65, 1506, 488, 2.13],
        [8.95, 960, 795, 1],
        [12.4, 960, 827, 1.034],
      ],
      t,
    )
    c.translate(Math.min(0, Math.max(W * (1 - z), 960 - x * z)), 540 - y * z)
    c.scale(z, z)
    c.drawImage(photo, 0, 0, W, H)
    scan(c, t, 5.51, 7.43, { x: 848, y: 467, width: 116, height: 46 })
    scan(c, t, 6.54, 12.42, { x: 1580, y: 467, width: 185, height: 46 })
    c.fillStyle = '#fff'
    c.fillRect(0, 559, 1920, 690 * drop)
    local(c, drop, () => c.fillRect(0, -50, W, 345))
  })
  local(c, s(8.32, 8.95, t), () => {
    const x1 = mix(1580, 1524, pull),
      x0 = mix(x1 - 20, 362, pull),
      y = 573 + 32 * (1 - drop)
    const gap = receipt.daysVsRequest
    line(c, 0, y, W, y, '#b4b8b8', 1.8)
    line(c, x0, y, x1, y, '#cd6932', 4)
    for (let i = 1; i < gap; i++) {
      const x = mix(x1, x0, i / gap)
      line(c, x, y - 9, x, y + 9, '#984516', 2)
    }
    for (const [x, v, txt, col, show] of [
      [x1, d(receipt.actual), 'Promised and received', '#006448', drop],
      [x0, d(receipt.requested), 'Requested by Acme', '#a33a0f', s(0.47, 0.91, pull)],
    ] as const) {
      local(c, show, () => {
        const f = (t * 1.04) % 1
        bead(c, x, y, 14, col)
        local(c, 0.28 * (1 - f), () => bead(c, x, y, 14 + f * 62, col))
        label(c, v, x, y - 112, 89, col, 'center', 571)
        label(c, txt, x, y + 89, 40, '#151616', 'center')
      })
    }
    local(c, s(0.44, 1, pull), () => {
      const k = 1 + 0.09 * (t - 10.2)
      c.translate(948, y + 196)
      c.scale(k, k)
      label(c, gap + ' days', 0, 0, 94, '#111111', 'center', 575)
    })
  })
}
export function letter(c: Ctx, t: number, im: HTMLImageElement) {
  const z = im.naturalHeight / im.naturalWidth
  const panel = s(26.92, 27.25, t)
  local(c, panel, () => {
    const [x, y, k] = tween(
      [
        [27, 918, 561, 0.57],
        [27.73, 921, 445, 1.116],
        [28.68, 980, 456, 1.27],
        [30.91, 1022, 457, 1.48],
        [31.4, 1022, 456, 2.36],
      ],
      t,
    )
    c.translate(960, 540)
    c.rotate(-0.083 * (1 - panel) + 0.019 * Math.cos((t - 27) * 1.3))
    c.scale(k, k)
    c.translate(-x, -y)
    c.drawImage(im, 0, 0, W, W * z)
    scan(c, t, 27.97, 31.42, { x: 181, y: 425, width: 1070, height: 58 }, '#be5511')
    local(c, s(28.55, 29.03, t), () => {
      const y = 514
      c.fillStyle = '#141413'
      c.fillRect(586, y, 765, 103)
      label(
        c,
        'CNY ' + proof.order.before.toFixed(2) + '    →    ' + proof.letter.requested.toFixed(2),
        642,
        y + 52,
        46,
        white,
      )
      label(c, '+' + proof.letter.increase + '%', 1296, y + 52, 56, amber, 'right', 610)
    })
  })
}
export function metric(
  c: Ctx,
  t: number,
  enter: number,
  leave: number,
  number: string,
  desc: string,
  col = mint,
) {
  local(c, gate(t, enter, leave, 0.39), () => {
    const q = s(enter, enter + 0.66, t)
    const g = c.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, '#00000000')
    g.addColorStop(0.33, '#00000000')
    g.addColorStop(0.8, '#000000cf')
    g.addColorStop(1, '#000000ed')
    c.fillStyle = g
    c.fillRect(0, 0, W, H)
    c.translate(107 + 34 * (1 - q), 762 + 45 * (1 - q))
    label(c, number, 0, 0, 90, white, 'left', 554)
    line(c, 4, 91, 67 * q, 91, col, 3)
    code(c, desc, 94, 91, col, 'left', 28)
  })
}
export function modelChange(c: Ctx, t: number) {
  const confirm = s(133.2, 134.26, t)
  local(c, gate(t, 129.54, 138.5, 0.4), () => {
    const x = 139 + 40 * s(129.6, 138.5, t),
      y = 370
    const shade = c.createLinearGradient(0, 0, 1000, 0)
    shade.addColorStop(0, '#000')
    shade.addColorStop(0.56, '#000000c9')
    shade.addColorStop(1, '#00000000')
    c.fillStyle = shade
    c.fillRect(0, 0, W, 1080)
    c.translate(x, y)
    code(c, 'GUANGZHOU   /   2027 QUOTE', 0, -93, amber, 'left', 26)
    label(c, 'Rev. ' + proof.portal.quoted, -5, 0, 106, white, 'left', 535)
    line(c, 0, 0, 310 * confirm, 0, amber, 5 * confirm)
    local(c, confirm, () => {
      c.translate(0, 45 * (1 - confirm))
      label(c, 'Rev. ' + proof.change.required, -5, 184, 111, mint)
      label(c, 'New orders from 14 Dec 2026', 1, 291, 39, white)
    })
    local(c, s(135.21, 135.81, t), () => {
      line(c, 0, 372, 515 * s(135.2, 136.24, t), 372, '#b6b6b6', 1.4)
      label(c, 'Savings estimate withdrawn', 0, 446, 39, amber)
    })
  })
}
// The pilot clock always shows a proposal. Each small tick is one case.
export function hours(c: Ctx, t: number) {
  local(c, gate(t, 162.28, 170.98, 0.37), () => {
    const u = s(162.25, 163.34, t),
      q = s(166.17, 168.84, t)
    const grad = c.createLinearGradient(0, 0, 1150, 0)
    grad.addColorStop(0, '#000000fa')
    grad.addColorStop(0.59, '#000000eb')
    grad.addColorStop(1, '#00000000')
    c.fillStyle = grad
    c.fillRect(0, 0, 1920, 1080)
    c.translate(461 + 50 * u, 501)
    const scale = 0.87 + 0.13 * u + 0.055 * Math.sin((t - 163) * 0.78)
    c.scale(scale, scale)
    for (let i = 0; i < 60; i++)
      local(c, 1, () => {
        c.rotate((i * tau) / 60)
        const mark = i < 60 * q
        line(c, 0, -332, 0, i % 5 === 0 ? -295 : -311, mark ? mint : '#888888', mark ? 6 : 3)
      })
    local(c, 1, () => {
      c.rotate(q * tau)
      aura(c, 0, -331, 85, mint, 0.32)
      bead(c, 0, -331, 9, mint)
    })
    code(c, 'PILOT TARGET', 0, -139, mint, 'center', 28)
    const sw = s(166.08, 166.61, t)
    for (let i = 0; i < 2; i++)
      local(c, i ? sw : 1 - sw, () => {
        c.translate(0, i ? 70 * (1 - sw) : -75 * sw)
        label(c, i ? Math.round(q * 20) + ' h' : '20 min', 0, -12, 110, white, 'center', 548)
        label(c, i ? '60 cases per month' : 'per case', 0, 101, 39, white, 'center')
      })
  })
}
