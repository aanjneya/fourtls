// Procedural plant and harbor adapted from the team’s Walter One Letter scene.
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
const V = (...a) => new T.Vector3(...a),
  pi = Math.PI
const r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
r.setSize(1920, 1080)
r.shadowMap.enabled = true
r.shadowMap.type = T.PCFShadowMap
r.toneMapping = T.ACESFilmicToneMapping
r.toneMappingExposure = 1.02
const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(42, 16 / 9, 0.06, 475),
  env = new T.PMREMGenerator(r)
scene.environment = env.fromScene(new RoomEnvironment(), 0.035).texture
scene.environmentIntensity = 0.38
scene.background = new T.Color(0xe5e5e3)
scene.fog = new T.FogExp2(0xe5e5e3, 0.009)
const sun = new T.DirectionalLight(0xffefd9, 3.3)
sun.castShadow = true
sun.shadow.mapSize.set(4096, 4096)
Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 240 })
sun.shadow.normalBias = 0.023
sun.shadow.bias = -0.00015
sun.shadow.radius = 2
scene.add(sun, sun.target, new T.HemisphereLight(0xe4f6ff, 0xdddfdf, 1.05))
const group = (par, x = 0, y = 0, z = 0) => {
    let g = new T.Group()
    par.add(g)
    g.position.set(x, y, z)
    return g
  },
  out = group(scene),
  land = group(out),
  factory = group(scene),
  materials = new Map(),
  geos = new Map(),
  mint = 0x65bca5,
  ink = 0x21394a,
  off = 0xf7f4e8,
  pale = 0xd6e0e0,
  blue = 0x949890,
  o = 0xe87230,
  dark = 0x14252d,
  metal = 0x91a3ae
function mat(c) {
  if (c.isMaterial) return c
  if (!materials.has(c)) materials.set(c, new T.MeshStandardMaterial({ color: c, roughness: 0.65 }))
  return materials.get(c)
}
function mesh(par, geo, c, x, y, z) {
  let obj = new T.Mesh(geo, mat(c))
  par.add(obj)
  obj.position.set(x, y, z)
  obj.castShadow = obj.receiveShadow = true
  return obj
}
function cached(key, f) {
  if (!geos.has(key)) geos.set(key, f())
  return geos.get(key)
}
function B(p, c, x, y, z, w, h, d, f = 0) {
  return mesh(
    p,
    cached([w, h, d, f].join(','), () =>
      f ? new RoundedBoxGeometry(w, h, d, 2, f) : new T.BoxGeometry(w, h, d),
    ),
    c,
    x,
    y,
    z,
  )
}
function C(p, c, x, y, z, r, h, axis = 'y', s = 24) {
  let ob = mesh(
    p,
    cached('C' + [r, h, s].join(','), () => new T.CylinderGeometry(r, r, h, s)),
    c,
    x,
    y,
    z,
  )
  if (axis === 'x') ob.rotation.z = pi / 2
  if (axis === 'z') ob.rotation.x = pi / 2
  return ob
}
function ball(p, c, x, y, z, r, h = r, d = r) {
  let ob = mesh(
    p,
    cached('ball', () => new T.SphereGeometry(1, 14, 10)),
    c,
    x,
    y,
    z,
  )
  ob.scale.set(r, h, d)
  return ob
}
function merge(g) {
  let sets = new Map()
  for (let obj of [...g.children]) {
    if (!obj.isMesh || obj.material.map) continue
    obj.updateMatrix()
    let geo = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone()
    geo.applyMatrix4(obj.matrix)
    let key = obj.material
    if (!sets.has(key)) sets.set(key, [])
    sets.get(key).push(geo)
    g.remove(obj)
  }
  for (let [m, a] of sets) mesh(g, mergeGeometries(a), m, 0, 0, 0)
}
function label(p, txt, c, x, y, z, w, h, ang = pi / 2) {
  let cv = document.createElement('canvas')
  cv.width = 1024
  cv.height = 256
  let ctx = cv.getContext('2d')
  ctx.font = '800 180px Helvetica Neue, Arial'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = c
  ctx.fillText(txt, 512, 132, 1000)
  let t = new T.CanvasTexture(cv)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 8
  let obj = mesh(
    p,
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }),
    x,
    y,
    z,
  )
  obj.rotation.y = ang
  obj.castShadow = false
  return obj
}
function ao(p, x, y, z, w, d) {
  let cv = document.createElement('canvas')
  cv.width = cv.height = 128
  let ctx = cv.getContext('2d'),
    g = ctx.createRadialGradient(64, 64, 5, 64, 64, 64)
  g.addColorStop(0, '#000a')
  g.addColorStop(1, '#0000')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  let obj = mesh(
    p,
    new T.PlaneGeometry(w, d),
    new T.MeshBasicMaterial({ map: new T.CanvasTexture(cv), transparent: true, depthWrite: false }),
    x,
    y,
    z,
  )
  obj.rotation.x = -pi / 2
  obj.castShadow = false
}
let glass = new T.MeshStandardMaterial({ color: 0x274a62, roughness: 0.2, metalness: 0.7 }),
  chrome = new T.MeshStandardMaterial({ color: 0xc3cdd5, roughness: 0.32, metalness: 0.74 }),
  lamp = new T.MeshStandardMaterial({ color: 0xffffed, emissive: 0xffe6c1, emissiveIntensity: 3 })
