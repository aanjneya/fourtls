import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { fingerprint } from '../fingerprint'
import {
  type Ctx,
  W,
  H,
  s,
  mix,
  local,
  label,
  code,
  aura,
  line,
  bead,
  tau,
  pi,
  amber,
  white,
  mint,
  light,
} from '../ink'
import { pilot, scenario } from '../../../launch/v4/profile.json'

const { firstReplySeconds: replies } = pilot
const [open, verified, reconciled] = scenario.steps
const delta = Math.round(24 * (pilot.averageDelayDays - pilot.peerMedianDays))
const duration = (v: number) => Math.floor(v / 60) + 'm ' + String(v % 60).padStart(2, '0') + 's'
const count = (n: number) => n.toLocaleString('en-US')
const steel = '#daeeed'

function arc(c: Ctx, r: number, from: number, to: number, paint: string | CanvasGradient, w = 1) {
  c.beginPath()
  c.arc(0, 0, r, from - pi / 2, to - pi / 2)
  c.lineWidth = w
  c.strokeStyle = paint
  c.stroke()
}

function engraving(c: Ctx, t: number, inner: number, outer: number) {
  const phase = t * 0.96 + 1
  const x = Math.cos(phase) * outer,
    y = Math.sin(phase) * outer
  const g = c.createLinearGradient(-x, -y, x, y)
  ;['#6d7777', '#2d3636', '#0e1010', '#252d2d', '#444746', '#18201f', '#121515', '#737e80'].forEach(
    (color, i, colors) => g.addColorStop(i / (colors.length - 1), color),
  )
  arc(c, (inner + outer) / 2, 0, tau, g, outer - inner)
  for (let r = inner; r < outer; r += 2) arc(c, r, 0, tau, '#00000065', 0.9)
  arc(c, inner, 0, tau, '#000000', 1)
  arc(c, outer, 0, tau, '#bdcece67', 1)
}

