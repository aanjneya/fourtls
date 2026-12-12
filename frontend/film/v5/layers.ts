import * as T from 'three'
import { assembly } from '../../src/launch/physical/pump'
import { softboxes, studio } from '../../src/launch/physical/studio'
import { type Ctx, local, label, code, mint, white, amber, mix, aura, bead, line, s, tau } from '../ink'

const { sin, cos } = Math
// Separate the rendered mechanism from the glass. The assembly never
// gets diced into UI tiles and never shares the perspective of a texture.
export function createLayers() {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
  renderer.setSize(1420, 750, false)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.88
  const env = softboxes(renderer)
  const pump = assembly()
  const { camera, world, root, view, key, rim, light } = studio(env.texture)
  camera.aspect = 1420 / 750
  root.add(pump.root)
  light([-5, 6, 6], [0, 0, 0], 5.4)
  key.intensity = 2.56
  rim.intensity = 3.12
  world.environmentIntensity = 0.76
  pump.jacket.visible = false
  return (c: Ctx, t: number) => {
    const pull = s(0.08, 2.1, t)
    const lift = s(1.34, 2.64, t)
    const top = s(2.73, 3.54, t)
    const x = 968 + 240 * pull + 16 * sin(t * 1.1)
    const y = 514 + 241 * pull + 54 * top
    const radius = 700 - 212 * pull + 28 * sin(0.95 * t)
    const tilt = 0.39 - 0.12 * pull + 0.026 * sin(t * 1.6)
    const drift = 0.15 * cos(t * 0.81)
    const levels = [y + 54, y - 244 - 88 * (1 - top), y - 543]
    const tones = [amber, mint, white]
    const words = ['Physical supply', 'Intelligence', 'Agents']
    const detail = ['PARTS   /   ORDERS', 'SUPPLIER PROFILES', 'YOUR RULES']
    const lightOn = [s(0.12, 0.77, t), lift, top]
    local(c, s(-0.04, 0.34, t) * (1 - s(5.71, 6, t)), () => {
      aura(c, x, y - 177, 965, '#628b83', 0.082)
      // Project each point from the same drifting camera.
      for (let i = 0; i < 3; i++) {
        const q = lightOn[i],
          color = tones[i]
        const py = levels[i] + (i ? 120 * (1 - q) : 0)
        const pos = (u: number, v: number) => {
          const X = u * cos(drift) - v * sin(drift)
          const Z = v * cos(drift) + u * sin(drift)
          const k = 1 / (1 - 0.18 * Z)
          return [x + radius * k * X, py + radius * tilt * Z * k]
        }
        local(c, q, () => {
          c.beginPath()
          for (const [a, b] of [
            [-1, -0.53],
            [1, -0.53],
            [1, 0.53],
            [-1, 0.53],
          ]) {
            const [px, yy] = pos(a, b)
            c.lineTo(px, yy)
          }
          c.closePath()
          const grad = c.createLinearGradient(x - radius, py - 67, x + radius, py + 61)
          grad.addColorStop(0, '#1d2828ac')
          grad.addColorStop(0.4, '#0c1114c5')
          grad.addColorStop(1, color + '1b')
          c.fillStyle = grad
          c.fill()
          c.strokeStyle = color + '9a'
          c.lineWidth = 2
          c.stroke()
          for (let n = -21; n <= 21; n++)
            for (const d of [0, 1]) {
              const k = n / 21
              const [a, b] = pos(d ? -1 : k, d ? k * 0.53 : -0.53)
              const [f, g] = pos(d ? 1 : k, d ? k * 0.53 : 0.53)
              line(c, a, b, f, g, '#bfdbcb18', 1)
            }
          if (i) {
            const set = i === 1 ? 32 : 17
            for (let j = 0; j < set; j++) {
              c.beginPath()
              const mag = 0.26 + (j / set) * 0.49
              for (let k = 0; k <= 96; k++) {
                const w = k / 96
                const a = t * 0.54 + w * tau
                const [px, yy] =
                  i === 1
                    ? pos(mag * cos(a) + 0.11 * sin(4 * a + t) * mag, mag * 0.51 * sin(a))
                    : pos((w - 0.5) * 1.84, (j / 16 - 0.5) * 0.81 * cos(2 * tau * w))
                const rise =
                  i === 1
                    ? 36 * (1 - mag) * (1 + sin(a * 4 + t))
                    : 42 * (0.5 + 0.5 * cos(w * 2 * tau)) * sin(w * 7 + t * 0.71 + j * 0.025)
                c.lineTo(px, yy - rise)
              }
              c.lineWidth = 1.6
              c.strokeStyle = color + (j % 4 ? '63' : 'b3')
              c.stroke()
            }
            for (const sign of [-1, 1]) {
              const [bx, by] = pos(sign * 0.87, 0)
              const y2 = levels[i - 1]
              line(c, bx, by, bx, y2, color + '47', 1.8)
              const a = (1.68 * t + sign * 0.2) % 1
              const d = mix(y2, by, a)
              aura(c, bx, d, 24, color, 0.8)
              bead(c, bx, d, 4.5, white)
            }
          }
          local(c, i ? q : s(0.92, 1.81, t), () => {
            const ly = py - (i ? 7 : 61)
            const lx = 106 + 19 * cos(0.72 * t + i)
            code(c, detail[i], lx + 3, ly - 53, color, 'left', 26)
            label(c, words[i], lx, ly + 9, 66)
            const [bx, by] = pos(-1, 0.03)
            line(c, lx, ly + 74, 574, ly + 74, color + 'ad', 1.5)
            line(c, 574, ly + 74, bx, by, color + 'ad', 1.5)
            bead(c, bx, by, 6, color)
            if (i === 2) {
              const sent = s(3.43, 4.23, t)
              local(c, sent, () => {
                label(c, 'Preapproved follow-ups', lx, ly + 128, 38, mint)
                const x = mix(lx, 574, s(3.55, 4.86, t))
                aura(c, x, ly + 74, 48, mint, 0.44)
                bead(c, x, ly + 74, 6, mint)
              })
            }
          })
        })
      }
      pump.position(0.97 - 0.31 * pull + 0.032 * sin(t * 1.6))
      pump.fan.rotation.x = t * 1.45
      const angle = -0.78 + 0.115 * t
      view([9.25 * sin(angle), 1.5 + 1.6 * cos(0.6 * t), 9.25 * cos(angle)], [0, 0, 0], 34.5, -0.01 * cos(t))
      world.environmentRotation.y = 0.71 * t
      renderer.render(world, camera)
      const w = 1687 - 753 * pull + 22 * cos(t * 1.21)
      c.drawImage(renderer.domElement, x - w * 0.5, y - w * 0.283, w, (w * 750) / 1420)
    })
  }
}