const wheelspins = []
function lorry(par, paint, cab, anim = false) {
  let g = group(par)
  B(g, dark, 0, 0.79, 0, 2.1, 0.33, 15.1, 0.08)
  B(g, paint, 0, 2.54, 1.55, 2.55, 2.89, 12.25, 0.13)
  B(g, cab, 0, 1.99, -6.2, 2.51, 2.88, 2.74, 0.22)
  B(g, cab, 0, 3.43, -5.76, 2.46, 0.92, 1.86, 0.28)
  B(g, cab, 0, 3.31, -6.48, 2.38, 0.65, 1.61, 0.3).rotation.x = 0.32
  B(g, glass, 0, 2.56, -6.38, 2.56, 1.05, 2.46, 0.18)
  B(g, ink, 0, 1.37, -7.55, 1.98, 0.96, 0.16, 0.07)
  for (let j = 0; j < 7; j++)
    B(g, j === 5 ? chrome : dark, 0, 1.02 + 0.122 * j, -7.64, 1.92, 0.055, 0.05, 0.02)
  B(g, ink, 0, 0.602, -7.44, 2.5, 0.4, 0.35, 0.08)
  B(g, off, 0, 0.61, -7.63, 0.66, 0.15, 0.03)
  B(g, ink, 0, 0.69, 7.53, 2.5, 0.25, 0.27)
  for (let side of [-1, 1]) {
    B(g, lamp, side * 0.95, 0.68, -7.64, 0.46, 0.115, 0.046, 0.023)
    B(g, ink, side * 1.35, 2.56, -7.18, 0.22, 0.59, 0.22, 0.07)
    B(g, dark, side * 1.21, 2.33, -7.18, 0.36, 0.065, 0.09)
    B(g, ink, side * 1.22, 0.759, -6.26, 0.16, 0.82, 1.26, 0.2)
    B(g, dark, side * 1.25, 2.185, -5.75, 0.068, 0.107, 0.476, 0.017)
    B(g, dark, side * 1.25, 2.48, -6.82, 0.095, 1.15, 0.095, 0.03)
    B(g, cab, side * 1.27, 2.54, -5.34, 0.08, 1.26, 0.29, 0.04)
    B(g, ink, side * 1.233, 1.19, -5.38, 0.129, 0.56, 0.52, 0.06)
    for (let i = 0; i < 3; i++) B(g, metal, side * 1.285, 0.97 + i * 0.178, -5.38, 0.088, 0.038, 0.45)

    B(g, cab, side * 1.21, 3.126, -6.907, 0.15, 0.13, 1.547, 0.06)
    B(g, off, side * 1.016, 1.116, -7.629, 0.34, 0.11, 0.078, 0.041)
    B(g, o, side * 1.016, 1.235, -7.629, 0.34, 0.074, 0.078, 0.034)
    B(g, dark, side * 0.482, 2.104, -7.64, 0.869, 0.042, 0.038).rotation.z = side * 0.09
    B(g, metal, side * 0.98, 3.12, -7.39, 0.17, 0.12, 0.19, 0.05)
    B(g, mint, side * 0.087, 1.467, -7.686, 0.26, 0.061, 0.046).rotation.z = side * 0.77
    B(g, chrome, side * 0.93, 0.76, -4.58, 0.65, 0.51, 1.44, 0.08)
    B(g, chrome, side * 1.238, 1.09, 1.54, 0.1, 0.18, 12.26)
    B(g, chrome, side * 1.246, 3.95, 1.55, 0.09, 0.08, 12)
    for (let j = 0; j < 24; j++) B(g, j % 2 ? off : o, side * 1.293, 1.09, -4.14 + j * 0.49, 0.02, 0.067, 0.4)
    for (let j of [-4.47, 7.56]) B(g, chrome, side * 1.25, 2.57, j, 0.085, 2.8, 0.14)
    for (let j of [-6.26, -2.61, 4.0, 5.23, 6.46]) {
      let wa = anim ? group(g, 0, 0, 0) : g
      C(wa, 0x151b20, side * 1.064, 0.54, j, 0.53, 0.42, 'x', 36)
      C(wa, 0x22292c, side * 1.15, 0.54, j, 0.457, 0.27, 'x')
      C(wa, chrome, side * 1.184, 0.54, j, 0.324, 0.236, 'x')
      C(wa, ink, side * 1.268, 0.54, j, 0.228, 0.094, 'x')
      C(wa, chrome, side * 1.27, 0.54, j, 0.155, 0.145, 'x')
      if (anim) {
        wa.position.set(0, 0.54, j)
        for (let part of wa.children) {
          part.position.y -= 0.54
          part.position.z -= j
        }
        for (let a = 0; a < 8; a++)
          C(
            wa,
            metal,
            side * 1.31,
            0.184 * Math.sin((a * pi) / 4),
            0.184 * Math.cos((a * pi) / 4),
            0.025,
            0.035,
            'x',
            8,
          )
        merge(wa)
        wheelspins.push(wa)
      }
    }
    for (let j = 0; j < 3; j++)
      B(g, [mint, blue, ink][j], side * 1.277, 2.56, 1.32 + (j - 1) * 1.34, 0.04, 2.72, 0.88).rotation.x = 0.3
    B(g, ink, side * 0.68, 2.58, 7.68, 1.186, 2.71, 0.05)
    B(g, pale, side * 0.68, 2.58, 7.71, 1.13, 2.6, 0.03)
    C(g, chrome, side * 0.4, 2.58, 7.75, 0.039, 2.6)
    B(g, o, side * 0.97, 0.71, 7.72, 0.38, 0.16, 0.026)
  }
  for (let zz of [-6.26, -2.61, 4.0, 5.23, 6.46]) ao(g, 0, 0.016, zz, 5.25, 2.4)
  ao(g, 0, 0.018, 0, 5.8, 24)
  merge(g)
  return g
}
const truck = lorry(out, off, mint, true),
  truck2 = lorry(out, off, blue)
