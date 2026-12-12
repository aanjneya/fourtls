import { type Ctx, local, s, mix, gate, mint, amber, aura, line, cursor, picture, sheet } from '../ink'
import { createApp as recordedRun } from '../v7/app'

function aperture(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.clip()
  c.imageSmoothingQuality = 'high'
}

// Track from the actual finding to the purchase order. The focus is a
// translucent marker over the original text. The linked documents stay visible.
function finding(c: Ctx, t: number, nav: HTMLImageElement, guard: HTMLImageElement) {
  const progress = s(-1.6, 6, t)
  const z = 0.563 + 0.064 * progress
  aura(c, 960, 485, 1040, '#677f79', 0.15)
  c.translate(980 - 46 * progress, 505 - 13 * progress + 42 * (1 - s(0, 0.64, t)))
  c.scale(z, z)
  c.rotate(0.006 - 0.012 * progress)
  c.translate(-1335, -615)
  aperture(c, 0, 0, 2670, 1230, 55)
  c.fillStyle = '#f4f5f9'
  c.fillRect(0, 0, 2670, 1230)
  c.drawImage(nav, 0, 0, 2670, 235, 0, 0, 2670, 235)
  c.drawImage(guard, 990, 748, 2466, 861, 102, 259, 2466, 861)
  // Round the lower edge of the focused panel, keeping the adjacent
  // sidebar and the next agent outside the crop.
  local(c, 1, () => {
    aperture(c, 149, 1039, 2372, 102, 42)
    c.fillStyle = '#fff'
    c.fillRect(149, 1066, 2372, 75)
  })
  const show = (a: number, b: number, x: number, w: number, color: string) => {
    const q = s(a, b, t)
    local(c, q, () => {
      c.globalCompositeOperation = 'multiply'
      c.fillStyle = color
      c.fillRect(x, 822, w * q, 67)
    })
  }
  show(0.57, 1.34, 1055, 272, '#ffe0b7')
  show(2.12, 3, 1330, 398, '#b3f0d7')
  local(c, s(2.64, 3.54, t), () => {
    const k = s(2.64, 4, t)
    line(c, 215, 1043, 215 + 1724 * k, 1043, '#3b9e81', 4)
    aura(c, 215 + 1724 * k, 1043, 51, mint, 0.61)
  })
}

export async function createApp() {
  const [nav, guard, run] = await Promise.all([picture('osnav.png'), picture('osguard.png'), recordedRun()])
  const plate = sheet()
  // Isolate the recorded result and its status from the old player navigation.
  const draw = plate.drawImage.bind(plate)
  plate.drawImage = ((image: CanvasImageSource, ...args: number[]) => {
    if (args.length === 8 && args[0] === 577 && args[1] === 38 && args[2] === 773) return
    Reflect.apply(draw, plate, [image, ...args])
  }) as Ctx['drawImage']
  return (c: Ctx, t: number) => {
    const take = s(4.19, 4.92, t)
    if (take < 1) local(c, 1, () => finding(c, t, nav, guard))
    if (take <= 0) return
    // A single downward scan reveals the recorded backend result and then
    // the original unsent reply. Keep the two sources visually distinct.
    plate.fillStyle = '#000'
    plate.fillRect(0, 0, 1920, 1080)
    local(plate, 1, () => run(plate, t < 5.12 ? mix(4.84, 5.12, (t - 4.19) / 0.93) : t))
    const y = mix(-90, 1160, take)
    local(c, 1, () => {
      c.beginPath()
      c.rect(0, 0, 1920, y)
      c.clip()
      c.drawImage(plate.canvas, 0, 0)
    })
    local(c, gate(take, 0, 1, 0.17), () => {
      const fade = c.createLinearGradient(0, y - 76, 0, y + 62)
      fade.addColorStop(0, '#12251e00')
      fade.addColorStop(0.55, '#1d342bef')
      fade.addColorStop(1, '#12251e00')
      c.fillStyle = fade
      c.fillRect(0, y - 76, 1920, 138)
      line(c, 0, y, 1920, y, mint, 2)
    })
  }
}

