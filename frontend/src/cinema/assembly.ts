import * as T from 'three'
import { pump } from '../pump'
import {
  batch,
  box,
  cylinder,
  ease,
  group,
  halo,
  lerp,
  luminous,
  mesh,
  paint,
  phase,
  pi,
  shade,
  type Setup,
} from './studio'

function precisionRotor(scene: T.Group, board: boolean) {
  const unit = pump()
  scene.add(unit.root)
  const index = board ? 5 : 3
  unit.parts.forEach(({ g }, i) => {
    g.visible = i === index
  })
  const part = unit.parts[index].g
  const lines = group(scene)
  const line = luminous('#58cebe')
  const thin = luminous('#487b85')
  for (let i = 0; i < 80; i++) {
    const a = (2 * pi * i) / 80
    const radius = board ? 1.32 : 1.55
    box(
      lines,
      i % 5 ? thin : line,
      Math.sin(a) * radius,
      Math.cos(a) * radius,
      -1,
      0.007,
      i % 5 ? 0.033 : 0.076,
      0.006,
    ).rotation.z = -a
  }
  batch(lines)
  const beam = group(scene)
  const scan = mesh(
    beam,
    new T.PlaneGeometry(0.112, board ? 2.54 : 1.9),
    new T.MeshBasicMaterial({
      color: '#53ffdc',
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  )
  box(beam, luminous('#bafff6'), 0, 0, 0.005, 0.006, board ? 2.54 : 1.9, 0.005)
  for (const s of [-1, 1]) halo(beam, '#67ffdd', 0, (board ? 1.27 : 0.95) * s, 0, 0.22, 0.85)
  return (t: number) => {
    part.rotation.x = (board ? 0.52 : 5.7) * t
    unit.root.position.x = board ? 0 : 0.18
    lines.rotation.z = -t * 0.73
    unit.root.rotation.y = board ? lerp(0.12, 1, ease(t, 0, 0.68)) + 0.21 * t : -0.48 + 0.92 * t
    unit.root.rotation.z = board ? 0.05 : lerp(-0.34, 0.14, ease(t, 0.06, 0.98))
    beam.visible = t > 0.12 && t < 0.84
    beam.position.set(lerp(-1.68, 1.68, ease(t, 0.12, 0.84)), 0, 1.18)
    scan.scale.x = 1 + 0.38 * Math.sin(19 * t)
  }
}
export const rotor: Setup = (root) => {
  const rotate = precisionRotor(root, false)
  return (t, camera, phone) => {
    rotate(t)
    camera([0, 0.02, 0], [-0.515, 0.35, 1.28], phone ? 3.15 : 4.85, lerp(2.4, 3.8, ease(t, 0.02, 0.57)))
  }
}
export const board: Setup = (root) => {
  const rotate = precisionRotor(root, true)
  return (t, camera, phone) => {
    rotate(t)
    camera([0, 0.04, 0], [-0.886, 0.42, 1.12], phone ? 3.44 : 4.9, lerp(2.36, 3.6, ease(t, 0, 0.56)))
  }
}

function conveyor(root: T.Group) {
  const fixed = group(root)
  const iron = paint('#1e3241', 0.58, 0.5)
  const dark = paint('#0c1a21', 0.24, 0.42)
  const stainless = paint('#a9b5b6', 0.79, 0.32)
  const rollers = paint('#516875', 0.66, 0.47)
  const alert = luminous('#ff654a')
  const black = paint('#111b21')
  const yellow = paint('#fda531')
  const rails = group(root)
  for (let i = -32; i <= 32; i++) cylinder(fixed, rollers, i * 0.56, -0.288, 0, 0.263, 4.27, 'z')
  box(fixed, dark, 0, -0.61, 0, 36, 0.12, 4.2)
  for (const sign of [-1, 1]) {
    box(fixed, iron, 0, -0.58, 2.29 * sign, 36, 1.02, 0.37)
    box(fixed, stainless, 0, -0.059, 2.29 * sign, 36, 0.039, 0.41)
    box(fixed, dark, 0, -0.31, 2.494 * sign, 36, 0.23, 0.055)
    for (let i = -31; i < 32; i++) {
      cylinder(fixed, stainless, i * 0.56, -0.73, 2.496 * sign, 0.081, 0.058, 'z')
      cylinder(fixed, dark, i * 0.56, -0.73, 2.527 * sign, 0.036, 0.01, 'z')
      box(rails, alert, i * 0.56, -0.306, 2.526 * sign, 0.456, 0.082, 0.041)
    }
    for (let i = -3; i <= 3; i++) {
      box(fixed, iron, i * 4.8, -1.59, 2.23 * sign, 0.4, 1.25, 0.4)
      box(fixed, yellow, i * 4.8, -0.81, 2.5 * sign, 1.11, 0.345, 0.013)
      for (let j = 0; j < 4; j++)
        box(fixed, black, i * 4.8 - 0.39 + j * 0.25, -0.81, 2.51 * sign, 0.113, 0.36, 0.016).rotation.z =
          -0.42
    }
  }
  const lamp = group(fixed, 2.41, 0, -2.16)
  cylinder(lamp, dark, 0, 1.31, 0, 0.089, 2.61)
  cylinder(lamp, dark, 0, 2.6, 0, 0.209, 0.14)
  cylinder(lamp, dark, 0, 3.18, 0, 0.198, 0.09)
  cylinder(lamp, alert, 0, 2.9, 0, 0.178, 0.49)
  const spot = halo(root, '#ff5533', 2.41, 2.9, -1.99, 2.05, 0.72)
  const glow = new T.PointLight('#ff3725', 7, 4.9)
  glow.position.set(2.32, 2.61, -1.38)
  root.add(glow)
  const runners = group(root)
  for (let i = -5; i < 6; i++) {
    for (let s of [-1, 1]) {
      const mark = group(runners, i * 2, 0.007, s * 1.94)
      for (let j = 0; j < 2; j++) box(mark, alert, j * 0.25, 0, 0, 0.097, 0.012, 0.22).rotation.y = -0.43
    }
  }
  batch(fixed)
  batch(rails)
  batch(runners)
  return (travel: number, t: number, go: boolean) => {
    alert.color.set(go ? '#6cffe2' : '#ff6549')
    glow.color.set(go ? '#14dcc2' : '#ff3725')
    spot.material.color.copy(glow.color)
    spot.material.opacity = go ? 0.61 : 0.56 + 0.25 * Math.sin(t * 35)
    runners.position.x = travel % 2
  }
}
function carton(root: T.Group) {
  const kraft = paint('#d39252', 0, 0.82)
  const side = paint('#c88849', 0, 0.82)
  const seam = paint('#e9b673', 0.04, 0.47)
  const ink = paint('#503322', 0, 0.9)
  const white = paint('#f4eee0')
  const wrap = group(root)
  const panels: T.Group[] = [],
    flaps: T.Group[] = []
  const width = 4.18,
    height = 3.46,
    depth = 3.67
  box(wrap, kraft, 0, 0.027, 0, width, 0.054, depth)
  const seal = group(wrap, -width / 2, height + 0.099, 0)
  box(seal, seam, width / 2, 0, 0, width, 0.025, 0.44)
  for (let i = 0; i < 4; i++) {
    const broad = i % 2 === 0,
      span = broad ? width : depth
    const front = group(wrap)
    front.rotation.y = (i * pi) / 2
    const pivot = group(front, 0, 0.045, (broad ? depth : width) * 0.5)
    box(pivot, broad ? kraft : side, 0, height * 0.5, 0, span - 0.016, height, 0.055)
    const hinge = group(pivot, 0, height, 0)
    const flap = broad ? depth * 0.49 : width * 0.32
    box(hinge, broad ? kraft : side, 0, flap * 0.5, 0, span - 0.032, flap, 0.05)
    if (i === 0) {
      box(pivot, white, -0.698, 1.74, 0.044, 1.92, 1.24, 0.018)
      for (let i = 0; i < 26; i++) {
        box(pivot, ink, -1.52 + i * 0.062, 1.56, 0.058, 0.013 + ((i * 3) % 5) * 0.009, 0.45, 0.012)
      }
      for (let i = 0; i < 3; i++) box(pivot, ink, -1.12, 2.17 - i * 0.119, 0.059, 0.79, 0.05, 0.01)
      for (const x of [0.973, 1.42]) {
        box(pivot, ink, x, 1.056, 0.045, 0.089, 0.568, 0.02)
        for (const s of [-1, 1])
          box(pivot, ink, x + s * 0.074, 1.245, 0.046, 0.078, 0.28, 0.021).rotation.z = (s * pi) / 4
      }
      box(pivot, ink, 1.19, 0.67, 0.045, 0.896, 0.077, 0.022)
    }
    panels.push(pivot)
    flaps.push(hinge)
  }
  return (t: number) => {
    const build = ease(t, 0, 0.21)
    wrap.position.y = lerp(-0.4, 0.01, build)
    wrap.scale.setScalar(Math.max(0.001, build))
    panels.forEach((g, i) => {
      const front = i % 2 === 0
      g.rotation.x = (1 - ease(t, front ? 0.28 : 0.19, front ? 0.59 : 0.51)) * 0.94
      flaps[i].rotation.x = (-pi / 2) * ease(t, front ? 0.58 : 0.49, front ? 0.78 : 0.67)
      flaps[i].position.y = height - (front ? 0 : 0.061)
    })
    seal.scale.x = Math.max(0.001, ease(t, 0.73, 0.85))
    seal.visible = t > 0.73
  }
}
export const short: Setup = (root) => {
  const belt = conveyor(root)
  const assembly = pump()
  root.add(assembly.root)
  const ghost = group(root)
  // Real strokes keep the warning legible at any pixel density, including mobile.
  const dim = luminous('#ff9459')
  dim.transparent = true
  dim.depthWrite = false
  const size = [4.24, 3.54, 3.71]
  for (let axis = 0; axis < 3; axis++) {
    const length = size[axis]
    const n = Math.floor(length / 0.32)
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        for (let i = 0; i < n; i++) {
          const centre = [0, 0, 0],
            span = [0.035, 0.035, 0.035]
          centre[(axis + 1) % 3] = (a * size[(axis + 1) % 3]) / 2
          centre[(axis + 2) % 3] = (b * size[(axis + 2) % 3]) / 2
          centre[axis] = ((i + 0.5) / n - 0.5) * length
          span[axis] = (0.67 * length) / n
          box(ghost, dim, centre[0], centre[1], centre[2], span[0], span[1], span[2])
        }
  }
  batch(ghost)
  ghost.position.y = 1.76
  const shadow = shade(root, 0, 0.024, 0, 5.1, 3.92, 0.8)
  const red = new T.PointLight('#ff6d36', 0, 4)
  red.position.set(0.66, 2.03, 1.46)
  root.add(red)
  return (t, camera, phone) => {
    const settle = ease(t, 0.22, 0.59)
    assembly.position(1 - settle)
    assembly.root.rotation.y = 0.08 - 0.18 * settle
    assembly.root.position.set(0, lerp(2.25, 1.534, settle), 0)
    ghost.visible = t > 0.5
    ghost.scale.setScalar(0.91 + 0.09 * ease(t, 0.51, 0.68))
    dim.opacity = ease(t, 0.5, 0.68) * (0.78 + 0.18 * Math.cos(36 * t))
    red.intensity = ease(t, 0.5, 0.73) * 1.8
    shadow.scale.x = 1.55 - 0.55 * settle
    belt(1 - settle, t, false)
    camera(
      [0, 1.6, 0],
      [-0.86 + 0.44 * t, 0.57 + 0.14 * t, 1.46],
      lerp(phone ? 10.3 : 12.4, phone ? 7 : 10.1, ease(t, 0.2, 0.77)),
      7.75,
    )
  }
}
export const pack: Setup = (root) => {
  const belt = conveyor(root)
  const parcel = group(root)
  const assembly = pump()
  assembly.position(0)
  assembly.root.rotation.y = -0.095
  assembly.root.position.set(0, 1.61, 0)
  parcel.add(assembly.root)
  shade(parcel, 0, 0.023, 0, 5.5, 4.6, 0.8)
  const close = carton(parcel)
  const next = group(root)
  const nextBox = carton(next)
  nextBox(1)
  shade(next, 0, 0.023, 0, 5.5, 4.6, 0.8)
  return (t, camera, phone) => {
    close(t)
    assembly.root.visible = t < 0.755
    const travel = 3.93 * phase(t, 0.777, 1) ** 2
    parcel.position.x = travel
    next.position.x = travel - 8
    belt(travel, t, t > 0.3)
    camera(
      [travel * 0.23, 1.43, 0],
      [-0.32 + t * 0.84, 1.16 - 0.58 * t, 1.29],
      phone ? 7.2 : 11.2,
      lerp(8.7, 7.88, ease(t)),
    )
  }
}