truck2.rotation.y = pi
truck2.position.set(-2.2, 0, -103)
B(land, 0xcbcfce, 0, -0.26, 0, 370, 0.44, 560)
B(land, 0x343f49, 0, -0.11, 0, 10.6, 0.22, 525)
for (let s of [-1, 1]) {
  B(land, off, s * 4.86, 0.004, 0, 0.115, 0.009, 507)
  B(land, pale, s * 6.32, 0.08, 0, 2.1, 0.21, 508)
  for (let z = -130; z < 126; z += 4) B(land, z % 8 ? ink : off, s * 5.31, 0.06, z, 0.24, 0.21, 3.93)
}
for (let z = -180; z <= 180; z += 7) B(land, off, 0, 0.006, z, 0.15, 0.012, 3.54)
for (let z = -140; z < 160; z += 19)
  for (let s of [-1, 1]) {
    C(land, metal, s * 8, 0.0, z, 0.1, 15)
    C(land, metal, s * 6.9, 7.46, z, 0.075, 2.3, 'x')
    B(land, ink, s * 5.48, 7.44, z, 0.87, 0.13, 0.36, 0.04)
    B(land, lamp, s * 5.48, 7.38, z, 0.74, 0.08, 0.28)
  }
for (let z = -140; z <= 140; z += 9) {
  if (z <= -65 || z >= 48) {
    C(land, 0x675547, 11.05, 1.38, z, 0.18, 2.56)
    ball(land, 0x669882, 11.05, 3.1, z, 1.47, 2.11, 1.45)
    ball(land, 0x83a47a, 11.24, 4.27, z, 1.1, 1.31, 1.11)
  }
  if (z > 42 || z < -70) B(land, 0x5f897a, -10.04, 0.55, z, 1.2, 0.8, 8.94, 0.26)
}
for (let s of [-1, 1]) {
  for (let j of [-94, -76, 57, 79]) {
    let tower = group(out, s * 20, 0, j)
    for (let k = 0; k < 3; k++) {
      C(tower, off, 0, 9, k * 7, 3.23, 18, 'y', 46)
      ball(tower, pale, 0, 18, k * 7, 3.22, 0.94, 3.22)
      C(tower, blue, 0, 14, k * 7, 3.29, 1.86, 'y', 46)
      for (let m = 0; m < 6; m++) C(tower, metal, 0, 3 * m + 0.42, k * 7, 3.262, 0.093, 'y', 46)
      C(tower, metal, -s * 3.43, 8, k * 7, 0.16, 16)
    }
    merge(tower)
  }
  let plant = group(out, s * 26, 0, -12)
  if (s == 1) plant.rotation.y = pi
  B(plant, off, -24, 5.7, 0, 48, 11.4, 116)
  B(plant, ink, -0.02, 1.43, 0, 0.14, 3, 116)
  for (let z = -58; z <= 58; z += 0.73) B(plant, pale, 0.023, 6, z, 0.13, 10.55, 0.065)
  B(plant, glass, 0.11, 8.24, 0, 0.17, 1.85, 116)
  for (let z = -58; z <= 58; z += 1.46) B(plant, metal, 0.22, 8.24, z, 0.095, 1.86, 0.079)
  B(plant, mint, 0.12, 10.37, 0, 0.22, 0.68, 116)
  B(plant, ink, -24, 11.4, 0, 48.26, 0.37, 116.36)
  for (let z = -53; z <= 53; z += 4.5) {
    B(plant, metal, -27, 11.65, z, 41, 0.25, 2.55)
    B(plant, blue, -27, 11.91, z, 41, 0.28, 1.41)
  }
  for (let z = -49; z <= 49; z += 14) {
    B(plant, pale, -3, 12.55, z, 3.4, 2.2, 6)
    for (let j of [-1, 1]) {
      C(plant, dark, -3, 13.7, z + j * 1.45, 1.14, 0.19)
      C(plant, metal, -3, 13.78, z + j * 1.45, 0.54, 0.24)
    }
  }
  for (let i = 0; i < 16; i++) {
    let z = -51 + i * 6.8
    B(plant, dark, 0.24, 2.41, z, 0.66, 4.82, 4.8)
    B(plant, metal, 0.61, 2.3, z, 0.075, 4.6, 4.18)
    for (let j = 0; j < 11; j++) B(plant, ink, 0.68, 0.32 + j * 0.408, z, 0.06, 0.025, 4.18)
    B(plant, glass, 0.685, 2.64, z, 0.06, 0.71, 3.95)
    B(plant, ink, 0.27, 5.38, z, 0.58, 0.9, 1.7)
    label(plant, String(i + 1).padStart(2, '0'), 'white', 0.58, 5.36, z, 2.44, 0.89)
    B(plant, off, 1.45, 6.12, z, 3.11, 0.16, 6.8)
    for (let j of [-1, 1]) {
      C(plant, o, 1.17, 0.73, z + 2.42 * j, 0.129, 1.45)
      B(plant, off, 6, 0.007, z + j * 2.7, 12, 0.014, 0.1)
    }
    if (i % 5 === 3) {
      let parked = lorry(plant, pale, o)
      parked.position.set(8.03, 0, z)
      parked.rotation.y = -pi / 2
    }
  }
  B(plant, off, 0.22, 8.65, 7, 0.55, 4.4, 18)
  label(plant, 'ACME', '#193547', 0.52, 8.59, 7.0, 17.4, 4.86)
  merge(plant)
  for (let z of [-96, 91]) {
    B(land, 0x9eb7c5, s * 49, 10, z, 57, 20, 37)
    for (let j = 0; j < 8; j++) B(land, pale, s * 49, 2.1 * j + 3, z, 57.4, 0.51, 37.4)
  }
}
merge(land)
const smooth = (t) => t * t * (3 - 2 * t),
  lerp = (a, b, t) => a + (b - a) * t
