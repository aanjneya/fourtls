import * as T from 'three'
import {
  batch,
  box,
  cylinder,
  ease,
  group,
  halo,
  lerp,
  luminous,
  marking,
  paint,
  phase,
  pi,
  shade,
  type Setup,
} from './studio'

function palette() {
  return {
    black: paint('#131e27', 0.13),
    frame: paint('#2a4152', 0.7),
    rim: paint('#a8b8b7', 0.82, 0.31),
    yellow: paint('#ffae27', 0.34, 0.32),
    rubber: paint('#0c151c', 0, 0.86),
    ivory: paint('#dfeeea', 0.51, 0.3),
    glass: paint('#173344', 0.64, 0.15),
    blue: paint('#263e52', 0.41),
    red: paint('#b44628', 0.3),
    sea: paint('#007c76', 0.36, 0.33),
    paper: paint('#cd8a54', 0, 0.7),
    tape: paint('#efbe7b', 0, 0.63),
    lamp: luminous('#fff5cc'),
    alert: luminous('#ff9128'),
    rear: luminous('#ff5144'),
  }
}
type Palette = ReturnType<typeof palette>
function container(root: T.Group, p: Palette, material: T.Material, serial = '') {
  const c = group(root)
  box(c, material, 0, 0.81, 0, 6, 1.56, 1.52)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 32; i++) box(c, material, -2.83 + i * 0.1825, 0.8, s * 0.774, 0.09, 1.45, 0.052)
    for (const y of [0.055, 1.565]) box(c, material, 0, y, s * 0.784, 6.08, 0.105, 0.082)
    for (const dir of [-1, 1]) {
      box(c, material, dir * 2.965, 0.81, s * 0.775, 0.12, 1.59, 0.111)
      for (const y of [0.06, 1.56]) {
        box(c, p.rim, dir * 2.99, y, s * 0.79, 0.133, 0.122, 0.115)
        box(c, p.black, dir * 2.99, y, s * 0.851, 0.075, 0.05, 0.01)
      }
    }
  }
  for (let i = 0; i < 32; i++) box(c, material, -2.83 + i * 0.1825, 1.6, 0, 0.095, 0.03, 1.46)
  if (serial) {
    marking(c, serial, 0, 0.85, 0.82, 4, 0.53)
    for (const s of [-1, 1]) {
      box(c, p.yellow, s * 2.65, 1.435, 0.817, 0.32, 0.073, 0.02)
      box(c, p.ivory, s * 2.68, 0.375, 0.817, 0.27, 0.25, 0.02)
      for (let j = 0; j < 5; j++)
        box(c, p.black, s * 2.68 - 0.094 + j * 0.042, 0.375, 0.832, 0.014, 0.19, 0.012)
      for (const dir of [-1, 1]) {
        box(c, p.sea, 3.015 * dir, 0.8, s * 0.36, 0.04, 1.48, 0.67)
        for (let i = 0; i < 2; i++) {
          const z = s * (0.11 + i * 0.5)
          cylinder(c, p.rim, dir * 3.052, 0.81, z, 0.022, 1.53)
          for (const y of [0.18, 0.47, 0.97, 1.45]) box(c, p.frame, dir * 3.055, y, z, 0.075, 0.056, 0.073)
        }
      }
    }
  }
  return c
}