// The two delivery rings pull into one chronograph. Its hands share a zero and
// scale. Rewind both hands before changing the unit from days to minutes.
function compare(c: Ctx, t: number) {
  const align = s(0.04, 1.22, t)
  const reply = s(8.35, 9.42, t)
  const show = 1 - s(13.53, 13.93, t)
  const detail = s(13.94, 14.47, t)
  const focus = s(17.39, 18.3, t)
  const lab = 1 - s(8.24, 8.8, t)
  const ask = s(8.86, 9.46, t)
  const r1 = 350,
    r2 = 279
  const p = s(1.05, 3.98, t) * (1 - s(8.51, 9.2, t))
  const q = s(3.43, 5.86, t) * (1 - s(8.51, 9.2, t))
  const clock = 244 * s(9.29, 13.08, t)
  const ranges = [
    {
      radius: r1,
      tone: reply < 0.5 ? amber : mint,
      angle: tau * (pilot.averageDelayDays * p + Math.min(clock, replies.Dongguan) / 300),
    },
    {
      radius: r2,
      tone: steel,
      angle: tau * (pilot.peerMedianDays * q + Math.min(clock, replies.Guangzhou) / 300),
    },
  ]
  local(c, 1 - s(0.08, 0.72, t), () => {
    c.translate(504, 486)
    c.scale(1 - 0.13 * align, 1 - 0.13 * align)
    c.translate(-504, -486)
    fingerprint(c, 15.5 + t)
  })
  const push = 1 - align
  local(c, align, () => {
    const center = 506 + align * 60 + 35 * Math.sin(0.53 * t) - 38 * detail
    c.translate(center + 164 * focus, 493 + 22 * Math.sin(0.75 * t))
    const z = 0.98 + 0.032 * Math.sin(t * 0.72) + 0.09 * detail + 3 * focus
    c.scale(z * (1 - 0.15 * push), z * (1 - 0.24 * push))
    c.rotate(-0.8 * push + focus)
    aura(c, 0, 0, 475, '#71968e', 0.092)
    engraving(c, t, 405, 420)
    engraving(c, t + 1.6, 210, 217)
    for (let i = 0; i < 240; i++) {
      const a = (i / 240) * tau
      const w = i % 20 === 0 ? 2.8 : i % 5 === 0 ? 1.65 : 1
      const k = 0.32 + 0.45 * Math.pow(0.5 + 0.5 * Math.cos(a * 4 - 0.91 * t), 3)
      local(c, k, () => {
        c.rotate(a)
        line(c, 0, -401, 0, -401 + (w > 2 ? 20 : w > 1 ? 12 : 7), steel, w)
      })
    }
    for (const [j, { radius, tone, angle }] of ranges.entries()) {
      engraving(c, t + j * 2, radius - 20, radius + 20)
      arc(c, radius, 0, tau, '#030605', 30)
      for (let i = 0; i < 120; i++) {
        const a = (i / 120) * tau
        const flare = 0.35 + 0.6 * Math.pow(0.5 + 0.5 * Math.cos(a * 3 + 1.3 * t), 7)
        arc(c, radius, a, a + tau / 133, a < angle ? tone + '4a' : '#2a3232', 27)
        if (a < angle) local(c, flare, () => arc(c, radius + 11, a, a + tau / 133, tone, 3))
      }
      arc(c, radius, 0, angle, tone, 7)
      local(c, 0.19, () => arc(c, radius, 0, angle, tone, 17))
      local(c, 1, () => {
        c.rotate(angle)
        aura(c, 0, -radius, 85, tone, 0.6)
        line(c, 0, -radius - 34, 0, -radius + 34, white, 3)
        bead(c, 0, -radius, 10, tone)
        bead(c, 0, -radius, 5, white)
      })
    }
    // Highlight the difference on its own track, outside both moving hands.
    local(c, s(5.67, 6.11, t) * lab, () => {
      const a = ranges[1].angle,
        b = ranges[0].angle
      arc(c, 452, a, mix(a, b, s(5.66, 6.36, t)), amber, 3.5)
      for (const v of [a, b])
        local(c, 1, () => {
          c.rotate(v)
          line(c, 0, -433, 0, -461, amber, 2)
        })
    })
    local(c, s(0.72, 1.14, t) * lab * (1 - s(5.23, 5.87, t)), () => {
      label(c, (pilot.averageDelayDays * p).toFixed(2), 0, -20, 103, white, 'center', 525)
      label(c, 'day late', 0, 62, 38, light, 'center')
    })
    local(c, lab * s(5.93, 6.41, t), () => {
      label(c, '+' + delta + ' h', 0, -16, 103, amber, 'center', 550)
      label(c, 'vs. peers', 0, 65, 37, white, 'center')
    })
    local(c, ask * (1 - s(17.54, 17.83, t)), () => {
      const final = clock >= replies.Dongguan
      label(
        c,
        duration(Math.floor(Math.min(clock, replies.Dongguan))),
        0,
        -16,
        74,
        final ? mint : white,
        'center',
        540,
      )
      label(c, final ? pilot.supplier : 'Elapsed', 0, 58, 37, white, 'center')
    })
  })

  const x = 1132 - 49 * align + 15 * Math.cos(t * 0.71)
  const y = 172 + 12 * Math.sin(t * 0.74)
  const primary = reply < 0.5 ? amber : mint
  local(c, s(0.68, 1.21, t) * (1 - s(17.31, 17.59, t)), () => {
    for (const [alpha, title, sub] of [
      [lab, 'Average delay', 'ACME    /    ALL PARTS'],
      [ask * show, 'First reply', 'PILOT    /    ONE THREAD EACH'],
      [detail, pilot.supplier, 'PILOT    /    NEGOTIATION'],
    ] as const)
      local(c, alpha, () => {
        const pos = y + 42 * (1 - alpha)
        code(c, sub, x, pos, light, 'left', 30)
        label(c, title, x - 4, pos + 99, 84, white)
      })
    const names = [pilot.supplier, reply < 0.5 ? 'Acme peer median' : 'Guangzhou']
    const values = [pilot.averageDelayDays, pilot.peerMedianDays]
    const seconds = [replies.Dongguan, replies.Guangzhou]
    for (let i = 0; i < 2; i++) {
      const a = i ? s(3.49, 4.14, t) : 1
      const tone = i ? steel : primary
      const yt = y + 261 + 232 * i
      local(c, a * (lab + ask) * show, () => {
        bead(c, x + 9, yt, 8, tone)
        label(c, names[i], x + 34, yt, 46, white)
        const v = values[i] * (i ? s(3.43, 5.86, t) : s(1.05, 3.98, t))
        const shown = reply < 0.5 ? v.toFixed(2) + ' day' : duration(Math.floor(Math.min(clock, seconds[i])))
        label(c, shown, x + 29, yt + 92, 77, tone, 'left', 535)
        if (reply < 0.5) {
          const source = i ? pilot.peerCount + ' suppliers' : pilot.timedLines + ' lines'
          label(c, source, x + 393, yt + 100, 34, light)
        } else if (clock >= seconds[i]) {
          local(c, s(seconds[i], seconds[i] + 13, clock), () => {
            label(c, i ? 'Second' : 'First', x + 393, yt + 100, 34, tone)
          })
        }
      })
    }
    const due = new Date(pilot.pricingReplyDue + 'T00:00:00Z').getUTCDate()
    local(c, detail, () => {
      const rev = s(14.03, 14.72, t)
      const pending = s(15.34, 16.18, t)
      const yt = y + 262
      line(c, x, yt, x + 610 * rev, yt, '#728281', 2)
      line(c, x, yt + 108, x + 610 * pending, yt + 108, '#728281', 2)
      local(c, rev, () => {
        label(c, 'Revision C', x, yt + 55, 43)
        label(c, 'Confirmed', x + 608, yt + 55, 43, mint, 'right')
      })
      local(c, pending, () => {
        label(c, 'Price', x, yt + 164, 43)
        label(c, 'Pending', x + 608, yt + 164, 43, amber, 'right')
        label(c, 'Reply due ' + due + ' December', x, yt + 300 + 28 * (1 - pending), 46, white)
      })
    })
  })
}