const chrome2 = new T.MeshStandardMaterial({ color: 0xbac8cf, roughness: 0.27, metalness: 0.78 }),
  arms = [],
  motors = [],
  line = group(factory)
B(line, 0xc0caca, 0, -0.11, 0, 66, 0.22, 46)
for (let z = -20; z <= 20; z += 4) B(line, 0x80969e, 0, 0.002, z, 66, 0.003, 0.022)
for (let x = -32; x <= 32; x += 4) B(line, 0x80969e, x, 0.002, 0, 0.022, 0.003, 46)
for (let side of [-1, 1]) {
  B(line, off, side * 33, 6, 0, 0.5, 12, 46)
  B(line, off, 0, 6, side * 22, 66, 12, 0.5)
  B(line, 0x97bbce, side * 32.65, 7, 0, 0.28, 6, 46)
  for (let z = -22; z <= 22; z += 2) B(line, pale, side * 32.42, 7, z, 0.45, 6, 0.16)
  for (let k of [-16, -9, 12]) {
    for (let i = 0; i < 5; i++) {
      B(line, k === -16 ? mint : blue, side * 26, 1 + 1.6 * i, k, 11, 1.3, 1.8)
      B(line, ink, side * 26, 0.27 + 1.6 * i, k, 11, 0.2, 2.1)
    }
  }
}
for (let x = -32; x <= 32; x += 5) {
  B(line, pale, x, 10, 0, 0.38, 0.77, 44)
  for (let z of [-19, -10, 12, 18]) B(line, metal, x, 4.87, z, 0.41, 9.74, 0.41)
  for (let z of [-15, -5, 2, 11]) B(line, lamp, x, 9.3, z, 0.29, 0.12, 5.9)
}
for (let z of [-18, -11, -7, 7, 10]) {
  C(line, metal, 0, 8.35, z, 0.29, 66, 'x')
  C(line, z == -7 ? o : mint, 0, 8.34, z + 0.65, 0.139, 66, 'x')
}
for (let z of [-14, -6, 15]) {
  B(line, pale, 0, 2, z, 55, 4, 1.9)
  B(line, ink, 0, 2.1, z, 55, 1.57, 2)
  for (let x = -26; x <= 26; x += 4) {
    B(line, off, x, 2.04, z, 1.87, 4.12, 2.1)
    B(line, mint, x, 3.55, z, 2.1, 0.24, 2.16)
    C(line, ink, x, 4.62, z, 0.108, 1.08)
    C(line, o, x, 5.04, z, 0.156, 0.23)
  }
}
B(line, ink, 0, 0.71, 0, 52, 0.28, 2.13)
for (let s of [-1, 1]) {
  B(line, chrome, 0, 0.87, s * 1.08, 52, 0.17, 0.13)
  B(line, metal, 0, 0.68, s * 1.07, 52, 0.083, 0.15)
  B(line, 0xe29d3d, 0, 0.015, s * 1.45, 52, 0.012, 0.082)
  for (let x = -26; x <= 26; x += 2) {
    B(line, ink, x, 0.39, s * 0.98, 0.15, 0.78, 0.15)
    B(line, metal, x, 0.06, s * 0.98, 0.36, 0.12, 0.33)
    C(line, chrome, x, 0.87, s * 1.16, 0.044, 0.09, 'z')
  }
}
for (let i = -100; i < 101; i++) C(line, chrome, i * 0.26, 0.856, 0, 0.124, 2.06, 'z', 14)
merge(line)
function impeller(p, x) {
  let b = group(p, x, 1.021, 0)
  C(b, ink, 0, -0.015, 0, 0.824, 0.072, 'y', 56)
  C(b, metal, 0, 0.03, 0, 0.75, 0.03, 'y', 56)
  let g = group(b)
  C(g, chrome2, 0, 0.111, 0, 0.678, 0.116, 'y', 64)
  C(g, 0x1e536b, 0, 0.172, 0, 0.652, 0.079, 'y', 64)
  C(g, chrome2, 0, 0.316, 0, 0.18, 0.319, 'y', 48)
  C(g, dark, 0, 0.48, 0, 0.111, 0.022, 'y', 36)
  for (let i = 0; i < 8; i++) {
    let a = (i * pi) / 4
    let v = [],
      idx = []
    for (let j = 0; j <= 12; j++) {
      let q = j / 12,
        r = 0.144 + 0.499 * q,
        b = a - q * q * 0.74
      for (let h of [0, 1])
        for (let s of [-1, 1])
          v.push(
            r * Math.cos(b) - s * 0.021 * Math.sin(b),
            0.21 + h * (0.216 - 0.07 * q),
            r * Math.sin(b) + s * 0.021 * Math.cos(b),
          )
      if (j)
        for (let [f, t] of [
          [0, 2],
          [2, 3],
          [3, 1],
          [1, 0],
        ]) {
          let o = j * 4
          idx.push(o + f, o + t, o + f - 4, o + t, o + t - 4, o + f - 4)
        }
    }
    idx.push(48, 49, 50, 50, 49, 51)
    let geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(v, 3))
    geo.setIndex(idx)
    geo.computeVertexNormals()
    geo.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((v.length / 3) * 2), 2))
    mesh(g, geo, chrome2, 0, 0, 0)
  }
  merge(g)
  merge(b)
  motors.push({ b, g, x })
}
chrome2.side = T.DoubleSide
for (let i = -8; i <= 8; i++) impeller(factory, i * 3)
function buildArm(x) {
  let b = group(factory, x, 0, -2.74),
    a = group(b, 0, 1.16),
    l = group(a, 0, 0, 2.1),
    end = group(l, 0, 0, 1.86)
  let color = x === 0 ? o : mint
  B(b, ink, 0, 0.19, 0, 1.37, 0.38, 1.37, 0.06)
  C(b, chrome, 0, 0.39, 0, 0.64, 0.12)
  C(b, color, 0, 0.616, 0, 0.52, 0.33)
  C(b, dark, 0, 0.77, 0, 0.55, 0.09)
  B(b, color, 0, 0.94, 0, 0.81, 0.39, 0.69, 0.095)
  for (let [arm, len, rad] of [
    [a, 2.1, 0.39],
    [l, 1.86, 0.303],
  ]) {
    C(arm, color, 0, 0, 0, rad, 0.76, 'x', 44)
    B(arm, color, 0, 0, len * 0.48, 0.54, rad * 1.57, len, 0.11)
    B(arm, ink, 0, rad * 0.78, len * 0.48, 0.311, 0.09, len * 0.75, 0.043)
    C(arm, chrome, 0, rad * 0.89, len * 0.48, 0.063, len * 0.66, 'z')
    for (let s of [-1, 1]) {
      C(arm, ink, s * 0.391, 0, 0, rad * 0.81, 0.095, 'x', 36)
      C(arm, metal, s * 0.441, 0, 0, rad * 0.67, 0.054, 'x', 36)
      C(arm, dark, s * 0.475, 0, 0, rad * 0.43, 0.037, 'x')
      for (let q = 0; q < 8; q++)
        C(
          arm,
          chrome,
          s * 0.478,
          rad * 0.52 * Math.sin((q * pi) / 4),
          rad * 0.52 * Math.cos((q * pi) / 4),
          0.026,
          0.028,
          'x',
          8,
        )
      B(arm, off, s * 0.275, 0, len * 0.54, 0.021, 0.085, len * 0.346)
    }
  }
  C(end, color, 0, 0, 0, 0.247, 0.58, 'x')
  C(end, chrome, 0, -0.261, 0, 0.185, 0.347)
  C(end, ink, 0, -0.445, 0, 0.34, 0.165)
  C(end, mint, 0, -0.418, 0, 0.349, 0.067)
  B(end, dark, 0, -0.581, 0, 1.95, 0.14, 0.233, 0.051)
  let fingers = [-1, 1].map((s) => {
    let f = group(end, s * 0.78, -0.82, 0)
    B(f, chrome, 0, 0, 0, 0.14, 0.58, 0.2, 0.028)
    B(f, ink, -s * 0.079, -0.204, 0, 0.049, 0.18, 0.232)
    return f
  })
  for (let ob of [b, a, l, end]) merge(ob)
  arms.push({ a, l, end, fingers, x })
}
for (let k = -4; k <= 4; k++) buildArm(k * 6)
const ramp = (t, a, b) => smooth(Math.max(0, Math.min(1, (t - a) / (b - a))))
function poseLine(t, kind) {
  let motion = (ramp(t, 0, 0.31) + ramp(t, 0.73, 1) - 1) * 3,
    drop = ramp(t, 0.17, 0.386) - ramp(t, 0.661, 0.797),
    grip = ramp(t, 0.39, 0.48) - ramp(t, 0.56, 0.655)
  for (let { a, l, end, fingers, x } of arms) {
    let y = 2.964 - drop * 0.617 - 1.16,
      z = 2.74 - 0.48 * (1 - drop),
      ang = Math.atan2(y, z),
      d = Math.hypot(y, z),
      a1 = ang + Math.acos((d * d + 2.1 ** 2 - 1.86 ** 2) / (4.2 * d)),
      a2 = ang - Math.acos((d * d + 1.86 ** 2 - 2.1 ** 2) / (3.72 * d))
    a.rotation.x = -a1
    l.rotation.x = a1 - a2
    end.rotation.x = a2
    fingers.forEach((f, i) => (f.position.x = (i === 0 ? -1 : 1) * (0.918 - grip * 0.138)))
  }
  for (let { b, g, x } of motors) {
    b.position.x = x + motion
    g.rotation.y = t * 3.1 + (x % 6 === 0 && kind === 'part' ? t * 2.7 : 0)
  }
  let q = smooth(t)
  if (kind === 'line') {
    cam.position.set(6.6 - 8 * q, 4.17 - 2.31 * q, 8.3 - 5.31 * q)
    cam.lookAt(-1.45 * (1 - q), 1.86 - q * 0.37, -0.92 + q * 0.87)
    cam.fov = 43 - 6 * q
  } else {
    cam.position.set(
      motion + 1.4 * Math.cos(q * 2.7),
      2.15 + 0.93 * Math.sin(q * pi),
      1.35 + 0.59 * Math.sin(q * 2.7),
    )
    cam.lookAt(motion, 1.27, 0)
    cam.fov = 37
  }
  sun.position.set(15, 35, 12)
  sun.target.position.set(0, 0, 0)
}

