export type Ctx = CanvasRenderingContext2D
export const W = 1920,
  H = 1080,
  pi = Math.PI,
  tau = 2 * pi
export const clamp = (n: number) => Math.min(1, Math.max(0, n))
export const mix = (a: number, b: number, q: number) => a + (b - a) * q
export function s(a: number, b: number, t: number) {
  const q = clamp((t - a) / (b - a))
  return q * q * (3 - 2 * q)
}
export function gate(t: number, a: number, b: number, r = 0.38) {
  return s(a, a + r, t) * (1 - s(b - r, b, t))
}
export const mint = '#87f6df',
  white = '#f6fbff',
  light = '#b1c8db',
  amber = '#ffca83',
  red = '#ff8773',
  blue = '#89cdff'
export function sheet(w = W, h = H) {
  const a = document.createElement('canvas')
  a.width = w
  a.height = h
  return a.getContext('2d')!
}
export async function picture(filename: string) {
  const image = new Image()
  image.src = '/__frames/' + filename
  await image.decode()
  return image
}
export function local(c: Ctx, alpha: number, render: () => void) {
  if (alpha <= 0) return
  c.save()
  c.globalAlpha *= clamp(alpha)
  render()
  c.restore()
}
export function label(
  c: Ctx,
  text: string,
  x: number,
  y: number,
  size: number,
  color = white,
  align: CanvasTextAlign = 'left',
  weight = 470,
  mono = false,
) {
  c.save()
  c.textAlign = align
  c.textBaseline = 'middle'
  c.font = (mono ? '400 ' : weight + ' ') + size + 'px "' + (mono ? 'IBM Plex Mono' : 'Inter Variable') + '"'
  c.letterSpacing = (mono ? 0.065 : size > 56 ? -0.048 : -0.019) * size + 'px'
  c.fillStyle = color
  c.fillText(text, x, y)
  c.restore()
}
export function code(
  c: Ctx,
  text: string,
  x: number,
  y: number,
  color = blue,
  align: CanvasTextAlign = 'left',
  size = 24,
) {
  label(c, text, x, y, size, color, align, 400, true)
}
export function line(c: Ctx, x: number, y: number, toX: number, toY: number, color: string, w = 1) {
  c.strokeStyle = color
  c.lineWidth = w
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(toX, toY)
  c.stroke()
}
export function bead(c: Ctx, x: number, y: number, r: number, color: string) {
  c.fillStyle = color
  c.beginPath()
  c.arc(x, y, r, 0, tau)
  c.fill()
}
export function aura(c: Ctx, x: number, y: number, r: number, color: string, power = 1) {
  local(c, power, () => {
    const glow = c.createRadialGradient(x, y, 0, x, y, r)
    glow.addColorStop(0, color)
    glow.addColorStop(1, color + '00')
    c.fillStyle = glow
    c.fillRect(x - r, y - r, r * 2, r * 2)
  })
}
export function wash(c: Ctx, vertical = false, strength = 1) {
  local(c, strength, () => {
    const g = c.createLinearGradient(0, vertical ? 1080 : 0, vertical ? 0 : 1450, vertical ? 480 : 0)
    g.addColorStop(0, '#000812f8')
    g.addColorStop(1, '#00091300')
    c.fillStyle = g
    c.fillRect(0, 0, W, H)
  })
}
export function cursor(c: Ctx, x: number, y: number, press: number) {
  local(c, 1, () => {
    c.translate(x, y)
    if (press > 0)
      local(c, 1 - press, () => {
        c.strokeStyle = '#e8fdff'
        c.lineWidth = 4
        c.beginPath()
        c.arc(0, 0, 9 + press * 125, 0, tau)
        c.stroke()
      })
    const k = 1 - 0.18 * Math.sin(pi * press)
    c.scale(k, k)
    c.shadowColor = '#0009'
    c.shadowBlur = 8
    c.fillStyle = '#fff'
    c.strokeStyle = '#152030'
    c.lineWidth = 3.5
    const a = new Path2D('M0 0 L6 49 L18 36 L29 56 L39 51 L28 31 L46 29 Z')
    c.fill(a)
    c.stroke(a)
  })
}
// Schematic is illustrative. Blade count and rotation follow the product's model.
export function wheel(c: Ctx, x: number, y: number, r: number, time: number, col = blue) {
  local(c, 1, () => {
    c.translate(x, y)
    c.rotate(time)
    for (const rr of [0.125, 0.22, 0.85, 0.96, 1]) {
      c.beginPath()
      c.arc(0, 0, r * rr, 0, tau)
      c.strokeStyle = col + (rr === 0.96 ? 'c0' : '60')
      c.lineWidth = 1.5
      c.stroke()
    }
    for (let i = 0; i < 10; i++) {
      c.rotate(tau / 10)
      c.beginPath()
      c.moveTo(0, r * 0.22)
      c.bezierCurveTo(0.45 * r, 0.3 * r, 0.57 * r, 0.31 * r, 0.72 * r, 0.64 * r)
      c.lineTo(0.69 * r, 0.67 * r)
      c.bezierCurveTo(0.48 * r, 0.36 * r, 0.39 * r, 0.35 * r, -0.06 * r, 0.21 * r)
      c.strokeStyle = col
      c.lineWidth = 2
      c.stroke()
      c.fillStyle = col + '32'
      c.fill()
    }
    for (let i = 0; i < 120; i++) {
      c.rotate(tau / 120)
      line(c, 0, 1.08 * r, 0, r * (i % 10 === 0 ? 1.14 : 1.1), col + 'a0', 1)
    }
  })
}
