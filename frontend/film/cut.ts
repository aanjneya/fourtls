import { drawMarket } from './market'
import { drawForecast } from './forecast'
import { drawSignals } from './signals'
import { workbench } from './workbench'
import * as T from 'three'
import { createPhysical, type PhysicalShot } from '../src/launch/physical'
import { createPlanes } from './planes'
import { createCases } from './cases'
import { createOrbit } from './orbit'
import {
  sheet,
  picture,
  local,
  label,
  cursor,
  aura,
  bead,
  mint,
  amber,
  white,
  line,
  code,
  s,
  mix,
  gate,
  tau,
  W,
  H,
  type Ctx,
} from './ink'

type Box = { x: number; y: number; width: number; height: number }

// A physical annotation stays on the subject and disappears before the cut.
function trace(
  c: Ctx,
  t: number,
  start: number,
  end: number,
  x: number,
  y: number,
  title: string,
  id: string,
  tone: string = mint,
) {
  const q = s(start, start + 0.55, t)
  local(c, gate(t, start, end, 0.39), () => {
    const shade = c.createRadialGradient(x + 275, y - 56, 60, x + 275, y - 56, 690)
    shade.addColorStop(0, '#000000fc')
    shade.addColorStop(0.42, '#000000e8')
    shade.addColorStop(1, '#00000000')
    local(c, 1, () => {
      c.translate(0, (y - 56) * 0.47)
      c.scale(1, 0.53)
      c.fillStyle = shade
      c.fillRect(0, y - 751, W, 1390)
    })
    local(c, q, () => {
      c.translate(0, 22 * (1 - q))
      label(c, title, x, y - 94, 59, white)
      line(c, x, y - 38, x + 70 * q, y - 38, tone, 3.8)
      code(c, id, x + 92, y - 38, tone, 'left', 25)
    })
  })
}
function loop(c: Ctx, t: number) {
  const show = gate(t, 112.3, 119.35, 0.86)
  local(c, show, () => {
    const words = ['Confirmed receipts', 'Richer profiles', 'Better decisions', 'Supplier replies']
    const pos = [
      [492, 249],
      [1428, 249],
      [1428, 823],
      [492, 823],
    ]
    const p = s(112.6, 118.85, t)
    local(c, 0.58, () => {
      c.lineWidth = 2
      c.strokeStyle = mint
      c.beginPath()
      c.ellipse(960, 540, 584, 400, 0, -Math.PI * 0.78, -Math.PI * 0.78 + tau * p)
      c.stroke()
    })
    const phase = -Math.PI * 0.78 + tau * p,
      x = 960 + 584 * Math.cos(phase),
      y = 540 + 400 * Math.sin(phase)
    bead(c, x, y, 6, white)
    aura(c, x, y, 38, mint, 0.8)
    pos.forEach(([x, y], i) => {
      local(c, s(112.5 + i * 1.27, 113.1 + i * 1.27, t), () => {
        const right = x > 960
        aura(c, x, y, 215, '#000000', 0.97)
        label(c, words[i], x, y, 43, white, right ? 'left' : 'right')
        code(c, '0' + (i + 1), x, y - 52, mint, right ? 'left' : 'right', 21)
      })
    })
  })
  local(c, gate(t, 119, 125, 0.8), () => {
    code(c, 'NETWORK HYPOTHESIS', 960, 112, mint, 'center')
    label(c, 'Clearer requests. Better offers.', 960, 207, 61, white, 'center')
  })
}
function logo(c: Ctx, t: number) {
  c.fillStyle = '#000000'
  c.fillRect(0, 0, W, H)
  local(c, s(147, 147.27, t), () => {
    c.translate(960, 540)
    const k = 1 + 0.03 * s(147, 150, t)
    c.scale(k, k)
    label(c, 'Walter', 65, 0, 133, white, 'center', 600)
    c.translate(-302, -56)
    c.scale(3.12, 3.12)
    c.fillStyle = white
    c.fill(
      new Path2D(
        'M1 6a2 2 0 0 1 2-2h6l6 19 5-15a5 5 0 0 1 5-4h3l-9 26a4 4 0 0 1-4 3h-4z M22 25l4-12 3 10 5-17a3 3 0 0 1 3-2h5l-9 26a4 4 0 0 1-4 3h-4z',
      ),
    )
  })
}