const port = group(scene),
  shore = group(port),
  vessel = group(port),
  dock = group(port),
  cs = [0xc95939, 0xd97737, 0x53a38b, 0x3e6285, 0x274264, 0x8aa4bf, 0xe1e4dc, 0xcac9a8]
let noise = 9983
function rng() {
  noise = Math.imul(noise, 16807)
  return (noise >>> 0) / 4294967296
}
function beam(par, c, a, b, w, h = w) {
  let start = V(...a),
    end = V(...b),
    dir = end.clone().sub(start),
    mid = start.clone().lerp(end, 0.5),
    b1 = B(par, c, mid.x, mid.y, mid.z, w, h, dir.length())
  b1.quaternion.setFromUnitVectors(V(0, 0, 1), dir.normalize())
  return b1
}
function cargo(p, x, y, z, detail) {
  const col = cs[Math.floor(rng() * cs.length)]
  B(p, col, x, y + 1, z, 2.24, 2.01, 5.86)
  if (detail) {
    for (let i = -2.7; i <= 2.71; i += 0.51) {
      B(p, col, x, y + 2.03, z + i, 2.18, 0.083, 0.086)
      B(p, col, x - 1.11, y + 1, z + i, 0.085, 1.87, 0.104)
    }
    for (let s of [-1, 1]) {
      B(p, ink, x + s * 0.81, y + 1, z - 2.962, 0.083, 1.89, 0.083)
      B(p, metal, x + s * 0.08, y + 1, z - 2.962, 0.049, 1.89, 0.083)
    }
  }
}
B(shore, 0xcbd1cd, 82, 1, 0, 164, 2, 460)
B(shore, metal, 0.2, 0.9, 0, 1.2, 2.5, 460)
B(shore, o, 0.57, 2.16, 0, 0.59, 0.056, 460)
for (let z = -190; z <= 190; z += 6) {
  B(shore, dark, -0.47, 0.84, z, 0.58, 2.59, 2)
  C(shore, ink, 1, 2.45, z, 0.34, 0.58)
}
for (let x of [3, 20, 30, 50]) {
  B(shore, ink, x, 2.06, 0, 0.21, 0.113, 460)
  B(shore, off, x + 1.4, 2.056, 0, 0.18, 0.103, 460)
}
for (let z = -136; z < 137; z += 6.24) {
  if (Math.abs(z % 43) < 6) continue
  for (let x = 28; x < 67; x += 3.14) {
    if (x < 35 || (x > 48 && x < 55)) continue
    let h = 1 + Math.floor(rng() * 4)
    for (let k = 0; k < h; k++) cargo(shore, x, 2.06 + 2.1 * k, z, false)
  }
}
for (let z = -180; z <= 155; z += 38) {
  B(shore, pale, 90, 7, z, 32, 14, 31)
  B(shore, metal, 90, 14, z, 33, 0.6, 32)
  B(shore, glass, 73.7, 10, z, 0.7, 2.5, 30)
}
merge(shore)
function crane(z, i) {
  const p = group(port, 0, 2, z),
    accent = i % 2 ? 0xdf6423 : 0xf29234
  for (let s of [-1, 1]) {
    for (let x of [3, 20]) {
      B(p, ink, x, 1, 4.7 * s, 1.49, 1.52, 5.7)
      beam(p, accent, [x, 1, 4.7 * s], [x === 3 ? 5 : 18, 23, 2.4 * s], 1.53)
      beam(p, accent, [x, 3, 4.7 * s], [x, 4, 0], 0.72)
    }
    B(p, accent, 11.5, 8, 4 * s, 17.4, 0.74, 0.76)
    B(p, accent, -7, 23.1, 2.39 * s, 72, 1.25, 1.11)
    B(p, pale, -7, 24.3, 2.72 * s, 72, 0.16, 0.13)
    beam(p, accent, [5, 23, 2.4 * s], [8, 37, 2.4 * s], 1.42)
    beam(p, accent, [18, 23, 2.4 * s], [8, 37, 2.4 * s], 0.97)
    for (let x of [-42, -21, 28]) beam(p, ink, [x, 23.6, 2.4 * s], [8, 36.78, 2.4 * s], 0.165)
    for (let x = -42; x <= 28; x += 2) B(p, off, x, 23.82, 2.7 * s, 0.083, 1, 0.083)
  }
  for (let x of [3, 20]) B(p, accent, x, 4, 0, 1.23, 0.81, 10)
  for (let x = -42; x <= 28; x += 3) B(p, accent, x, 23, 0, 0.43, 0.57, 4.1)
  B(p, accent, 8, 36, 0, 1.57, 1.33, 6.1)
  B(p, off, 20, 25.15, 0, 9.79, 4.11, 7.88)
  B(p, glass, 20, 25.45, 0, 9.93, 1.27, 8)
  B(p, ink, 20, 27.23, 0, 10.05, 0.44, 8.17)
  B(p, off, -7, 21.32, 0, 3.8, 2.54, 4)
  B(p, glass, -7, 21.03, 0, 3.9, 1.32, 4.15)
  for (let s of [-1, 1]) for (let q of [-1, 1]) C(p, ink, -7 + q, 15.77, 2.22 * s, 0.055, 9)
  B(p, accent, -7, 11.29, 0, 3, 0.54, 5.58)
  cargo(p, -7, 9, 0, true)
  merge(p)
}
for (let i = -5; i <= 5; i++) crane(52 * i, i)
function hull(y, h, c, w, len) {
  let a = new T.Shape()
  a.moveTo(0, len)
  a.bezierCurveTo(w * 0.8, len - 3, w, len - 10, w, len - 15)
  a.lineTo(w, -len + 6)
  a.quadraticCurveTo(w, -len, w - 4, -len)
  a.lineTo(-w + 4, -len)
  a.quadraticCurveTo(-w, -len, -w, -len + 6)
  a.lineTo(-w, len - 15)
  a.bezierCurveTo(-w, len - 10, -w * 0.8, len - 3, 0, len)
  let m = mesh(
    vessel,
    new T.ExtrudeGeometry(a, { depth: h, bevelSegments: 1, bevelThickness: 0.064, bevelSize: 0.081 }),
    c,
    0,
    y,
    0,
  )
  m.rotation.x = -pi / 2
}
hull(-1, 2.33, 0xaf492f, 8.72, 47)
hull(1.33, 4.62, 0x15344a, 9.06, 47)
hull(5.96, 0.28, off, 9.1, 47)
hull(6.23, 0.16, 0x526768, 8.65, 46.6)
for (let z = -19; z < 32; z += 6.25)
  for (let k = -3; k <= 3; k++) {
    let length = (Math.abs(k) > 2 ? 2 : 3) + (rng() > 0.44 ? 1 : 0)
    for (let h = 0; h < length; h++)
      cargo(vessel, k * 2.35, 6.41 + 2.13 * h, z, h === length - 1 || k === -3 || z === -19)
  }
