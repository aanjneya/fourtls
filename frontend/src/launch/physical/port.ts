import * as T from 'three'
import { batch, box, cylinder, ease, group, halo, lerp, luminous, paint, shade } from '../../cinema/studio'
import { grit, studio } from './studio'

function palette() {
  return {
    black: paint('#10181d', 0.25, 0.5),
    tire: paint('#171a1c', 0.06, 0.74),
    steel: paint('#435360', 0.68, 0.37),
    white: paint('#e2e5e2', 0.28, 0.31),
    chrome: paint('#ccd6d7', 0.87, 0.26),
    glass: paint('#183245', 0.68, 0.22),
    teal: paint('#006b76', 0.23, 0.42),
    ivory: paint('#beb7a8', 0.22, 0.44),
    rust: paint('#aa4228', 0.33, 0.58),
    blue: paint('#214163', 0.19, 0.43),
    amber: paint('#ff9925', 0.25, 0.44),
    lamp: luminous('#fff5d5'),
    tail: luminous('#ff5929'),
    stripe: paint('#e7c989', 0.06, 0.83),
  }
}
type Finish = ReturnType<typeof palette>
function container(root: T.Group, p: Finish, finish: T.Material, detailed = false) {
  const c = group(root)
  box(c, finish, 0, 1.3, 0, 11.86, 2.52, 2.33)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 42; i++) box(c, finish, -5.75 + i * 0.28, 1.3, s * 1.173, 0.12, 2.46, 0.06)
    for (const y of [0.07, 2.53]) box(c, finish, 0, y, 1.174 * s, 12, 0.14, 0.12)
    for (const x of [-5.934, 5.934]) {
      box(c, finish, x, 1.3, 1.159 * s, 0.135, 2.6, 0.15)
      for (const y of [0.09, 2.51]) box(c, p.steel, x, y, s * 1.16, 0.154, 0.18, 0.166)
    }
    if (!detailed) continue
    for (const x of [5.48, -5.48]) {
      box(c, p.amber, x, 2.22, 1.21 * s, 0.31, 0.29, 0.02)
      box(c, p.white, x, 0.41, 1.21 * s, 0.36, 0.19, 0.02)
    }
    box(c, p.white, 4.58, 1.86, s * 1.21, 1.22, 0.48, 0.02)
    for (let i = 0; i < 16; i++)
      box(c, p.black, 4.08 + 0.066 * i, 1.86, s * 1.224, 0.013 + 0.012 * (i % 3), 0.31, 0.01)
    for (const x of [-5.99, 5.99]) {
      box(c, finish, x, 1.3, 0.57 * s, 0.11, 2.47, 1.11)
      for (const z of [0.22, 0.89]) cylinder(c, p.chrome, x * 1.011, 1.3, z * s, 0.023, 2.5)
    }
  }
  if (detailed) for (let i = 0; i < 42; i++) box(c, finish, -5.75 + i * 0.28, 2.572, 0, 0.112, 0.037, 2.32)
  return c
}

