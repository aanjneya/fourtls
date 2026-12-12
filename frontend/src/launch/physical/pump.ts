import * as T from 'three'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { batch, box, ease, group, lerp, mesh, paint } from '../../cinema/studio'
import { pump } from '../../pump'
import { grit, studio } from './studio'

// Reuse the product's exploded schematic, including its material IDs. The
// polymer is less reflective than the turned shaft and aluminium housing.
export function assembly() {
  const unit = pump()
  const cast = grit(2.5, 1.3),
    polymer = grit(1.7, 1.7)
  const fan = unit.parts.find((p) => p.key === 'impeller')!.g
  unit.root.traverse((node) => {
    if (!(node instanceof T.Mesh)) return
    node.castShadow = node.receiveShadow = true
    const m = node.material as T.MeshStandardMaterial
    if (node.parent === fan && m.metalness < 0.65) {
      node.geometry = toCreasedNormals(node.geometry, Math.PI / 8)
      m.metalness = 0.07
      m.roughness = 0.29
      m.bumpMap = polymer
      m.bumpScale = 0.00016
      m.color.set('#007a83')
    } else if (m.metalness > 0.55) {
      m.bumpMap = cast
      m.bumpScale = m.roughness > 0.34 ? 0.00055 : 0.00009
    }
  })
  // Close the section of the schematic that stays open in the product
  // viewer. The shell fades away before the larger parts separate.
  const jacket = group(unit.root)
  jacket.position.x = -0.184
  const finish = paint('#546371', 0.72, 0.38)
  const lip = paint('#98a2ab', 0.79, 0.32)
  const ring = mesh(jacket, new T.CylinderGeometry(1.146, 1.146, 1.846, 96, 1, true), finish)
  ring.rotation.z = Math.PI / 2
  finish.side = T.DoubleSide
  for (const x of [-0.868, 0.86]) {
    const seal = mesh(jacket, new T.TorusGeometry(1.146, 0.035, 12, 96), lip, x)
    seal.rotation.y = Math.PI / 2
  }
  for (let i = 0; i < 32; i++) {
    const a = (2 * Math.PI * i) / 32
    box(jacket, finish, 0.0, 1.161 * Math.cos(a), 1.161 * Math.sin(a), 1.67, 0.086, 0.051).rotation.x = a
  }
  batch(jacket)
  return { ...unit, fan, jacket, finish, lip }
}

export function mechanism(env: T.Texture) {
  const rig = studio(env)
  const { world, root, key, rim, view, light } = rig
  const unit = assembly()
  const { parts, fan } = unit
  root.add(unit.root)
  world.background = new T.Color('#000000')
  world.fog = new T.FogExp2('#000000', 0.02)
  world.environmentIntensity = 0.78
  key.intensity = 2.65
  key.shadow.normalBias = 0.0011
  rim.color.set('#fff8ee')
  rim.intensity = 3
  light([-4, 6, 3], [0, 0, 0], 5.4)
  const edgeLight = new T.PointLight('#f4e3cc', 6, 4)
  root.add(edgeLight)

  function pose(burst: number, push: number, turn: number, shell: number) {
    unit.jacket.visible = shell > 0.001
    for (const m of [unit.finish, unit.lip]) {
      m.transparent = true
      m.depthWrite = false
      m.opacity = shell
    }
    unit.position(burst)
    // Let the housing and seal slide past the lens along the same shaft.
    parts[0].g.position.x -= push * 5
    parts[1].g.position.x -= push * 4.5
    fan.rotation.x = turn
    parts[3].g.rotation.x = turn
    edgeLight.position.set(fan.position.x - 0.72, 1.3, 0.5)
    edgeLight.intensity = 1.5 + 3 * push
    world.environmentRotation.y = 0.14 + burst * 0.42
  }

  return {
    ...rig,
    // Continuous tracking move around the completed assembly. The shaft stays
    // fixed in world space while the lens clears the intake and rises above it.
    hero(t: number) {
      pose(0, 0, 4.1 + t * 11.6, 1)
      world.environmentRotation.y = 1.08 + 1.22 * t
      const angle = -1.32 + t * 1.21
      const radius = 6.58 + 6.1 * ease(t, 0.06, 0.87)
      const focus = view(
        [Math.sin(angle) * radius, 0.72 + 3.02 * t, Math.cos(angle) * radius],
        [-1.12 * (1 - ease(t, 0.03, 0.6)), 0.08, 0],
        31.7 - 2.8 * t,
        -0.084 * (1 - t),
      )
      return { focus: focus - 1.13, iris: 0.023, reveal: 0, exposure: 0.85 }
    },
    set(t: number, rebuild: boolean) {
      if (rebuild) {
        const push = 1 - ease(t, 0, 0.39),
          burst = 1 - ease(t, 0.32, 0.82)
        pose(burst, push, 3.24 + 1.6 * t + 0.86 * (1 - burst), ease(t, 0.785, 0.883))
        const settle = ease(t, 0.56, 0.98)
        const focus = view(
          [
            -5.3 - 0.34 * push - 1.6 * settle,
            1.6 - 0.94 * push + 0.7 * settle,
            11.3 - 10.12 * push - 3.4 * settle,
          ],
          [fan.position.x * push - 0.08 * (1 - push), -0.03 * (1 - push), 0],
          30.0 - 0.85 * t,
          0.065 - 0.095 * t,
        )
        return {
          focus: focus - 0.58 + 0.39 * push,
          iris: 0.015,
          reveal: 1 - ease(t, 0, 0.23),
          exposure: 0.86,
        }
      }
      const pull = ease(t, -0.12, 0.355)
      const burst = ease(t, 0.15, 0.49)
      const push = ease(t, 0.58, 0.96)
      pose(burst, push, 0.08 + t * 1.95 + push * 1.21, 1 - ease(t, 0.06, 0.16))
      const focus = view(
        [
          lerp(-4.42, -5.7, pull) + 1.4 * t - 1.34 * push,
          lerp(1.4, 2.38, pull) - 1.4 * t - 0.32 * push,
          lerp(1.52, 10.6, pull) + 1.5 * burst - 10.92 * push,
        ],
        [lerp(-1.59, 0, pull) + fan.position.x * push, lerp(0.27, 0.015, pull), 0.07 * (1 - pull)],
        29.5 + 1.3 * burst - 0.8 * push,
        -0.085 + 0.15 * t,
      )
      return {
        focus: focus - 0.6 + 0.39 * push,
        iris: 0.012 + 0.053 * (1 - pull) + 0.011 * push,
        reveal: ease(t, 0.71, 0.99),
        exposure: 0.86,
      }
    },
  }
}