for (let x of [-1, 1]) {
  for (let j = -38; j <= 31; j += 2.45) {
    C(vessel, off, x * 8.81, 6.75, j, 0.047, 0.96)
    B(vessel, off, x * 8.8, 7.19, j, 0.066, 0.059, 2.5)
  }
  B(vessel, o, 7 * x, 9.1, 35, 1.54, 1.24, 5.3, 0.51)
  C(vessel, metal, x * 3.13, 7.15, -33.5, 0.74, 1.56)
}
B(vessel, off, 0, 10.66, 35, 12.85, 8.53, 7.03)
for (let j = 0; j < 4; j++) {
  B(vessel, metal, 0, 7.93 + 2 * j, 35, 13.43, 0.17, 7.52)
  for (let k = -3; k < 4; k++) B(vessel, glass, 1.47 * k, 7.17 + 2 * j, 31.42, 0.84, 0.59, 0.15)
}
B(vessel, off, 0, 15.74, 35, 16.9, 2.02, 6.78)
B(vessel, glass, 0, 16.19, 35, 16.99, 1.02, 6.96)
B(vessel, off, 0, 16.87, 35, 17.2, 0.37, 7.22)
C(vessel, metal, 0, 18.86, 35, 0.18, 4.21)
B(vessel, off, 0, 20.42, 35, 4.76, 0.49, 0.59)
C(vessel, ink, 0, 12.25, 42, 1.88, 12)
C(vessel, o, 0, 16.15, 42, 1.945, 2.7)
for (let side of [-1, 1]) {
  for (let j = 0; j < 12; j++) {
    let angle = (pi * j) / 23,
      pt = V(side * 8.74 * Math.cos(angle), 7.2, -31.6 - 14.4 * Math.sin(angle)),
      other = V(side * 8.74 * Math.cos(angle + pi / 23), 7.2, -31.6 - 14.4 * Math.sin(angle + pi / 23))
    beam(vessel, off, pt.toArray(), other.toArray(), 0.074)
    C(vessel, off, pt.x, 6.8, pt.z, 0.049, 0.89)
  }
  C(vessel, ink, side * 3.13, 7.99, -33.5, 0.87, 0.08)
  C(vessel, o, side * 3.13, 8.05, -33.5, 0.71, 0.13)
  B(vessel, metal, side * 2.7, 6.71, -38, 3, 0.78, 2.1)
  C(vessel, ink, side * 2.7, 7.21, -38, 0.57, 1.46, 'x')
  C(vessel, off, side * 2.7, 7.21, -38, 0.37, 1.91, 'x')
  beam(vessel, ink, [side * 2.7, 7.2, -38], [side * 1.41, 6.55, -42], 0.24)
}
C(vessel, off, 0, 9.97, -41, 0.13, 7.44)
B(vessel, pale, 0, 12.58, -41, 3.8, 0.16, 0.17)
B(vessel, o, 0, 13.61, -41, 0.51, 0.51, 0.5)
B(vessel, pale, 0, 6.44, -27, 13, 0.08, 0.23)
B(vessel, off, 0, 6.44, -33, 0.23, 0.08, 12)
merge(vessel)
const ocean = new T.ShaderMaterial({
  uniforms: { time: { value: 0 }, boat: { value: 0 } },
  vertexShader: `varying vec3 v;void main(){v=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(v,1.);}`,
  fragmentShader: `varying vec3 v;uniform float time;uniform float boat;
float hash(vec2 p){return fract(sin(dot(mod(p,200.),vec2(45.75,67.83)))*575.35);}
float noise(vec2 p){vec2 q=floor(p),u=fract(p);u*=u*(3.-2.*u);return mix(mix(hash(q),hash(q+vec2(1,0)),u.x),mix(hash(q+vec2(0,1)),hash(q+vec2(1,1)),u.x),u.y);}
void main(){vec2 p=v.xz;float d=length(cameraPosition-v);float f=noise(p*vec2(.34,2.5)+vec2(time,time*.47))*.68+.32*noise(p*vec2(1.,5.8)-time*.6);float sh=abs(p.x+29.);float ax=p.y-boat;float side=smoothstep(-48.,-25.,ax);float bow=(9.+f*1.1)*pow(side,.44);float wake=(1.-smoothstep(.0,2.,abs(sh-bow)))*smoothstep(-50.,-44.,ax)*(1.-smoothstep(24.,66.,ax));wake+=smoothstep(41.,55.,ax)*(1.-smoothstep(54.,102.,ax))*(1.-smoothstep(4.,12.,sh));float shade=1.-.52*smoothstep(-14.,3.,p.x)-.4*(1.-smoothstep(8.,12.,sh))*(1.-smoothstep(38.,48.,abs(ax)));vec3 col=mix(vec3(.015,.140,.196),vec3(.074,.329,.36),f)*shade+vec3(.65,.94,1.)*pow(f,6.)*.29;col=mix(col,vec3(.67,.93,.97),wake*(.49+.41*f));gl_FragColor=vec4(mix(col,vec3(.68,.81,.9),1.-exp(-d*d*.000045)),1.);
#include <colorspace_fragment>
}`,
})
const water = mesh(port, new T.PlaneGeometry(900, 900), ocean, -80, 0, 0)
water.rotation.x = -pi / 2
water.castShadow = false
const far = group(port)
for (let k = 0; k < 110; k++) {
  let x = rng() * 240 - 122,
    z = -152 - 80 * rng(),
    h = 7 + rng() ** 2 * 44
  B(far, 0x8ca1ac, x, h / 2, z, 7 + rng() * 18, h, 5 + rng() * 13)
}
merge(far)
function posePort(t) {
  let q = smooth(t),
    boatz = 16 - 33 * t
  vessel.position.set(-29, 0.13 * Math.sin(t * 7), boatz)
  ocean.uniforms.boat.value = boatz
  ocean.uniforms.time.value = t * 5
  cam.position.set(44 - 102 * ramp(t, 0, 0.79), 45 - 28 * q, 15 - 92 * t)
  cam.lookAt(-29, 7, boatz - 18 + q * 4)
  cam.fov = 52 - 7 * q
  sun.position.set(-72, 109, -29)
  sun.target.position.set(-11, 0, 0)
  scene.fog.density = 0.007
}

