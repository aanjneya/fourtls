import * as T from 'three'
import { batch, box, cylinder, ease, group, halo, luminous, paint, shade } from '../../cinema/studio'
import { assembly } from './pump'
import { studio } from './studio'

function palette() {
  return {
    black: paint('#101820', 0.12, 0.58),
    blue: paint('#243a42', 0.53, 0.39),
    steel: paint('#586a78', 0.73, 0.34),
    silver: paint('#bac5c9', 0.82, 0.235),
    ivory: paint('#ccc9bf', 0.22, 0.47),
    orange: paint('#db7124', 0.36, 0.34),
    cold: luminous('#ceefff'),
    warm: luminous('#ffe7c0'),
  }
}
type Finish = ReturnType<typeof palette>
const pitch = 7.6

function hall(root: T.Group, p: Finish) {
  const shed = group(root)
  box(shed, p.black, 0, -2.62, 0, 86, 0.16, 43)
  box(shed, p.blue, 0, 15, 0, 87, 0.16, 42)
  box(shed, p.blue, 0, 6, -18, 86, 17, 0.15)
  box(shed, p.blue, 40, 6, 0, 0.16, 17, 42)
  for (let i = -5; i <= 5; i++) {
    const wall = group(shed, i * pitch)
    box(wall, p.black, 0, 6, -13, 0.55, 17, 0.55)
    box(wall, p.steel, 0, 11, -1, 0.38, 0.42, 28)
    for (let j = 0; j < 5; j++) {
      box(wall, p.cold, 0, 11.44, j * 5 - 11, 4.88, 0.18, 0.375)
      box(wall, p.blue, 0, 11.84, j * 5 - 11, 5.2, 0.62, 0.56)
    }
    for (let j = 0; j < 6; j++) {
      const y = j * 1.35 + 0.46
      box(wall, p.steel, 0, y, -13, pitch, 0.25, 1.94)
      for (let k = 0; k < 4; k++) {
        box(wall, p.blue, -2.84 + k * 1.89, y + 0.64, -12.94, 1.74, 1.06, 1.81)
        box(wall, p.ivory, -2.75 + k * 1.89, y + 0.7, -12.031, 0.446, 0.238, 0.024)
      }
    }
    box(wall, p.warm, 0, 8.48, -12.1, 4.2, 0.16, 0.17)
    box(wall, p.steel, 0, 3, -7, 0.16, 11, 0.16)
    box(wall, p.black, 0, 6.6, -7, pitch, 0.4, 0.6)
    box(wall, p.cold, 0, 6.44, -6.68, 6.1, 0.132, 0.081)
    for (let j = 0; j < 3; j++) cylinder(wall, p.steel, 0, 7.23 + j * 0.5, -7, 0.14, pitch, 'x')
    for (let j = 0; j < 4; j++) box(wall, p.steel, -3.22 + j * 1.9, 13, 0, 0.12, 0.43, 32)
  }
  batch(shed)
}

function track(root: T.Group, p: Finish) {
  const conveyor = group(root)
  box(conveyor, p.black, 0, -0.685, 0, 62, 0.314, 5.76)
  for (let i = -60; i <= 60; i++) {
    cylinder(conveyor, p.steel, i * 0.51, -0.238, 0, 0.234, 5.55, 'z')
    for (const s of [-1, 1]) {
      cylinder(conveyor, p.silver, i * 0.51, -0.535, s * 2.965, 0.065, 0.089, 'z')
      cylinder(conveyor, p.black, i * 0.51, -0.535, s * 3.017, 0.042, 0.016, 'z')
    }
  }
  for (const s of [-1, 1]) {
    box(conveyor, p.blue, 0, -0.47, s * 2.831, 62, 1, 0.25)
    box(conveyor, p.silver, 0, 0.062, s * 2.84, 62, 0.074, 0.29)
    box(conveyor, p.black, 0, -0.217, s * 2.981, 62, 0.22, 0.056)
    for (let i = -4; i <= 4; i++) {
      const leg = group(conveyor, i * pitch + pitch / 2, 0, s * 2.78)
      box(leg, p.steel, 0, -1.7, 0, 0.65, 1.674, 0.41)
      box(leg, p.orange, 0, -0.648, s * 0.26, 1.23, 0.292, 0.034)
      for (let j = 0; j < 5; j++)
        box(leg, p.black, j * 0.222 - 0.437, -0.648, s * 0.28, 0.104, 0.298, 0.012).rotation.z = -0.49
    }
  }
  batch(conveyor)
}

