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
  wash,
  cursor,
  aura,
  bead,
  mint,
  blue,
  amber,
  white,
  red,
  light,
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
import proof from '../src/launch/proof.json'

type Box = { x: number; y: number; width: number; height: number }
function lower(c: Ctx, t: number, from: number, to: number, tag: string, headline: string, tone = mint) {
  const q = gate(t, from, to, 0.38)
  local(c, q, () => {
    wash(c, true, 0.92)
    c.translate(0, 30 - 30 * q)
    code(c, tag, 106, 783, tone)
    label(c, headline, 102, 862, 63)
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
        aura(c, x, y, 215, '#020a11', 0.97)
        label(c, words[i], x, y, 43, white, right ? 'left' : 'right')
        code(c, '0' + (i + 1), x, y - 52, mint, right ? 'left' : 'right', 21)
      })
    })
  })
  local(c, gate(t, 119, 125, 0.8), () => {
    code(c, 'THE NETWORK HYPOTHESIS', 960, 112, mint, 'center')
    label(c, 'Better feedback brings better offers.', 960, 218, 76, white, 'center')
  })
}
function market(c: Ctx, t: number) {
  wash(c, false, 0.52)
  code(c, 'GERMANY     /     ILLUSTRATIVE MODEL', 112, 129, blue, 'left', 25)
  label(c, '€12,000 per plant per year.', 107, 235, 77)
  const numbers = ['€249m', '€19.4m', '€360k']
  const terms = [
    '20,766 manufacturers · 50+ staff',
    '10% of 16,175 mid-sized firms',
    '30 plants · year three target',
  ]
  const rows = ['TAM', 'SAM', 'SOM']
  for (let i = 0; i < 3; i++) {
    const q = s([130.25, 133.6, 135.95][i], [131.1, 134.55, 136.82][i], t)
    const y = 390 + i * 153
    local(c, q, () => {
      const color = i === 2 ? mint : white
      c.translate(0, (1 - q) * 23)
      code(c, rows[i], 116, y, blue, 'left', 25)
      label(c, numbers[i], 228, y, 69, color)
      label(c, terms[i], 519, y, 34, white)
      line(c, 114, y + 74, 1080, y + 74, '#9cc8ff48')
    })
  }
  code(c, 'ASSUMPTION    /    ONE PLANT PER BUSINESS', 115, 864, mint, 'left', 22)
  label(c, 'Destatis, 2025   ·   Pricing and adoption are assumptions.', 114, 923, 27, light)
}
function logo(c: Ctx, t: number) {
  c.fillStyle = '#010305'
  c.fillRect(0, 0, W, H)
  local(c, s(147, 147.27, t), () => {
    c.translate(960, 540)
    const k = 1 + 0.03 * s(147, 150, t)
    c.scale(k, k)
    label(c, 'Walter', 65, 0, 133, white, 'center', 630)
    c.translate(-302, -56)
    c.scale(3.12, 3.12)
    c.fillStyle = mint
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
  const [home, ready, processing, ran, decision, draft, earth, harbour, notice] = await Promise.all(
    [
      'home.png',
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
  const planes = createPlanes(renderer, home, decision, harbour, pump.canvas)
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
      c.fillStyle = '#020a19bb'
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
  const broll = [9, 30, 65, 69, 100, 125, 141, 142.5, 144, 145.5]
  return async (n: number) => {
    const t = n / 24
    c.fillStyle = '#030813'
    c.fillRect(0, 0, W, H)
    if (t < 4.13) {
      show(home)
      mouse(layout.action, t, 4)
    } else if (t < 9) {
      planes(c, (t - 4.13) / 4.87)
      if (t < 4.4) mouse(layout.action, t, 4)
    } else if (t >= 13 && t < 18) {
      shot('port', (t - 13) / 5)
      lower(c, t, 13, 18, 'ACME ROUTES    /    ILLUSTRATION', 'Two suppliers share one port.')
    } else if (t >= 18 && t < 25) {
      shot('pump', (t - 18) / 7)
      lower(
        c,
        t,
        18.1,
        24.91,
        proof.part.products.map((p) => p.slice(3)).join('    /    '),
        'One impeller. Three pumps.',
      )
    } else if (t >= 25 && t < 30) {
      shot('line', (t - 25) / 5)
      lower(c, t, 25, 30, 'WHAT IF    /    WRONG REVISION', 'Assembly could stop.', t < 28.1 ? amber : red)
    } else if (t >= 35 && t < 39) {
      if (t < 36.12) {
        show(ready)
        mouse(layout.run, t, 35.98)
      } else if (t < 36.76) {
        show(processing)
        mouse(layout.run, t, 35.98)
      } else focus(ran, layout.ran, s(36.76, 37.28, t), 'RECORDED OFFLINE RUN   /   TIME COMPRESSED')
    } else if ((t >= 39 && t < 65) || (t >= 74 && t < 82) || (t >= 105 && t < 112)) {
      cases(c, t)
    } else if (t >= 82 && t < 87) {
      shot('return', (t - 82) / 5)
      lower(
        c,
        t,
        82,
        86.8,
        'CONDITIONAL ASSEMBLY    /    RELEASE REQUIRED',
        'Compare the same revision first.',
      )
    } else if (t >= 87 && t < 91) planes(c, 1 - (t - 87) / 4, true)
    else if (t >= 91 && t < 100) {
      const q = s(92.2, 93.08, t) * (1 - s(94.7, 95.47, t))
      if (t < 96.72) {
        focus(decision, layout.decision, q, 'BUYER DECISION    /    ACME')
        mouse(layout.review, t, 96.6)
      } else focus(draft, layout.draft, s(96.72, 97.33, t), 'DRAFT    /    APPROVAL REQUIRED')
    } else if ((t >= 112 && t < 125) || (t >= 130 && t < 141)) {
      renderer.setClearColor(0x000000, 1)
      orbit.draw(t)
      c.drawImage(renderer.domElement, 0, 0)
      if (t < 125) loop(c, t)
      else market(c, t)
    } else if (t >= 147) logo(c, t)
    else {
      const start = broll.filter((x) => x <= t).at(-1)!
      const frame = await picture(
        'stills/' + start * 24 + '/' + String(n - start * 24 + 1).padStart(3, '0') + '.jpg',
      )
      show(frame)
      if (t < 13) lower(c, t, 9.3, 13, 'INDUSTRIAL ILLUSTRATION', 'Follow the impeller.')
      if (t >= 30 && t < 35)
        lower(
          c,
          t,
          30,
          35,
          'ACME INTERVIEW    /    ILLUSTRATIVE FOOTAGE',
          '“That hunt eats a day I never have.”',
          white,
        )
      if (t >= 65 && t < 69)
        lower(
          c,
          t,
          65,
          69,
          'ILLUSTRATIVE FOOTAGE    /    ' + proof.sharedPort,
          'Both routes leave from Yantian.',
          amber,
        )
      if (t >= 69 && t < 74)
        lower(
          c,
          t,
          69,
          74,
          'QUALITY INTERVIEW    /    ILLUSTRATIVE FOOTAGE',
          'One missing confirmation.',
          white,
        )
      if (t >= 100 && t < 105)
        lower(c, t, 100, 105, 'SECOND SUPPLIER    /    ILLUSTRATIVE FOOTAGE', 'What can Guangzhou fix?')
      if (t >= 125 && t < 130)
        lower(c, t, 125, 130, 'BUSINESS MODEL    /    PROPOSED', 'Manufacturers pay per plant.')
    }
    return c.canvas
  }
}