// The 14-day test is selected first. Delay revealing its outcome until
// the following stock trace actually reaches the end of day fourteen.
export async function finalUI() {
  const [hold, week, fortnight] = await Promise.all([
    picture('oshold.png'),
    picture('osseven.png'),
    picture('osfourteen.png'),
  ])
  return {
    // The final cut stops at the client's decision. The request remains unsent.
    request(c: Ctx, t: number) {
      aura(c, 970, 510, 1110, '#506968', 0.19)
      // Let the two revision labels leave the outgoing shot before the
      // verdict appears. The two native UI crops show the real rule and
      // its consequence. The independent 60% tier is off the screen.
      const emerge = s(0.354, 0.589, t)
      c.globalAlpha *= emerge * (1 - s(2.411, 2.613, t))
      const z = 1.907 + 0.123 * s(-1, 4, t)
      c.translate(980 - 12 * t, 499 + 24 * (1 - emerge))
      c.scale(z, z)
      c.translate(-1399, -512)
      aperture(c, 989, 354, 822, 319, 21)
      c.drawImage(hold, 1978, 708, 1644, 438, 989, 354, 822, 219)
      c.drawImage(hold, 1978, 1346, 1644, 200, 989, 573, 822, 100)
      const k = s(0.64, 1.51, t)
      line(c, 1019, 492, 1019 + 370 * k, 492, '#389e7c', 2.4)
      aura(c, 1019 + 370 * k, 492, 23, mint, 0.47)
      local(c, s(1.47, 1.74, t), () => {
        const x = 1628 + 153 * s(1.44, 2.12, t)
        line(c, 1628, 609, x, 609, '#389e7c', 1.8)
        aura(c, x, 609, 17, mint, 0.4)
      })
    },
    test(c: Ctx, t: number) {
      const push = s(-2, 9, t)
      aura(c, 960, 480, 1050, '#628678', 0.14)
      c.translate(976 - 37 * push, 505 - 15 * push)
      const z = 0.95 + 0.128 * push
      c.scale(z, z)
      c.translate(-960, -500)
      aperture(c, 151, 108, 1618, 784, 35)
      c.fillStyle = '#fff'
      c.fillRect(151, 108, 1618, 784)
      const crop = (
        im: HTMLImageElement,
        x: number,
        y: number,
        w: number,
        h: number,
        dx: number,
        dy: number,
        k = 1,
      ) => {
        c.drawImage(im, 2 * x, 2 * y, 2 * w, 2 * h, dx, dy, w * k, h * k)
      }
      crop(week, 38, 0, 1512, 95, 158, 108, 1.055)
      crop(week, 151, 353, 1618, 371, 151, 207)
      c.fillStyle = '#f6f7fa'
      c.fillRect(151, 595, 1618, 297)
      const day = s(4.54, 4.7, t)
      // These two crops come from the same control in its 14d and 7d states.
      crop(fortnight, 951, 798, 205, 69, 1171, 680, 1.9)
      local(c, day, () => crop(week, 951, 798, 205, 69, 1171, 680, 1.9))
      crop(week, 122, 774, 515, 32, 237, 639, 1.49)
      const slide = s(4.19, 4.91, t)
      const scale = mix(2.16, 1.6, slide)
      crop(week, 122, 853, 396, 36, 263 - 16 * scale, mix(715, 773, slide), scale)
      local(c, s(4.55, 4.99, t), () => {
        crop(week, 122, 806, 490, 47, 237, 698, 1.6)
        const k = s(4.81, 5.75, t)
        line(c, 263, 760, 263 + 524 * k, 760, '#389e7c', 3)
        aura(c, 263 + 524 * k, 760, 29, mint, 0.57)
      })
      // Both routes converge at the port on the application diagram.
      for (const dir of [-1, 1]) {
        const u = s(0.38, 2.38, t)
        const x = 661 + 181 * u,
          y = 391 + dir * 75 * (1 - u * u * (3 - 2 * u))
        aura(c, x, y, 27, amber, Math.sin(Math.PI * u) * 0.85)
      }
      const q = s(2.8, 4.48, t)
      local(c, gate(t, 2.27, 5.51, 0.59), () => {
        cursor(c, 1382 - 116 * q, 661 + 86 * q + 26 * Math.sin(q * Math.PI), s(4.48, 4.86, t))
      })
    },
  }
}