// Each pallet occupies one station. The motion profile brakes smoothly and
// ends with the centre pallet exactly beneath its inspection head.
function train(root: T.Group, p: Finish) {
  const line = group(root)
  const unit = assembly()
  unit.position(0)
  const fixture = group(line)
  box(fixture, p.black, 0, 0.124, 0, 5.63, 0.24, 4.85, 0.046)
  box(fixture, p.steel, 0, 0.241, 0, 5.59, 0.07, 4.85)
  box(fixture, p.blue, 0.05, 0.346, 0, 4.5, 0.153, 3.55)
  box(fixture, p.black, 0.05, 0.416, 0, 4.48, 0.066, 3.52)
  box(fixture, p.steel, 1.38, 0.486, 0, 1.41, 0.09, 2.88)
  for (const s of [-1, 1]) {
    for (const x of [-2.49, 2.49]) {
      cylinder(fixture, p.silver, x, 0.313, s * 2.08, 0.114, 0.064)
      cylinder(fixture, p.black, x, 0.344, s * 2.08, 0.045, 0.02)
    }
    box(fixture, p.orange, -1.14, 0.596, s * 0.885, 0.422, 0.343, 0.285, 0.041)
    box(fixture, p.silver, -1.14, 0.778, s * 0.885, 0.426, 0.108, 0.29)
    box(fixture, p.silver, 0.26, 0.131, s * 2.438, 1.13, 0.124, 0.03)
  }
  shade(fixture, 0.09, 0.46, 0, 5.4, 4.4, 0.78)
  shade(fixture, 0, 0.016, 0, 6.8, 5.9, 0.94)
  batch(fixture)
  unit.root.position.set(0.13, 1.852, 0)
  fixture.add(unit.root)
  for (const i of [-2, -1, 1, 2, 3]) {
    const pallet = fixture.clone()
    pallet.position.x = i * pitch
    // Do not render the windings and hidden control board on distant units.
    pallet.traverse((o) => {
      if (o.name === 'rotor' || o.name === 'board') o.visible = false
    })
    line.add(pallet)
  }
  return line
}

