import * as T from 'three'
import proof from '../src/launch/proof.json'
import {
  sheet,
  local,
  label,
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
  wheel,
  tau,
  type Ctx,
} from './ink'

const { letter, order, part, suppliers, portal, change } = proof
const names = suppliers.map((v) => v.name.split(' ')[0])
const sku = part.id
const cash = (v: number) => order.currency + ' ' + v.toFixed(2)
const count = (n: number) => n.toLocaleString('en-US')

function file(c: Ctx, x: number, y: number, width: number, height: number, tone: string = blue) {
  const g = c.createLinearGradient(x, y, x + width, y + height)
  g.addColorStop(0, '#1d415be9')
  g.addColorStop(0.7, '#0c2032ee')
  g.addColorStop(1, '#0c1b2ce1')
  c.beginPath()
  c.roundRect(x, y, width, height, 22)
  c.fillStyle = g
  c.fill()
  c.lineWidth = 2
  c.strokeStyle = tone + '9c'
  c.stroke()
  line(c, x + 35, y + 100, x + width - 35, y + 100, tone + '60')
}

function material(c: Ctx, x: number, y: number, r: number, t: number, accent: string) {
  aura(c, x, y, 1.35 * r, '#0e577b', 0.4)
  for (let i = 12; i > 0; i--) local(c, 0.11, () => wheel(c, x + i * 2, y - i * 2.7, r, -t * 0.33, accent))
  wheel(c, x, y, r, -t * 0.33, accent)
}