function truck(o: T.Group, p: Palette) {
  const rig = group(o)
  const fixed = group(rig)
  box(fixed, p.frame, -0.77, 0.69, 0, 8.15, 0.18, 1.34)
  box(fixed, p.rim, 0, 0.85, 0, 6.3, 0.14, 1.67)
  box(fixed, p.black, 0, 0.948, 0, 6.21, 0.06, 1.64)
  box(fixed, p.frame, 3.1, 0.44, 0, 0.12, 0.17, 1.62)
  const cabin = group(fixed, -4.18, 0, 0)
  box(cabin, p.ivory, 0, 1.29, 0, 1.7, 1.66, 1.67, 0.105)
  box(cabin, p.glass, -0.1, 1.875, 0, 1.59, 0.769, 1.73, 0.085)
  box(cabin, p.ivory, 0.57, 1.85, 0, 0.5, 1.08, 1.74, 0.06)
  box(cabin, p.ivory, 0.05, 2.38, 0, 1.77, 0.36, 1.79, 0.16)
  box(cabin, p.ivory, 0.23, 2.54, 0, 1.38, 0.33, 1.65, 0.16)
  box(cabin, p.black, -0.855, 1.11, 0, 0.078, 0.515, 1.27, 0.027)
  box(cabin, p.frame, -0.85, 0.56, 0, 0.15, 0.311, 1.74, 0.046)
  for (let j = 0; j < 6; j++) box(cabin, p.rim, -0.906, 0.92 + j * 0.078, 0, 0.04, 0.021, 1.16)
  box(cabin, p.sea, -0.907, 0.76, 0, 0.032, 0.105, 1.67)
  box(cabin, p.ivory, -0.91, 1.125, 0, 0.03, 0.17, 0.21)
  const wheels: T.Group[] = []
  for (const s of [-1, 1]) {
    box(cabin, p.sea, 0, 1.18, 0.843 * s, 1.64, 0.088, 0.045)
    box(cabin, p.ivory, -0.78, 1.881, 0.828 * s, 0.095, 0.73, 0.11, 0.025)
    box(cabin, p.black, -0.7, 1.79, 0.992 * s, 0.07, 0.07, 0.27)
    box(cabin, p.frame, -0.704, 1.788, 1.07 * s, 0.132, 0.307, 0.106, 0.045)
    box(cabin, p.black, 0.189, 1.346, 0.845 * s, 0.19, 0.047, 0.03)
    box(cabin, p.lamp, -0.948, 0.61, 0.613 * s, 0.05, 0.12, 0.42)
    halo(cabin, '#ffe9a4', -0.986, 0.61, 0.61 * s, 1.05, 0.68)
    box(cabin, p.alert, -0.72, 2.496, 0.65 * s, 0.075, 0.075, 0.16)
    box(fixed, p.rim, -1.02, 0.52, 0.65 * s, 2.35, 0.46, 0.34, 0.06)
    for (const x of [-1.97, -0.39]) box(fixed, p.frame, x, 0.52, 0.65 * s, 0.057, 0.48, 0.371)
    for (let i = 0; i < 15; i++)
      box(fixed, i % 2 ? p.alert : p.ivory, i * 0.414 - 2.94, 0.85, s * 0.842, 0.29, 0.069, 0.015)
    box(fixed, p.rear, 3.17, 0.45, 0.56 * s, 0.055, 0.107, 0.323)
    halo(fixed, '#ff5533', 3.24, 0.45, 0.55 * s, 0.68)
    for (const x of [-4.3, -2.63, 0.93, 1.76, 2.6]) {
      const w = group(rig, x, 0.399, 0.743 * s)
      cylinder(w, p.rubber, 0, 0, 0, 0.397, 0.287, 'z')
      cylinder(w, p.frame, 0, 0, 0.148 * s, 0.286, 0.043, 'z')
      cylinder(w, p.rim, 0, 0, 0.17 * s, 0.239, 0.045, 'z')
      cylinder(w, p.frame, 0, 0, 0.192 * s, 0.118, 0.043, 'z')
      for (let j = 0; j < 8; j++)
        cylinder(
          w,
          p.black,
          0.17 * Math.cos((j * pi) / 4),
          0.17 * Math.sin((j * pi) / 4),
          0.2 * s,
          0.029,
          0.03,
          'z',
        )
      batch(w)
      wheels.push(w)
    }
  }
  const lamp = new T.PointLight('#ffdf97', 12, 4)
  lamp.position.set(-5.96, 0.6, 0)
  rig.add(lamp)
  shade(rig, -0.8, 0.021, 0, 10.7, 2.94, 0.81)
  batch(fixed)
  return { rig, wheels }
}
function roadway(root: T.Group, p: Palette, dock: boolean) {
  const ground = group(root)
  box(ground, paint('#263643', 0.16, 0.65), 0, -0.071, 0, 105, 0.14, 95)
  const stripe = paint('#849293')
  for (const s of [-1, 1]) {
    box(ground, p.yellow, 0, 0.002, 2.114 * s, 106, 0.008, 0.052)
    box(ground, stripe, 0, 0.001, 2.291 * s, 106, 0.007, 0.035)
    for (let i = -16; i < 17; i++) {
      const x = i * 3.2
      box(ground, stripe, x, 0.003, s * 1.6, 1.47, 0.007, 0.048)
      if (!dock) {
        box(ground, p.frame, x, 0.16, s * 3.38, 3.15, 0.36, 0.25)
        box(ground, p.rim, x, 0.36, s * 3.38, 3.15, 0.047, 0.265)
        box(ground, p.lamp, x, 0.372, s * 3.38, 0.19, 0.044, 0.32)
        box(ground, p.blue, x, 0.17, s * 6.8, 3.1, 0.24, 6.4)
      } else {
        for (let j = 0; j < 8; j++)
          box(ground, p.yellow, x + j * 0.4, 0.002, 2.605 * s, 0.17, 0.008, 0.62).rotation.y = -pi / 4
      }
    }
  }
  for (let i = -17; i < 17; i++) box(ground, p.frame, i * 3, 0.001, 0, 0.021, 0.005, 35)
  batch(ground)
  return ground
}
function workLights(root: T.Group, p: Palette) {
  for (const x of [-13, -7, 4.7, 12, 17, 25]) {
    const lamp = group(root, x, 0, -4.65)
    cylinder(lamp, p.frame, 0, 2.8, 0, 0.073, 5.6)
    box(lamp, p.blue, 0, 5.58, 0, 0.174, 0.14, 1.16)
    box(lamp, p.lamp, 0, 5.58, 0.54, 1.33, 0.115, 0.25)
    halo(lamp, '#ffe09a', 0, 5.54, 0.6, 2.3, 0.62)
    for (let n = 0; n < 3; n++) box(lamp, p.yellow, 0, 0.2 + n * 0.32, 0, 0.18, 0.16, 0.175)
    const light = new T.PointLight('#ffc783', 18, 7)
    light.position.set(0, 4, 0.86)
    lamp.add(light)
  }
}
export const dock: Setup = (root, h) => {
  const p = palette()
  roadway(root, p, true)
  const port = group(root)
  for (let j = 0; j < 3; j++)
    for (let i = -3; i <= 3; i++) {
      const count = 1 + (Math.abs(i * 3 + j * 5) % 3)
      for (let level = 0; level < count; level++) {
        const c = container(port, p, [p.blue, p.red, p.frame, p.sea][(i + j + level + 6) % 4])
        c.position.set(i * 6.32 + (j % 2) * 1.5, level * 1.63, -6.5 - j * 1.93)
      }
    }
  for (const x of [-6.9, 6.9]) {
    box(port, p.yellow, x, 4.18, -3.39, 0.435, 8.35, 0.46)
    box(port, p.yellow, x, 7.88, 0, 0.47, 0.45, 8.1)
    for (let i = 0; i < 9; i++) box(port, p.black, x, 1.17 + i * 0.65, -3.113, 0.42, 0.12, 0.08)
    box(port, p.yellow, x, 0.28, -3.38, 1.18, 0.55, 1.08)
  }
  workLights(port, p)
  batch(port)
  const { rig, wheels } = truck(root, p)
  const cargo = container(rig, p, p.sea, h.focus.reference)
  batch(cargo)
  const hoist = group(root)
  for (const side of [-1, 1]) {
    box(hoist, p.yellow, 0, 0.07, side * 0.655, 6.1, 0.15, 0.19)
    for (let j = 0; j < 23; j++) {
      box(hoist, p.black, j * 0.263 - 2.89, 0.072, side * 0.757, 0.097, 0.139, 0.014).rotation.z = -0.49
    }
    for (const x of [-2.62, 2.62]) {
      box(hoist, p.yellow, x, 0.148, 0, 0.25, 0.244, 1.63)
      cylinder(hoist, p.black, x, 6.1, 0.58 * side, 0.019, 11.86)
      cylinder(hoist, p.rim, x + 0.08, 6.1, 0.58 * side, 0.011, 11.86)
      box(hoist, p.alert, x, 0.302, 0.684 * side, 0.112, 0.119, 0.122)
      halo(hoist, '#ff8b23', x, 0.339, 0.72 * side, 0.51, 0.91)
    }
  }
  batch(hoist)
  return (t, camera, portrait) => {
    const lowering = ease(t, 0.06, 0.65),
      release = ease(t, 0.68, 0.95)
    rig.position.x = -0.97 * phase(t, 0.82, 1) ** 2
    wheels.forEach((w) => (w.rotation.z = -rig.position.x / 0.399))
    cargo.position.y = 0.977 + 2.25 * (1 - lowering)
    cargo.rotation.z = 0.017 * Math.sin(t * 7) * (1 - lowering)
    hoist.position.y = cargo.position.y + 1.635 + release * 2.92
    hoist.rotation.z = cargo.rotation.z
    camera(
      [lerp(0.05, -0.86, ease(t, 0, 0.73)), lerp(3.84, 1.49, ease(t, 0.02, 0.83)), 0],
      [-0.23 - 0.67 * t, 0.32 + 0.24 * t, 1],
      (portrait ? 9.8 : 8.6) + 3.6 * ease(t, 0.01, 0.68),
      6.1 + 0.96 * lowering,
    )
  }
}
export const transit: Setup = (root, h) => {
  const p = palette()
  const ground = roadway(root, p, false)
  workLights(ground, p)
  const { rig, wheels } = truck(root, p)
  const cartons = group(rig, 0, 1.01, 0)
  for (let x = 0; x < 8; x++)
    for (let y = 0; y < 3; y++)
      for (let z = 0; z < 3; z++) {
        const a = -2.59 + x * 0.745,
          b = 0.273 + y * 0.544,
          c = -0.54 + z * 0.54
        box(cartons, p.paper, a, b, c, 0.723, 0.53, 0.527)
        box(cartons, p.tape, a, b, c, 0.12, 0.539, 0.529)
        if (z === 2) box(cartons, p.ivory, a + 0.203, b + 0.064, c + 0.265, 0.164, 0.125, 0.006)
      }
  for (const dir of [-1, 1]) box(cartons, p.ivory, 3.02 * dir, 0.831, 0, 0.058, 1.681, 1.7)
  box(cartons, p.sea, 0, 0.831, -0.81, 6.04, 1.68, 0.052)
  box(cartons, p.ivory, 0, 1.7, 0, 6.16, 0.064, 1.72)
  batch(cartons)
  const curtain = group(rig, 3.05, 1.85, 0.861)
  box(curtain, p.sea, -3.06, 0, 0, 6.12, 1.685, 0.038)
  const tag = marking(curtain, h.priority?.supplier || '', -3.1, 0, 0.03, 4.36, 0.63)
  for (let j = 0; j < 16; j++) box(curtain, p.rim, -j * 0.392 - 0.089, -0.763, 0.02, 0.11, 0.115, 0.04)
  batch(curtain)
  return (t, camera) => {
    ground.position.x = 28 * t - 15
    wheels.forEach((w) => (w.rotation.z = (28 * t) / 0.399))
    tag.visible = t < 0.325
    curtain.scale.x = 1 - 0.986 * ease(t, 0.31, 0.59)
    camera([-0.76, 1.29, 0], [-1.28 + 1.42 * t, 0.46 - 0.17 * t, 1.25], 12.31 - t * 0.91, 6.4)
  }
}