// Ten illustrated pallet positions, each representing a hundred units. Only
// posted quantities become solid objects. The open line has no assigned fault.
const batch = 100
const slots = scenario.confirmed / batch
const delivered = open.posted / batch
const ink = '#101411'
const quiet = '#505752'
const green = '#106951'
const copper = '#a34516'
const deliveryTime = (i: number) => (i < delivered ? 20.06 + 0.173 * i : 32.17 + 0.53 * (i - delivered))
const pale = '#f6f7f5'

function makeDock() {
  const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
  renderer.setSize(W, H, false)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-8, 8, 4.5, -4.5, 0.1, 80)
  scene.background = new T.Color(pale)
  const key = new T.DirectionalLight(0xfffaf0, 2.7)
  key.position.set(-5.4, 11, -4.8)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  Object.assign(key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 0.1, far: 38 })
  key.shadow.normalBias = 0.012
  key.shadow.bias = -0.00015
  key.shadow.radius = 1.5
  const fill = new T.DirectionalLight(0xe4f0ff, 0.8)
  fill.position.set(1, 4, 7)
  scene.add(key, fill, new T.HemisphereLight(0xffffff, 0x939c95, 1.55))

  const box = new T.BoxGeometry()
  // Bake repeated carton seams, labels and pallet runners into a single draw.
  function assembly(
    build: (
      part: (color: number, x: number, y: number, z: number, w: number, h: number, d: number) => void,
    ) => void,
  ) {
    const pieces: T.BufferGeometry[] = []
    build((color, x, y, z, w, h, d) => {
      const geo = box.clone().scale(w, h, d).translate(x, y, z)
      const tint = new T.Color(color)
      const colors = new Float32Array(geo.attributes.position.count * 3)
      for (let j = 0; j < colors.length; j += 3) tint.toArray(colors, j)
      geo.setAttribute('color', new T.BufferAttribute(colors, 3))
      pieces.push(geo)
    })
    const mesh = new T.Mesh(
      mergeGeometries(pieces),
      new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.65 }),
    )
    mesh.receiveShadow = mesh.castShadow = true
    return mesh
  }

  const shipment = assembly((part) => {
    for (const z of [-0.61, 0, 0.61]) {
      part(0x485752, 0, 0.067, z, 1.58, 0.095, 0.15)
      for (const x of [-0.65, 0, 0.65]) part(0x25312d, x, 0.15, z, 0.2, 0.13, 0.15)
    }
    for (let i = 0; i < 8; i++) part(0x394741, (i - 3.5) * 0.198, 0.23, 0, 0.183, 0.072, 1.43)
    // Five cartons per layer, four layers per pallet. Two U-shaped straps
    // bind the cartons, with paper labels facing the receiving lane.
    for (let j = 0; j < 4; j++) {
      for (let i = 0; i < 5; i++) {
        const short = i < 2
        const x = short ? (i - 0.5) * 0.716 : (i - 3) * 0.478
        const y = 0.381 + j * 0.238
        const z = short ? 0.286 : -0.337
        const w = short ? 0.706 : 0.467,
          d = short ? 0.665 : 0.553
        part([0xc3b29a, 0xd3c4af, 0xbaa98c, 0xcfbfa5][(i + j) % 4], x, y, z, w, 0.229, d)
        part(0x897552, x, y + 0.115, z, 0.065, 0.004, d)
        if (short) {
          part(0xfafaf2, x - 0.091, y, 0.621, 0.239, 0.131, 0.009)
          for (let k = 0; k < 8; k++)
            part(0x343936, x - 0.187 + k * 0.023, y - 0.009, 0.628, k % 3 ? 0.006 : 0.014, 0.065, 0.006)
        }
      }
    }
    for (const x of [-0.49, 0.49]) {
      part(0x106654, x, 1.218, -0.006, 0.049, 0.014, 1.255)
      part(0x106654, x, 0.74, 0.632, 0.049, 0.968, 0.014)
      part(0x106654, x, 0.74, -0.644, 0.049, 0.968, 0.014)
    }
    part(0xfdf9ee, 0, 0.9, 0.647, 0.32, 0.31, 0.013)
    for (let k = 0; k < 4; k++) part(0x354540, 0.0, 0.98 - 0.049 * k, 0.657, 0.23 - k * 0.03, 0.016, 0.005)
  })
  const lane = assembly((part) => {
    part(0x939d98, 0, -0.076, 0, 1.743, 0.113, 1.62)
    for (let i = 0; i < 17; i++) part(0x56635e, (i - 8) * 0.098, -0.018, 0, 0.053, 0.039, 1.48)
    for (const x of [-0.865, 0.865]) part(0x394d47, x, -0.021, 0, 0.032, 0.136, 1.63)
    for (const z of [-0.806, 0.806]) part(0x394d47, 0, -0.021, z, 1.73, 0.136, 0.032)
  })
  const outline = new T.EdgesGeometry(new T.BoxGeometry(1.48, 1.22, 1.32))
  const floor = new T.Mesh(
    new T.PlaneGeometry(90, 90),
    new T.MeshStandardMaterial({ color: 0xbfc4c1, roughness: 0.74 }),
  )
  floor.rotation.x = -pi / 2
  floor.position.y = -0.14
  floor.receiveShadow = true
  scene.add(floor)
  const rails = assembly((part) => {
    for (let j = 0; j < 2; j++) {
      const z = j ? 1.19 : -1.19
      for (const delta of [-0.97, 0.97]) {
        part(0x434d49, 0, -0.122, z + delta, 9.78, 0.057, 0.086)
        for (let i = 0; i < 64; i++) part(0x9ca49e, i * 0.151 - 4.77, -0.087, z + delta, 0.11, 0.015, 0.069)
      }
    }
    for (const z of [-3.9, -2.62, 2.62, 3.9]) {
      part(0x707c74, 0, -0.132, z, 40, 0.017, 0.021)
      for (let i = -54; i <= 54; i++)
        part(0x768079, i * 0.279, -0.128, z, 0.011, 0.015, i % 4 ? 0.109 : 0.189)
    }
    for (const x of [-5.1, 5.1]) part(0xdcded7, x, -0.13, 0, 0.083, 0.012, 4.8)
  })
  scene.add(rails)

  const locations = Array.from({ length: slots }, (_, i) => {
    const x = ((i % 5) - 2) * 1.945,
      z = i < 5 ? -1.19 : 1.19
    const base = lane.clone()
    base.position.set(x, 0, z)
    const pallet = shipment.clone()
    const wire = new T.LineSegments(outline, new T.LineBasicMaterial({ color: 0xf9fcf8, transparent: true }))
    wire.position.set(x, 0.67, z)
    const guide = new T.Mesh(box, new T.MeshBasicMaterial({ color: 0xffffff }))
    guide.scale.set(1.61, 0.045, 0.04)
    guide.position.set(x, 0.048, z + 0.82)
    const locator = new T.Mesh(
      box,
      new T.MeshBasicMaterial({ color: 0xf28526, transparent: true, depthWrite: false }),
    )
    locator.scale.set(1.65, 0.008, 1.48)
    locator.position.set(x, 0.023, z)
    scene.add(base, pallet, wire, guide, locator)
    return { pallet, wire, guide, locator, x, z }
  })
  const scan = new T.Mesh(box, new T.MeshBasicMaterial({ color: 0xd9fff1, transparent: true }))
  scene.add(scan)
  scan.scale.set(0.031, 0.015, 4.36)
  const plane = new T.Mesh(
    box,
    new T.MeshBasicMaterial({ color: 0x2ad39c, transparent: true, depthWrite: false }),
  )
  plane.scale.set(0.017, 1.48, 4.36)
  scene.add(plane)

  return (t: number) => {
    const u = s(17.65, 19.94, t)
    const approach = s(22.32, 28.96, t)
    const nose = s(28.6, 32.43, t)
    const recover = s(32.18, 34.96, t)
    const angle =
      mix(-0.57, -0.269, u) + 0.11 * s(19.62, 22.58, t) + 0.45 * approach + 0.17 * nose - 0.22 * recover
    const tilt = 0.54 + 0.47 * u - 0.26 * approach + 0.16 * nose + 0.12 * recover
    camera.zoom =
      0.88 + 0.361 * (1 - u) + 0.135 * approach + 0.182 * nose - 0.36 * recover + 0.024 * Math.sin(t * 0.92)
    const center = new T.Vector3(
      -2.87 / camera.zoom + 1.16 * approach + 0.84 * nose - 2 * recover,
      0.35,
      0.63 * approach - 0.63 * recover,
    )
    center.z += (Math.sin(angle) * 2.87) / camera.zoom
    camera.position
      .copy(center)
      .add(
        new T.Vector3(
          24 * Math.cos(tilt) * Math.sin(angle),
          24 * Math.sin(tilt),
          24 * Math.cos(tilt) * Math.cos(angle),
        ),
      )
    camera.lookAt(center)
    camera.updateProjectionMatrix()
    for (const [i, { x, z, pallet, wire, guide, locator }] of locations.entries()) {
      const at = deliveryTime(i)
      const progress = s(at - 0.72, at, t)
      pallet.position.set(x, 0, z + (z > 0 ? 1 : -1) * 5.6 * (1 - progress))
      pallet.visible = progress > 0
      const missing = i >= delivered && t >= 22.35 && t < at
      locator.visible = missing
      locator.material.opacity = s(22.33, 22.66, t) * (0.57 + 0.17 * Math.sin(5.2 * t)) * (1 - progress)
      wire.visible = progress < 1
      wire.material.color.setHex(missing ? 0xc2520d : 0xffffff)
      wire.material.opacity = (1 - progress) * (missing ? 0.95 : 0.63 + 0.27 * Math.cos(4.5 * t + i * 0.05))
      guide.material.color.setHex(missing ? 0xef7623 : progress === 1 ? 0x43e4aa : 0xffffff)
    }
    const a = s(22.17, 23.64, t)
    const pulse = Math.sin(a * pi)
    scan.position.set(-5 + 10 * a, 1.45, 0)
    scan.material.opacity = pulse
    plane.position.set(-5 + 10 * a, 0.75, 0)
    plane.material.opacity = 0.32 * pulse
    renderer.render(scene, camera)
    return renderer.domElement
  }
}