function writeCase(c: Ctx, n: number, t: number, notice: HTMLImageElement) {
  const at = (a: number, b: number) => s(a, b, t)
  const arrive = (a: number, action: () => void) => {
    const q = at(a, a + 0.6)
    local(c, q, () => {
      c.translate(0, 35 - 35 * q)
      action()
    })
  }
  c.clearRect(0, 0, 1600, 790)
  if (n === 0) {
    // One source arrives. Its order line survives the transition into the ledger.
    // Only the relevant rows. Keep personal contact and signature outside the crop.
    const pull = at(0.4, 2.1)
    local(c, 1, () => {
      c.translate(405, 393)
      c.rotate(-0.08 + 0.085 * pull)
      const scale = 1.03 - 0.07 * pull
      c.scale(scale, scale)
      for (let i = 3; i > 0; i--) {
        local(c, 0.67, () => {
          c.rotate(-0.046 * i)
          c.fillStyle = '#8495a5'
          c.fillRect(-373, -265, 746, 540)
        })
      }
      c.fillStyle = '#eef4f7'
      c.fillRect(-373, -265, 746, 540)
      const k = notice.width / 620
      c.drawImage(notice, 47 * k, 43 * k, 528 * k, 210 * k, -356, -245, 712, 283)
      const mark = at(1.63, 2.46)
      c.fillStyle = '#ffc12076'
      c.fillRect(-343, -121, 675 * mark, 26)
      const zoom = at(1.7, 2.62)
      local(c, zoom, () => {
        code(c, sku + '    /    IMPELLER', -324, 108, '#1b5965', 'left', 26)
        label(c, cash(order.before) + '  →  ' + cash(letter.requested), -326, 186, 54, '#072336')
      })
    })
    arrive(0.38, () => {
      code(c, 'ACME    /    ' + sku, 875, 210, mint)
      label(c, 'Supplier notice', 870, 305, 74)
      label(c, 'Held back from the first ' + proof.baseline.files + ' files', 873, 390, 35, light)
    })
    const q = at(2.45, 3.8)
    line(c, 875, 477, 875 + 640 * q, 477, mint, 3)
    aura(c, 875 + 640 * q, 477, 65, mint, 0.7 * Math.sin(Math.PI * q))
    arrive(3.35, () => label(c, '+' + letter.increase + '%   ·   requested from 1 Jan', 875, 565, 45, amber))
    arrive(4.55, () => code(c, 'REPLY DUE   /   18 DEC 2026', 876, 672, light))
  }
  if (n === 1) {
    file(c, 92, 95, 1416, 595, mint)
    code(c, 'PO ' + order.number + '    /    LINE 0' + order.line, 150, 151, mint)
    code(c, sku, 1444, 151, light, 'right')
    label(c, count(order.quantity) + ' impellers', 148, 292, 74)
    const q = at(1.05, 2.1)
    for (let i = 0; i < 2; i++) {
      const x = 150 + i * 664
      label(c, i ? 'Requested price' : 'Existing order', x, 405, 36, light)
      label(c, cash(i ? letter.requested : order.after), x - 2, 497, 85, i ? amber : white)
      line(c, x, 573, x + (i ? 571 : 539) * q, 573, i ? amber : mint, 6)
    }
    arrive(2.9, () => code(c, 'ORDER UNCHANGED', 151, 632, mint))
    arrive(3.1, () =>
      code(
        c,
        '+CNY ' + count(Math.round((letter.requested - order.after) * order.quantity)) + ' IF APPLIED',
        814,
        632,
        amber,
      ),
    )
  }
  if (n === 2) {
    material(c, 395, 387, 279, t, blue)
    code(c, 'PPS GF40    /    ' + sku, 385, 748, mint, 'center')
    code(c, 'LETTER    /    COST DRIVERS', 868, 103, blue)
    label(c, 'Aluminium + energy', 865, 191, 67)
    line(c, 868, 272, 1512, 272, '#bdeeff70', 2)
    arrive(1.4, () => {
      label(c, 'For a plastic part?', 865, 357, 65, amber)
    })
    arrive(2.88, () => {
      code(c, 'DRAFT    /    BUYER APPROVAL REQUIRED', 868, 503, mint, 'left', 23)
      label(c, '“Please share a cost breakdown', 866, 577, 41)
      label(c, 'for this item and the signed', 866, 630, 41)
      label(c, 'basis for any change.”', 866, 683, 41)
    })
  }
  if (n === 3) {
    label(c, 'Who could deliver sooner?', 100, 107, 78)
    code(c, 'ORDER LINES COMPLETED ON TIME', 104, 244, blue)
    code(c, 'REFERENCE LEAD TIME', 1495, 244, blue, 'right')
    suppliers.forEach((sup, i) => {
      const y = 347 + i * 175
      const color = i === 0 ? light : mint
      label(c, names[i], 100, y, 52, white)
      label(
        c,
        Math.round((sup.onTime * sup.matched) / 100) + ' of ' + sup.matched + ' matched lines',
        105,
        y + 64,
        30,
        light,
      )
      line(c, 529, y + 28, 1029, y + 28, '#ccf3ff26', 16)
      line(c, 529, y + 28, 529 + 5 * sup.onTime * at(0.27 + i * 0.32, 1.84 + i * 0.44), y + 28, color, 16)
      label(c, sup.onTime + '%', 1097, y + 24, 46, color)
      arrive(1.9 + i * 0.4, () => label(c, sup.leadDays + ' days', 1494, y + 24, 51, white, 'right'))
    })
    line(c, 100, 647, 1495, 647, '#a8e8ff40')
    arrive(3.6, () => label(c, 'Private to Acme     /     Historical terms only', 104, 715, 37, amber))
  }
  if (n === 4) {
    material(c, 430, 393, 310, t, at(2, 3) > 0.5 ? amber : blue)
    code(c, 'PR-IM-0312     /     2027 QUOTE', 900, 88, blue)
    label(c, names[1], 896, 192, 72, white)
    label(c, 'Rev. ' + portal.quoted, 895, 339, 124, amber)
    arrive(2.35, () => {
      line(c, 902, 462, 1510, 462, '#c7e4ff88')
      code(c, change.id + '    /    NEW ORDERS', 901, 528, mint)
      label(c, 'Rev. ' + change.required, 896, 635, 119, mint)
      label(c, 'from 14 Dec 2026', 900, 743, 40, white)
    })
  }
  if (n === 5) {
    code(c, 'SUPPLIER VIEW    /    ILLUSTRATIVE', 83, 113, mint)
    label(c, 'What would make', 78, 237, 80)
    label(c, 'this bid comparable?', 78, 333, 80)
    arrive(0.44, () => {
      label(c, 'Quote revision C.', 84, 502, 53, white)
      label(c, 'Confirm cost and capacity.', 84, 579, 51, white)
    })
    arrive(2.6, () => label(c, 'Peer benchmark withheld  ·  only one peer', 85, 685, 33, light))
    for (let i = 0; i < 2; i++)
      local(c, 1, () => {
        const q = at(0.62, 2.52)
        c.translate(i ? 1120 + 55 * q : 1098, 128 + i * 25)
        c.rotate(i ? 0.095 * q : -0.07)
        if (i) c.globalAlpha = q
        file(c, 0, 0, 375, 476, i ? mint : amber)
        code(c, 'REV. ' + (i ? change.required : portal.quoted), 37, 57, i ? mint : amber)
        wheel(c, 186, 278, 125, t * 0.2, i ? mint : amber)
      })
  }
}
export function createCases(renderer: T.WebGLRenderer, notice: HTMLImageElement) {
  const world = new T.Scene()
  const camera = new T.PerspectiveCamera(36, 16 / 9, 0.1, 110)
  const conductor = new T.Group()
  world.add(conductor)
  const grid = new T.GridHelper(180, 180, 0x356aa3, 0x356988)
  grid.position.set(0, -4.65, -20)
  world.add(grid)
  grid.material.opacity = 0.12
  grid.material.transparent = true
  const passages = new T.Group()
  const panels = Array.from({ length: 6 }, (_, n) => {
    const c = sheet(1600, 790)
    const map = new T.CanvasTexture(c.canvas)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
    const mesh = new T.Mesh(
      new T.PlaneGeometry(13.45, 6.64),
      new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
    )
    passages.add(mesh)
    mesh.renderOrder = 2
    mesh.position.x = n * 17.6
    return { mesh, c, map }
  })
  world.add(passages)
  const filaments: Array<{ curve: T.CatmullRomCurve3; signal: T.Mesh }> = []
  for (let j = 0; j < 44; j++) {
    const h = Math.sin(j * 3.47),
      w = Math.cos(j * 2.29)
    const pts = Array.from(
      { length: 42 },
      (_, i) =>
        new T.Vector3(
          (i - 12) * 4,
          -2.35 + Math.sin(i * 0.65 + j * 0.018) * 1.37 + h * 0.64,
          -4 + w * 2.63 + Math.sin(i * 0.777 + j * 0.063) * 2.1,
        ),
    )
    const curve = new T.CatmullRomCurve3(pts)
    const path = new T.BufferGeometry().setFromPoints(curve.getPoints(490))
    const l = new T.Line(
      path,
      new T.LineBasicMaterial({
        color: j % 7 === 0 ? 0xc2ffe8 : 0x79c6ff,
        transparent: true,
        opacity: 0.18 + 0.1 * h,
      }),
    )
    conductor.add(l)
    const signal = new T.Mesh(
      new T.SphereGeometry(j % 7 ? 0.031 : 0.053, 8, 6),
      new T.MeshBasicMaterial({ color: j % 4 ? 0x97eaff : 0xffdd9d }),
    )
    conductor.add(signal)
    filaments.push({ curve, signal })
  }
  const times = [39, 46, 52, 58, 74, 105]
  return (c: Ctx, t: number) => {
    const index = times.findLastIndex((a) => a <= t)
    const start = times[index]
    const end = [46, 52, 58, 65, 82, 112][index]
    const t0 = t - start

    const forward = index < 3 ? s(end - 0.74, end + 0.64, t) : 0
    const previous = index > 0 && index < 4 ? s(-0.74, 0.64, t0) : 1
    const offset = forward + previous - 1
    const x = (index + offset) * 17.6
    const drift = 0.068 * Math.sin(t * 0.8)
    camera.position.set(
      x + drift,
      0.16 * Math.cos(t * 0.55),
      13.1 + 0.63 * Math.sin(t * 0.51) + Math.sin(Math.PI * offset) ** 2 * 1.5,
    )
    camera.lookAt(x, -0.05, -0.2)
    camera.rotateZ(0.019 * Math.cos(0.8 * t) - 0.041 * Math.sin(offset * tau))
    grid.position.x = x
    conductor.position.x = x - 29
    conductor.position.y = -1.83 + 0.32 * Math.sin(t * 0.9)
    for (const [j, obj] of filaments.entries()) {
      obj.signal.position.copy(obj.curve.getPoint((t * 0.083 + 0.137 * j) % 1))
    }
    for (const [n, p] of panels.entries()) {
      p.mesh.visible =
        n === index || (Math.abs(n - index) === 1 && index <= 3 && n <= 3 && Math.abs(offset) > 0.05)
      if (!p.mesh.visible) continue
      const side = n - index - offset
      p.mesh.rotation.y = Math.sin(t * 0.59) * 0.113 - side * 0.47
      p.mesh.rotation.x = 0.025 * Math.sin(t)
      p.mesh.position.z = -Math.abs(side) * 1.5
      p.mesh.position.y = -0.2
      p.mesh.material.opacity = 1 - s(0.47, 0.96, Math.abs(side))
      writeCase(p.c, n, Math.max(0, t - times[n]), notice)
      p.map.needsUpdate = true
    }
    const bg = c.createLinearGradient(0, 0, 1650, 1080)
    bg.addColorStop(0, '#03111c')
    bg.addColorStop(0.6, '#081b2c')
    bg.addColorStop(1, '#112e42')
    c.fillStyle = bg
    c.fillRect(0, 0, 1920, 1080)
    aura(c, 960 + Math.sin(0.64 * t) * 600, 925, 890, '#1c537c', 0.48)
    renderer.setClearColor(0, 0)
    renderer.render(world, camera)
    c.drawImage(renderer.domElement, 0, 0)
    local(c, 1, () => {
      if (index < 4) {
        const steps = ['Ingest', 'Contract Guard', 'Profiler', 'Negotiation Prep']
        code(c, 'SELECTED AGENT OUTPUTS', 120, 84, mint, 'left', 23)
        const xs = [694, 905, 1254, 1490]
        steps.forEach((title, i) => {
          const a = i === [0, 1, 3, 2][index]
          bead(c, xs[i] - 22, 84, a ? 6 : 3, a ? mint : light)
          label(c, title, xs[i], 84, 30, a ? white : '#96aec2', 'left', a ? 580 : 410)
        })
        line(c, 120, 143, 1800, 143, '#90c5e940')
        line(c, 120, 143, 120 + (1680 * (t - 39)) / 26, 143, mint, 2)
      } else if (index === 4) {
        code(c, 'OPPORTUNITY MONITOR    /    LATER PORTAL FILE', 100, 79, blue)
        local(c, s(4.65, 5.25, t0), () =>
          label(c, 'Cost and timing estimates withdrawn', 1810, 79, 45, red, 'right'),
        )
      }
    })
  }
}