function station(root: T.Group, p: Finish, x: number) {
  const gantry = group(root, x)
  const indicator = luminous('#43ffcb')
  const fixed = group(gantry)
  const column = group(fixed, 0, 0, -3.714)
  box(column, p.steel, 0, 2.262, 0, 0.806, 9.54, 0.61)
  box(column, p.black, 0, 3.33, 0.327, 0.573, 6.96, 0.122)
  for (const s of [-1, 1]) {
    cylinder(column, p.silver, s * 0.28, 3.44, 0.464, 0.064, 6.87)
    box(column, p.orange, s * 0.444, 5.9, 0, 0.12, 2.11, 0.74)
    box(column, p.blue, s * 0.53, 6.91, 1.56, 0.258, 0.41, 5.59)
    for (let j = 0; j < 10; j++) box(column, p.steel, s * 0.682, 6.92, -0.94 + 0.56 * j, 0.09, 0.115, 0.187)
  }
  box(column, p.black, 0, 6.92, 1.56, 0.966, 0.62, 5.71)
  box(column, p.ivory, 0, 6.668, 3.714, 1.85, 0.817, 1.74)
  box(column, p.black, 0, 6.207, 3.714, 1.566, 0.131, 1.68)
  for (const s of [-1, 1]) {
    cylinder(fixed, p.silver, s * 0.51, 5.85, 0, 0.097, 1.44)
    box(fixed, p.warm, s * 1.61, 6.68, -1.623, 1.63, 0.11, 0.11)
  }
  cylinder(fixed, p.steel, 0, 5.811, 0, 0.311, 1.63)
  box(fixed, p.black, 2.242, 1.162, -2.947, 0.51, 4.36, 0.431)
  box(fixed, p.steel, 2.242, 1.162, -2.677, 0.266, 4.19, 0.13)
  box(fixed, p.blue, 2.242, 2.599, -2.46, 0.92, 1.084, 0.41)
  for (let i = 0; i < 4; i++) box(fixed, p.black, 2.24, 2.386 + i * 0.168, -2.248, 0.57, 0.066, 0.028)
  cylinder(fixed, p.steel, 2.242, 3.361, -2.78, 0.084, 0.886)
  const lamp = group(fixed, 2.242, 3.77, -2.78)
  cylinder(lamp, p.black, 0, 0, 0, 0.209, 0.154)
  cylinder(lamp, indicator, 0, 0.348, 0, 0.186, 0.556)
  cylinder(lamp, p.black, 0, 0.706, 0, 0.209, 0.115)
  for (let j = 0; j < 13; j++) box(fixed, indicator, -3.46 + j * 0.576, -0.227, 3.021, 0.319, 0.071, 0.022)
  batch(fixed)
  const glow = halo(gantry, '#8effd1', 2.24, 4.1, -2.586, 2.3, 0.57)
  const spill = new T.PointLight('#29ffba', 9, 8)
  spill.position.set(1.544, 3.845, -1.494)
  gantry.add(spill)
  const head = group(gantry)
  box(head, p.orange, 0, 0.188, 0, 1.887, 0.438, 1.473, 0.084)
  box(head, p.steel, 0, 0.561, 0, 1.433, 0.312, 1.325)
  box(head, p.black, 0, 0.911, 0, 1.11, 0.391, 1.13)
  for (const s of [-1, 1]) {
    box(head, p.black, s * 0.849, -0.266, 0, 0.228, 0.914, 1.344)
    box(head, p.silver, s * 0.849, -0.647, 0, 0.311, 0.269, 1.35)
    box(head, indicator, s * 0.846, -0.77, 0, 0.212, 0.08, 1.354)
  }
  for (let j = 0; j < 4; j++)
    box(head, p.black, -0.42 + j * 0.243, 0.174, 0.749, 0.086, 0.266, 0.018).rotation.z = -0.5
  cylinder(head, p.black, 0, -0.226, 0, 0.374, 0.563)
  cylinder(head, p.silver, 0, -0.51, 0, 0.393, 0.095)
  cylinder(head, indicator, 0, -0.559, 0, 0.246, 0.04)
  batch(head)
  const safe = new T.Color('#44efc8')
  const warning = new T.Color('#ff9d16')
  const stop = new T.Color('#ff3626')
  return (t: number, offset: number) => {
    const amber = ease(t, 0.405 + offset, 0.509 + offset)
    const red = ease(t, 0.608 + offset, 0.683 + offset)
    const flash = red * (0.5 + 0.5 * Math.cos(t * 38))
    indicator.color
      .copy(safe)
      .lerp(warning, amber)
      .lerp(stop, red)
      .multiplyScalar(2.1 + flash * 1.65)
    glow.material.color.copy(indicator.color)
    glow.material.opacity = 0.4 + flash * 0.2
    spill.color.copy(indicator.color)
    spill.intensity = 2.1 + 3.1 * amber + 5.73 * red + 2.6 * flash
    head.position.y = 5.44 - 0.65 * ease(t, 0.657, 0.901)
  }
}
export function factory(env: T.Texture) {
  const rig = studio(env)
  const { world, root, key, rim, view, light } = rig
  world.fog = new T.FogExp2('#283a46', 0.042)
  world.background = new T.Color('#243a49')
  world.environmentIntensity = 0.347
  key.color.set('#ffe3b6')
  key.intensity = 2.5
  rim.color.set('#a8dcff')
  rim.intensity = 2.66
  light([-4, 8, 2], [0, 0, 0], 11)
  const p = palette()
  hall(root, p)
  track(root, p)
  const pallets = train(root, p)
  const stations = Array.from({ length: 7 }, (_, i) => station(root, p, (i - 3) * pitch))
  return {
    ...rig,
    set(t: number) {
      const braking = T.MathUtils.clamp((t - 0.411) / 0.288, 0, 1)
      const x = pitch * (Math.min(t, 0.411) - 0.411 - 0.144 * (1 - braking) ** 2) * 2
      pallets.position.x = x
      stations.forEach((s, i) => s(t, (i - 3) * 0.033))
      const high = 1 - ease(t, -0.12, 0.514)
      const pull = ease(t, 0.02, 0.72)
      const focus = view(
        [
          x - 7.82 + 4.4 * pull - 0.8 * t - 3 * high,
          4.7 - 3.13 * pull + t + 2.31 * high,
          5.78 + 3.73 * pull - 2 * t + 6.6 * high,
        ],
        [x + 0.32 + 0.667 * pull + 3.04 * high, 2.12 + 0.355 * pull, -0.17],
        33 - 0.8 * t + 2 * high,
        0.031 - 0.048 * t,
      )
      return { focus: focus - 1.42 + 0.54 * pull - 1.3 * high, iris: 0.019, reveal: 0, exposure: 1.04 }
    },
  }
}