export async function build() {
  const c = sheet()
  const renderer = new T.WebGLRenderer({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  })
  renderer.setSize(W, H, false)
  const [ready, processing, ran, decision, draft, earth, harbour, notice] = await Promise.all(
    [
      'ready.png',
      'process.png',
      'ran.png',
      'decision.png',
      'draft.png',
      'earth.jpg',
      'stills/216/001.jpg',
      'notice.png',
    ].map(picture),
  )
  const layout = await (await fetch('/__frames/layout.json')).json()
  const physical = createPhysical(renderer),
    cases = createCases(renderer, notice),
    orbit = createOrbit(renderer, earth)
  const pump = sheet()
  renderer.setClearColor(0x000000, 1)
  physical.draw('return', 1)
  pump.drawImage(renderer.domElement, 0, 0)
  const ui = await workbench()
  const planes = createPlanes(renderer, ui.images.osfindings, decision, harbour, pump.canvas)
  const shot = (name: PhysicalShot, q: number) => {
    renderer.setClearColor(0x000000, 1)
    physical.draw(name, q)
    c.drawImage(renderer.domElement, 0, 0)
  }
  const show = (a: HTMLImageElement, zoom = 1, x = 960, y = 540) => {
    c.drawImage(a, x * (1 - zoom), y * (1 - zoom), 1920 * zoom, 1080 * zoom)
  }
  const mouse = (box: Box, t: number, at: number) => {
    const q = s(at - 1.6, at - 0.14, t)
    const x = mix(1040, box.x + 0.74 * box.width, q),
      y = mix(897, box.y + box.height * 0.52, q) - 145 * Math.sin(q * Math.PI)
    local(c, gate(t, at - 1.79, at + 0.39, 0.26), () => cursor(c, x, y, s(at, at + 0.37, t)))
  }
  // Rack focus onto the actual UI sheet, preserving the text on each edge.
  const focus = (a: HTMLImageElement, b: Box, q: number, tag: string) => {
    show(a)
    if (q <= 0) return
    local(c, q, () => {
      c.filter = 'blur(16px)'
      c.drawImage(a, -25, -14, W + 50, H + 28)
      c.filter = 'none'
      c.fillStyle = '#000000bb'
      c.fillRect(0, 0, W, H)
    })
    local(c, 1, () => {
      const w = b.width * (1 + 0.33 * q),
        h = b.height * (1 + 0.33 * q)
      const x = mix(b.x, (W - w) / 2, q),
        y = mix(b.y, (H - h) / 2 + 12, q)
      c.beginPath()
      c.roundRect(x, y, w, h, 30 * (1 + 0.33 * q))
      c.clip()
      c.drawImage(a, b.x, b.y, b.width, b.height, x, y, w, h)
    })
    local(c, s(0.55, 1, q), () => code(c, tag, 960, 79, mint, 'center', 26))
  }
  // Start in the product timeline and in the conformed stock bin, respectively.
  const broll = [
    [9, 9],
    [30, 30],
    [104, 65],
    [158, 69],
    [222, 100],
    [261, 125],
    [289, 141],
    [290.5, 142.5],
    [292, 144],
    [293.5, 145.5],
  ]
  const stock = async (n: number) => {
    const [start, asset] = broll.filter(([start]) => start * 24 <= n).at(-1)!
    show(await picture('stills/' + asset * 24 + '/' + String(n - start * 24 + 1).padStart(3, '0') + '.jpg'))
  }
  return async (n: number) => {
    const t = n / 24
    c.fillStyle = '#000000'
    c.fillRect(0, 0, W, H)

    if (t < 4.13) await ui.render(c, t)
    else if (t < 9) {
      planes(c, (t - 4.13) / 4.87)
      if (t < 4.4) mouse({ x: 286, y: 740, width: 164, height: 83 }, t, 4)
    } else if (t < 13) {
      await stock(n)
      trace(c, t, 9.27, 12.95, 150, 802, 'The impeller’s journey', 'ILLUSTRATIVE PORT FOOTAGE')
    } else if (t < 18) {
      shot('port', (t - 13) / 5)
      trace(c, t, 13.23, 17.92, 123, 798, 'Yantian', 'BOTH SUPPLIERS   /   CNYTN')
    } else if (t < 25) {
      shot('pump', (t - 18) / 7)
      trace(c, t, 18.64, 24.87, 126, 848, 'One impeller, three pumps', 'ECP-12   /   ECP-48   /   ECP-HV')
    } else if (t < 30) {
      shot('line', (t - 25) / 5)
      trace(c, t, 25.12, 29.88, 110, 811, 'Assembly at risk', 'WRONG REVISION   /   WHAT IF', amber)
    } else if (t < 35) {
      await stock(n)
      trace(
        c,
        t,
        30.23,
        34.9,
        138,
        805,
        'A day gathering evidence',
        'ACME PURCHASING INTERVIEW    /    ILLUSTRATION',
      )
    } else if (t < 39.47) {
      if (t < 36.12) {
        show(ready)
        mouse(layout.run, t, 35.98)
      } else if (t < 36.91) {
        show(processing)
        mouse(layout.run, t, 35.98)
      } else focus(ran, layout.ran, s(36.91, 37.46, t), 'RECORDED OFFLINE RUN   /   TIME COMPRESSED')
    } else if (t < 43.65) {
      cases(c, 39.17 + 1.31 * (t - 39.47))
    } else if (t < 48) {
      await ui.render(c, t)
    } else if (t < 88) {
      drawSignals(c, t - 48)
    } else if (t < 104) {
      await ui.render(c, t)
    } else if (t < 108) {
      await stock(n)
    } else if (t < 126) {
      await ui.render(c, t)
    } else if (t < 139.58) {
      drawForecast(c, ((t - 126) * 16) / 13.58)
    } else if (t < 158) {
      await ui.render(c, t)
    } else if (t < 163) {
      await stock(n)
      local(c, gate(t, 158, 163, 0.45), () => {
        const shade = c.createLinearGradient(0, 0, 1310, 0)
        shade.addColorStop(0, '#000000fa')
        shade.addColorStop(0.52, '#000000e5')
        shade.addColorStop(1, '#00000000')
        c.fillStyle = shade
        c.fillRect(0, 0, W, H)
        c.translate(123, 355)
        code(c, '12 DEC 2026     /     RECEIVING', 0, 0, mint, 'left', 27)
        ;['20,000 cartons received', '42,000 rotors released'].forEach((txt, i) => {
          const y = 114 + 126 * i,
            q = s(158.27 + i * 0.91, 158.89 + i * 0.91, t)
          local(c, q, () => {
            c.translate(15 * (1 - q), 0)
            c.beginPath()
            c.arc(24, y, 23, -Math.PI / 2, Math.PI * (q * 2 - 0.5))
            c.lineWidth = 3
            c.strokeStyle = mint
            c.stroke()
            line(c, 14, y, 22, y + 8, mint, 4)
            line(c, 22, y + 8, 35, y - 8, mint, 4)
            label(c, txt, 84, y, 52, white)
          })
        })
        local(c, s(160.25, 160.76, t), () => label(c, '500 rotors inspected', 87, 320, 36, mint))
      })
    } else if (t < 166.2) {
      await ui.render(c, t)
    } else if (t < 173) {
      cases(c, 52.61 + (t - 166.2) * 0.672)
    } else if (t < 194) {
      await ui.render(c, t)
    } else if (t < 202) {
      cases(c, t - 120)
    } else if (t < 207) {
      shot('return', (t - 202) / 5)
      trace(c, t, 202.04, 206.93, 110, 824, 'Recheck the drawing', 'NEW ORDERS    /    REVISION C')
    } else if (t < 211) planes(c, 1 - (t - 207) / 4, true)
    else if (t < 222) {
      const q = s(211.8, 212.66, t) * (1 - s(215.03, 215.76, t))
      if (t < 217.1) {
        focus(decision, layout.decision, q, 'BUYER DECISION   /   ACME')
        mouse(layout.review, t, 217)
      } else focus(draft, layout.draft, s(217.1, 217.67, t), 'DRAFT   /   APPROVAL REQUIRED')
    } else if (t < 227) await stock(n)
    else if (t < 251) await ui.render(c, t)
    else if (t < 261) {
      renderer.setClearColor(0x000000, 1)
      const phase = 112 + (t - 251) * 1.3
      orbit.draw(phase)
      c.drawImage(renderer.domElement, 0, 0)
      loop(c, phase)
    } else if (t < 266) {
      await stock(n)
      local(c, gate(t, 261, 265.98, 0.43), () => {
        const shade = c.createLinearGradient(0, 0, 1310, 0)
        shade.addColorStop(0, '#000000fc')
        shade.addColorStop(0.48, '#000000db')
        shade.addColorStop(1, '#00000000')
        c.fillStyle = shade
        c.fillRect(0, 0, W, H)
        c.translate(130, 347 - 20 * s(261, 261.72, t))
        code(c, 'PROPOSED PILOT    /    MOTOR PLANTS', 0, 0, amber, 'left', 26)
        label(c, 'Can one plant save', -4, 120, 77, white, 'left', 540)
        label(c, '20 buyer hours a month?', -4, 207, 77, white, 'left', 540)
        local(c, s(262, 262.55, t), () =>
          label(c, 'About €1,000 in staff time at €49.50 an hour', 0, 312, 36, white),
        )
      })
    } else if (t < 289) drawMarket(c, t - 266)
    else if (t < 295) await stock(n)
    else logo(c, t - 148)
    return c.canvas
  }
}