function truck(root: T.Group, p: Finish) {
  // ISO trailer and cab, facing along +X. Axles are animated by distance.
  const body = group(root),
    rigid = group(body)
  box(rigid, p.steel, 1.23, 0.78, 0, 14.7, 0.34, 1.63)
  box(rigid, p.black, 1.24, 0.79, 0, 14.7, 0.39, 1.8)
  box(rigid, p.black, -6.02, 0.68, 0, 0.24, 0.21, 2.52)
  box(rigid, p.amber, -6.15, 0.66, 0, 0.024, 0.14, 0.481)
  box(rigid, p.steel, 0, 1.14, 0, 12.19, 0.24, 2.46)
  container(rigid, p, p.teal, true).position.y = 1.26
  const cab = group(rigid, 7.56, 0, 0)
  box(cab, p.white, 0, 1.77, 0, 2.35, 1.65, 2.47, 0.16)
  box(cab, p.glass, 0.02, 2.65, 0, 2.37, 1.15, 2.49, 0.18)
  box(cab, p.white, 0, 3.346, 0, 2.36, 0.4, 2.48, 0.142)
  box(cab, p.white, -0.11, 3.65, 0, 2.08, 0.56, 2.35, 0.22)
  box(cab, p.white, -0.86, 2.62, 0, 0.62, 1.85, 2.5, 0.1)
  box(cab, p.black, 1.155, 1.39, 0, 0.087, 1.28, 1.98, 0.034)
  box(cab, p.white, 1.08, 0.754, 0, 0.23, 0.57, 2.46, 0.056)
  box(cab, p.black, 1.201, 0.71, 0, 0.03, 0.24, 1.48)
  box(cab, p.black, 1.205, 3.187, 0, 0.16, 0.135, 2.25)
  box(cab, p.chrome, 1.202, 2.16, 0, 0.018, 0.036, 2.09)
  for (let i = -2; i <= 2; i++) box(cab, p.amber, 1.184, 3.29, i * 0.494, 0.059, 0.044, 0.18)
  for (let i = 0; i < 7; i++) box(cab, p.steel, 1.208, 1.13 + 0.117 * i, 0, 0.033, 0.043, 1.83 - 0.052 * i)
  box(cab, p.chrome, 1.216, 1.93, 0, 0.034, 0.07, 1.8)
  box(cab, p.white, 1.234, 1.37, 0, 0.041, 0.19, 0.516)
  box(cab, p.black, 1.26, 1.37, 0, 0.014, 0.134, 0.435)
  const wheels: T.Group[] = []
  for (const s of [-1, 1]) {
    box(cab, p.black, -0.6, 1.573, s * 1.24, 0.014, 0.958, 0.008)
    box(cab, p.black, 0.902, 1.59, s * 1.24, 0.013, 0.909, 0.008)
    box(cab, p.white, 1.047, 2.616, s * 1.139, 0.17, 1.256, 0.19, 0.045).rotation.z = 0.055
    box(cab, p.teal, 0, 1.43, s * 1.232, 2.16, 0.163, 0.048)
    box(cab, p.black, -0.42, 1.933, 1.24 * s, 0.24, 0.055, 0.038)
    box(cab, p.steel, 0.86, 2.81, s * 1.37, 0.06, 0.073, 0.51)
    box(cab, p.black, 0.82, 2.63, s * 1.56, 0.258, 0.49, 0.18, 0.075)
    box(cab, p.lamp, 1.205, 0.83, s * 0.98, 0.045, 0.112, 0.31)
    box(cab, p.lamp, 1.208, 0.725, s * 1.117, 0.04, 0.109, 0.064)
    halo(cab, '#ffdea5', 1.282, 0.831, s * 0.97, 1.69, 0.55)
    box(cab, p.black, -0.43, 1.012, s, 1.21, 0.17, 0.48)
    box(cab, p.chrome, -0.98, 0.784, s, 0.33, 0.13, 0.43)
    for (let i = 0; i < 3; i++) box(cab, p.black, -0.845, 1.802 + i * 0.11, s * 1.24, 0.346, 0.044, 0.018)
    box(cab, p.black, -0.352, 0.503, s * 0.822, 1.16, 0.68, 0.341)
    for (let i = 0; i < 3; i++) box(cab, p.chrome, -0.598, 0.36 + i * 0.224, s * 1.068, 0.517, 0.059, 0.26)
    cylinder(cab, p.steel, -2.81, 0.68, s * 0.95, 0.314, 1.476, 'x')
    for (let i = 0; i < 3; i++) cylinder(cab, p.black, -3.38 + 0.559 * i, 0.68, s * 0.95, 0.323, 0.064, 'x')
    box(rigid, p.black, -4, 0.984, s * 1.033, 3.398, 0.1, 0.414)
    box(rigid, p.black, -5.61, 0.617, s * 1.033, 0.056, 0.816, 0.381)
    for (let i = 0; i < 24; i++)
      box(rigid, i % 2 ? p.white : p.rust, -5.75 + i * 0.5, 1.151, s * 1.24, 0.42, 0.072, 0.032)
    box(rigid, p.tail, -6.122, 0.85, s * 0.9, 0.066, 0.135, 0.38)
    box(rigid, p.steel, 0.28, 0.785, s * 1.06, 5.7, 0.17, 0.09)
    box(rigid, p.steel, 0.28, 0.52, s * 1.06, 5.7, 0.17, 0.09)
    for (const x of [-5.04, -3.96, -2.88, 3.49, 7.863]) {
      shade(body, x, 0.027, s * 1.053, 1.66, 1.13, 0.97)
      cylinder(rigid, p.black, x, 0.5, 0, 0.126, 2.23, 'z')
      const wheel = group(body, x, 0.503, s * 1.053)
      cylinder(wheel, p.tire, 0, 0, 0, 0.5, 0.38, 'z')
      cylinder(wheel, p.black, 0, 0, s * 0.188, 0.417, 0.044, 'z')
      cylinder(wheel, p.chrome, 0, 0, s * 0.21, 0.314, 0.048, 'z')
      cylinder(wheel, p.steel, 0, 0, s * 0.237, 0.26, 0.033, 'z')
      cylinder(wheel, p.chrome, 0, 0, s * 0.26, 0.104, 0.05, 'z')
      // Five apertures keep the rolling direction legible in a 24 fps cut.
      for (let i = 0; i < 5; i++) {
        const a = (i * 2 * Math.PI) / 5
        cylinder(wheel, p.black, 0.207 * Math.cos(a), 0.207 * Math.sin(a), s * 0.26, 0.036, 0.03, 'z')
      }
      batch(wheel)
      wheels.push(wheel)
    }
  }
  batch(rigid)
  shade(body, 1, 0.022, 0, 22, 4.46, 0.92)
  shade(body, 1, 0.023, 0, 18, 3.08, 0.93)
  const light = new T.PointLight('#ffdf9a', 5, 4.8)
  light.position.set(9.3, 0.78, 0.25)
  body.add(light)
  return (distance: number) => {
    body.position.x = distance
    wheels.forEach((w) => (w.rotation.z = -distance / 0.5))
  }
}

