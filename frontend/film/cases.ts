import * as T from 'three'
import proof from '../src/launch/proof.json'
import {
  sheet,
  local,
  label,
  aura,
  mint,
  blue,
  amber,
  white,
  red,
  light,
  line,
  code,
  s,
  wheel,
  type Ctx,
} from './ink'

const { letter, order, part, suppliers, portal, change } = proof
const names = suppliers.map((v) => v.name.split(' ')[0])
const sku = part.id
const cash = (v: number) => order.currency + ' ' + v.toFixed(2)

function material(c: Ctx, x: number, y: number, r: number, t: number, accent: string) {
  aura(c, x, y, 1.35 * r, '#3a3a3a', 0.4)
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
          c.fillStyle = '#939393'
          c.fillRect(-373, -265, 746, 540)
        })
      }
      c.fillStyle = '#f3f3f3'
      c.fillRect(-373, -265, 746, 540)
      const k = notice.width / 620
      c.drawImage(notice, 47 * k, 43 * k, 528 * k, 210 * k, -356, -245, 712, 283)
      const mark = at(1.63, 2.46)
      c.fillStyle = '#ffc12076'
      c.fillRect(-343, -121, 675 * mark, 26)
      const zoom = at(1.7, 2.62)
      local(c, zoom, () => {
        code(c, sku + '    /    IMPELLER', -324, 108, '#4c4c4c', 'left', 26)
        label(c, cash(order.before) + '  →  ' + cash(letter.requested), -326, 186, 54, '#1f1f1f')
      })
    })
    arrive(0.38, () => {
      code(c, 'ACME    /    ' + sku, 875, 210, mint)
      label(c, 'Price adjustment', 870, 305, 74)
      label(c, 'Dongguan Precision Housings   /   11 Dec', 873, 390, 34, light)
    })
    const q = at(2.45, 3.8)
    line(c, 875, 477, 875 + 640 * q, 477, mint, 3)
    aura(c, 875 + 640 * q, 477, 65, mint, 0.7 * Math.sin(Math.PI * q))
    arrive(1.81, () => label(c, '+' + letter.increase + '%   ·   requested from 1 Jan', 875, 565, 45, amber))
    arrive(3.41, () => code(c, 'REPLY DUE   /   18 DEC 2026', 876, 672, light))
  }
  if (n === 2) {
    material(c, 395, 387, 279, t, blue)
    code(c, 'PPS GF40    /    ' + sku, 385, 748, mint, 'center')
    code(c, 'LETTER    /    COST DRIVERS', 868, 103, blue)
    label(c, 'Aluminium + energy', 865, 191, 67)
    line(c, 868, 272, 1512, 272, '#e4e4e470', 2)
    arrive(1.4, () => {
      label(c, 'For a plastic part?', 865, 357, 65, amber)
    })
    arrive(2.88, () => {
      code(c, 'DRAFT    /    DONGGUAN', 868, 503, mint, 'left', 23)
      label(c, '“Please share a cost breakdown', 866, 577, 41)
      label(c, 'for this item and the signed', 866, 630, 41)
      label(c, 'basis for any change.”', 866, 683, 41)
    })
  }
  if (n === 4) {
    material(c, 430, 393, 310, t, at(2, 3) > 0.5 ? amber : blue)
    code(c, 'PR-IM-0312     /     2027 QUOTE', 900, 88, blue)
    label(c, names[1], 896, 192, 72, white)
    label(c, 'Rev. ' + portal.quoted, 895, 339, 124, amber)
    arrive(2.35, () => {
      line(c, 902, 462, 1510, 462, '#e0e0e088')
      code(c, change.id + '    /    NEW ORDERS', 901, 528, mint)
      label(c, 'Rev. ' + change.required, 896, 635, 119, mint)
      label(c, 'from 14 Dec 2026', 900, 743, 40, white)
    })
  }
}
export function createCases(renderer: T.WebGLRenderer, notice: HTMLImageElement) {
  const world = new T.Scene()
  const camera = new T.PerspectiveCamera(36, 16 / 9, 0.1, 110)
  const conductor = new T.Group()
  world.add(conductor)
  const grid = new T.GridHelper(180, 180, 0x414141, 0x343434)
  grid.position.set(0, -4.65, -20)
  world.add(grid)
  grid.material.opacity = 0.12
  grid.material.transparent = true
  const passages = new T.Group()
  const panels = [0, 2, 4].map((n) => {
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
    return { mesh, c, map, n }
  })
  world.add(passages)
  const filaments: Array<{ curve: T.CatmullRomCurve3; signal: T.Mesh }> = []
  for (let j = 0; j < 20; j++) {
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
        color: j % 7 === 0 ? 0xc0c0c0 : 0xbababa,
        transparent: true,
        opacity: 0.09 + 0.04 * h,
      }),
    )
    conductor.add(l)
    const signal = new T.Mesh(
      new T.SphereGeometry(j % 7 ? 0.031 : 0.053, 8, 6),
      new T.MeshBasicMaterial({ color: j % 4 ? 0xeeeeee : 0xffdd9d }),
    )
    conductor.add(signal)
    filaments.push({ curve, signal })
  }
  const times = [39, 52, 74]
  return (c: Ctx, t: number) => {
    const index = panels[times.findLastIndex((a) => a <= t)].n
    const start = times[0.5 * index]
    const t0 = t - start
    const x = index * 17.6
    const drift = 0.068 * Math.sin(t * 0.8)
    camera.position.set(x + drift, 0.16 * Math.cos(t * 0.55), 13.1 + 0.63 * Math.sin(t * 0.51))
    camera.lookAt(x, -0.05, -0.2)
    camera.rotateZ(0.019 * Math.cos(0.8 * t))
    grid.position.x = x
    conductor.position.x = x - 29
    conductor.position.y = -1.83 + 0.32 * Math.sin(t * 0.9)
    for (const [j, obj] of filaments.entries()) {
      obj.signal.position.copy(obj.curve.getPoint((t * 0.083 + 0.137 * j) % 1))
    }
    for (const p of panels) {
      p.mesh.visible = p.n === index
      if (!p.mesh.visible) continue
      p.mesh.rotation.y = Math.sin(t * 0.59) * 0.113
      p.mesh.rotation.x = 0.025 * Math.sin(t)
      p.mesh.position.y = -0.2
      writeCase(p.c, index, t0, notice)
      p.map.needsUpdate = true
    }
    c.fillStyle = '#000000'
    c.fillRect(0, 0, 1920, 1080)
    aura(c, 960 + Math.sin(0.64 * t) * 600, 925, 890, '#1b1b1b', 0.48)
    renderer.setClearColor(0, 0)
    renderer.render(world, camera)
    c.drawImage(renderer.domElement, 0, 0)
    local(c, 1, () => {
      if (index < 4) {
        const notice = index === 0
        const title = notice ? 'Contract Guard' : 'Negotiation Prep'
        code(c, title.toUpperCase(), 116, 84, white, 'left', 28)
        const detail = notice
          ? proof.letter.handlers + ' handler calls    /    ' + proof.letter.agents.length + ' agents'
          : 'Buyer approval required'
        label(c, detail, 1800, 84, 31, light, 'right')
        line(c, 120, 143, 1800, 143, '#ffffff35')
        line(c, 120, 143, 120 + 1680 * s(0, notice ? 5.65 : 5.19, t0), 143, mint, 2)
      } else if (index === 4) {
        code(c, 'OPPORTUNITY MONITOR    /    LATER PORTAL FILE', 100, 79, blue)
        local(c, s(4.65, 5.25, t0), () =>
          label(c, 'Cost and timing estimates withdrawn', 1810, 79, 45, red, 'right'),
        )
      }
    })
  }
}