export function industrial(kind, t) {
  let z = 31 - t * 65
  truck.position.set(2.42, 0, z)
  wheelspins.forEach((w) => (w.rotation.x = z / 0.53))
  sun.position.set(45, 76, z - 24)
  sun.target.position.set(0, 0, z)
  if (kind === 'plant') {
    let q = smooth(t)
    cam.position.set(lerp(14.55, 5.04, Math.pow(q, 0.63)), lerp(17.92, 1.21, q), z - lerp(21.2, 12.1, q))
    cam.lookAt(-5.4 + 7.26 * q, 2.5 - q * 1.06, z - 4 * q)
    cam.fov = 39 + q * 7
  } else {
    let q = smooth(Math.min(1, t * 1.33)),
      h = 1 - q
    cam.position.set(2.42 - Math.sin(q * pi) * 2.8, 2.6 + h * h * 65, z - 8.78 * (1 - h * h) + 7.39 * h * h)
    cam.lookAt(2.42, 1.6, z - 1 - 26 * q * q)
    cam.fov = 37 + q * 27
  }
  factory.visible = kind === 'line' || kind === 'part'
  out.visible = !factory.visible
  if (factory.visible) poseLine(t, kind)
  port.visible = kind === 'port'
  if (port.visible) {
    out.visible = false
    posePort(t)
  }
  cam.updateProjectionMatrix()
  r.render(scene, cam)
  return r.domElement
}