function yard(root: T.Group, p: Finish) {
  const set = group(root)
  const asphalt = paint('#373a40', 0.09, 0.61)
  asphalt.bumpMap = grit(42, 40)
  asphalt.bumpScale = 0.003
  box(set, asphalt, 0, -0.2, 0, 170, 0.4, 150)
  for (const s of [-1, 1]) {
    box(set, p.stripe, 0, 0.005, s * 3.32, 120, 0.01, 0.101)
    box(set, p.stripe, 0, 0.005, s * 3.53, 120, 0.01, 0.047)
    for (let i = -16; i <= 15; i++) {
      box(set, p.white, i * 3.9, 0.005, s * 2.42, 2.02, 0.01, 0.106)
      if (s > 0)
        for (let j = 0; j < 4; j++)
          box(set, p.stripe, i * 3.9 + j * 0.975, 0.005, s * 4.85, 0.23, 0.01, 2.5).rotation.y = -0.63 * s
      box(set, p.black, i * 3.9, 0.008, s * 2.995, 3.73, 0.014, 0.026)
    }
  }
  const colors = [p.blue, p.rust, p.ivory, p.teal, p.steel]
  for (let row = 0; row < 5; row++)
    for (let i = -4; i <= 4; i++) {
      const count = i >= 0 ? 1 + (row % 2) : 1 + (Math.abs(i * 11 + row * 7 + 1) % 2)
      for (let j = 0; j < count; j++) {
        const c = container(set, p, colors[(i + 5 + j * 3 + row * 2) % 5])
        c.position.set(12.32 * i + (row % 2) * 2.1, j * 2.64, -10.4 - row * 3.25)
      }
    }
  for (const x of [-39, -20, -2, 18, 40]) {
    const crane = group(set, x, 0, -26)
    const shape = p.rust
    for (const side of [-1, 1]) {
      for (const z of [-5, 5]) {
        box(crane, shape, side * 4, 7.3, z, 0.81, 15.2, 0.96).rotation.z = side * 0.076
        box(crane, shape, side * 4.43, 0.733, z, 1.4, 1.4, 5.8)
        box(crane, shape, side * 3.67, 10.03, 0, 0.37, 14, 0.36).rotation.x = 0.74
      }
      box(crane, shape, side * 3.5, 15, -9, 0.82, 1.19, 42)
      box(crane, p.ivory, side * 3.5, 20, 1, 0.72, 10, 0.63)
      box(crane, p.rust, side * 3.5, 20, 4, 0.72, 11.05, 0.63).rotation.x = -0.58
      for (const z of [-28, -22, -12, 11]) {
        const wire = box(crane, p.steel, side * 3.5, 20, (z + 1) / 2, 0.078, Math.hypot(z - 1, 10), 0.078)
        wire.rotation.x = -Math.atan((z - 1) / 10)
      }
      for (let i = 0; i < 32; i++) box(crane, p.ivory, side * 3.5, 15.871, 11 - i * 1.29, 0.032, 1.14, 0.033)
      box(crane, p.steel, side * 3.5, 16.42, -9, 0.077, 0.071, 41.55)
    }
    box(crane, shape, 0, 24.5, 1, 7, 0.66, 0.66)
    box(crane, p.ivory, 0, 17, 7, 5.98, 3.2, 6)
    box(crane, p.glass, 0, 17.4, 10, 5.5, 0.63, 0.079)
    box(crane, p.steel, 0, 14, -3, 7.2, 1.42, 4.8)
    for (let i = 0; i < 5; i++) box(crane, shape, 0, 14.51, -24 + 7 * i, 7, 0.52, 0.42)
  }
  for (let i = -5; i <= 5; i++) {
    const post = group(set, i * 11.87, 0, -7.94)
    cylinder(post, p.steel, 0, 4, 0, 0.081, 8)
    box(post, p.chrome, 0, 7.94, 0.76, 0.14, 0.111, 1.72)
    box(post, p.steel, 0, 7.91, 1.58, 1.55, 0.161, 0.37)
    box(post, p.lamp, 0, 7.811, 1.58, 1.4, 0.046, 0.33)
    halo(post, '#ffcc7b', 0, 7.79, 1.63, 2.22, 0.32)
    for (let j = 0; j < 6; j++)
      cylinder(post, j % 2 ? p.black : p.amber, 0, 0.17 + j * 0.328, 0, 0.165, 0.314)
  }
  batch(set)
}