let dock: ReturnType<typeof makeDock> | undefined
function receiving(c: Ctx, t: number) {
  dock ??= makeDock()
  c.drawImage(dock(t), 0, 0)
  const g = c.createLinearGradient(0, 0, 890, 0)
  g.addColorStop(0, pale)
  g.addColorStop(0.7, pale)
  g.addColorStop(1, pale + '00')
  c.fillStyle = g
  c.fillRect(0, 0, W, H)
  const x = 122 + 10 * Math.cos(0.58 * t)
  const y = 206 + 17 * Math.sin(0.53 * t)
  const posted =
    Array.from({ length: slots }, (_, i) => Number(t >= deliveryTime(i))).reduce<number>((a, v) => a + v, 0) *
    batch
  const query = s(22.99, 23.41, t)
  const first = 1 - s(22.73, 22.99, t)
  const verify = s(28, 28.65, t)
  const fix = s(32.7, 33.05, t)
  local(c, s(18.14, 18.79, t), () => {
    code(c, 'RECEIVING    /    EXAMPLE', x, y, quiet, 'left', 30)
    local(c, first, () => {
      const tally = posted > 0
      label(c, count(tally ? posted : scenario.confirmed), x - 5, y + 167, 153, tally ? green : ink)
      label(
        c,
        tally ? 'of ' + count(scenario.confirmed) + ' received' : 'units confirmed',
        x,
        y + 293,
        55,
        ink,
      )
      label(c, '100 units per pallet', x, y + 420, 36, quiet)
    })
    local(c, query * (1 - s(27.5, 28, t)), () => {
      label(c, count(open.missing), x - 4, y + 154, 146, copper)
      label(c, 'units missing', x, y + 276, 58, ink)
      local(c, s(23.41, 24.26, t), () => {
        label(c, 'Data Detective → Receiving', x, y + 433, 40, quiet)
        label(c, 'Split shipment?', x, y + 534, 62, ink)
      })
    })
    local(c, verify, () => {
      label(c, 'Supplier profile', x - 3, y + 129, 72, ink)
      local(c, 1 - s(32.38, 32.68, t), () => {
        label(c, 'Shortfall verified', x, y + 263, 47, quiet)
        label(c, verified.supplierFaults + ' recorded fault', x, y + 373, 66, copper)
        label(c, 'Check future split quantities', x, y + 510, 37, ink)
      })
      local(c, fix, () => {
        label(c, '+' + count(open.missing) + ' received', x, y + 263, 47, quiet)
        label(c, 'Fault cleared', x, y + 373, 72, green)
        label(
          c,
          count(reconciled.posted) + ' of ' + count(scenario.confirmed) + ' received',
          x,
          y + 510,
          39,
          ink,
        )
      })
    })
  })
  local(c, s(34.56, 35, t), () => {
    c.fillStyle = '#f5f6f9'
    c.fillRect(0, 0, W, H)
  })
}

export function profile(c: Ctx, t: number) {
  c.fillStyle = '#000'
  c.fillRect(0, 0, W, H)
  if (t < 18.08) compare(c, t)
  local(c, s(17.83, 18.08, t), () => receiving(c, t))
}