function dusk(root: T.Group) {
  const sky = new T.Mesh(
    new T.SphereGeometry(195, 48, 20),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
      fragmentShader: `
      varying vec3 ray;
      void main(){
        vec3 dir=normalize(ray);
        float sun=distance(dir,normalize(vec3(-.77,.314,-1.)));
        vec3 haze=mix(vec3(1.,.51,.224),vec3(.143,.24,.34),smoothstep(.0,.43,dir.y));
        haze+=vec3(1.,.55,.211)*(.075/(.035+sun*sun)+7.*(1.-smoothstep(.028,.03,sun)));
        gl_FragColor=vec4(haze,1.);
      }
    `,
    }),
  )
  root.add(sky)
  return sky
}

export function terminal(env: T.Texture) {
  const rig = studio(env)
  const { root, world, camera, view, key, rim, light } = rig
  const p = palette()
  world.environmentIntensity = 0.655
  world.fog = new T.Fog('#f9c49d', 16, 64)
  const sky = dusk(root)
  yard(root, p)
  const drive = truck(root, p)
  const other = group(root, 0, 0, -5.39)
  const move = truck(other, p)
  other.rotation.y = Math.PI
  key.color.set('#ffd2a1')
  key.intensity = 5.1
  key.shadow.normalBias = 0.019
  rim.color.set('#c8dff8')
  rim.intensity = 1.18
  rim.position.set(5, 2, 6)
  return {
    ...rig,
    set(t: number) {
      const x = -19 + 36 * t
      drive(x)
      move(-17 + 30 * t)
      light([x - 9, 11, -18], [x, 0, 0], 17)
      const dive = ease(t, -0.14, 0.64)
      const track = ease(t, 0.47, 1.16)
      const focus = view(
        [
          x + lerp(-8.8, 11.66, dive) + 2.6 * track,
          lerp(25.3, 0.898, dive) + 1.4 * track,
          lerp(20.8, 11.67, dive) - 4.17 * track,
        ],
        [x + lerp(-0.6, 4.1, dive) + 2.12 * track, 2.44, 0],
        lerp(38, 36, dive) + 0.93 * track,
        -0.065 * (1 - dive) + 0.012 * track,
      )
      sky.position.copy(camera.position)
      return { focus: focus - 1.6, iris: 0.008, reveal: ease(t, 0.599, 0.984), exposure: 0.896 }
    },
  }
}
