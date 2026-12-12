import * as T from 'three'

const { sin, cos, PI } = Math
type XYZ = [number, number, number]
type Station = [number, number, number, number] // longitudinal position, height of centre, vertical and lateral radii

// Sweep the section through the airframe. The main tube, cowls and exhausts
// share this method, including the inward-facing lip inside each inlet.
function shell(stations: Station[], hull = false) {
  const pos: number[] = [],
    uv: number[] = [],
    tris: number[] = []
  const n = 96
  stations.forEach(([x, y, r, d], j) => {
    for (let i = 0; i <= n; i++) {
      const a = (i * 2 * PI) / n
      const h = y + r * cos(a)
      pos.push(x, h, d * sin(a))
      uv.push(hull ? (x + 32) / 64 : i / n, hull ? (h + 4) / 8 : j / (stations.length - 1))
      const q = j * (n + 1) + i
      if (i && j) tris.push(q - n - 2, q - n - 1, q - 1, q - 1, q - n - 1, q)
    }
  })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(tris)
  g.computeVertexNormals()
  return g
}

// Paint the cargo door, crew entry, pressure bulkhead and glazing directly
// onto the curved fuselage. Dimensions on this drawing are in metres.
function livery() {
  const canvas = document.createElement('canvas')
  canvas.width = 4096
  canvas.height = 512
  const p = canvas.getContext('2d')!
  p.scale(64, 64)
  p.translate(32, 4)
  const gradient = p.createLinearGradient(0, -3.04, 0, 3.04)
  gradient.addColorStop(0, '#e4e6e9')
  gradient.addColorStop(0.13, '#fff9ee')
  gradient.addColorStop(0.44, '#e4e6e7')
  gradient.addColorStop(0.63, '#ced4d8')
  gradient.addColorStop(0.86, '#898f9b')
  gradient.addColorStop(1, '#686d79')
  p.fillStyle = gradient
  p.fillRect(-32, -4, 64, 8)
  const poly = (paint: string, pts: [number, number][]) => {
    p.beginPath()
    for (const [x, y] of pts) p.lineTo(x, y)
    p.closePath()
    p.fillStyle = paint
    p.fill()
  }
  poly('#284745', [
    [-32, 4],
    [32, 4],
    [32, 1.8],
    [-15, 1.8],
    [-32, -0.5],
  ])
  poly('#1c373c', [
    [-32, 4],
    [-28, 4],
    [-17, -4],
    [-32, -4],
  ])
  poly('#83debc', [
    [-27, 4],
    [-25, 4],
    [-14, -4],
    [-16, -4],
  ])
  poly('#56877d', [
    [-24.5, 4],
    [-24, 4],
    [-13, -4],
    [-13.5, -4],
  ])
  for (const [x, y, w, h] of [
    [22.8, -1.69, 1.06, 2.38],
    [15, -2.14, 4.35, 3.16],
    [-16, -1.68, 1.1, 2.3],
    [6.68, 1.25, 2.92, 1.3],
    [-13.6, 1.25, 3, 1.3],
  ]) {
    p.beginPath()
    p.roundRect(x, y, w, h, 0.19)
    p.strokeStyle = '#596166'
    p.lineWidth = 0.052
    p.stroke()
    p.fillStyle = '#6b7172'
    p.fillRect(x + 0.12, y + h * 0.52, 0.22, 0.062)
    if (w < 1.2) {
      p.fillStyle = '#152027'
      p.beginPath()
      p.roundRect(x + 0.35, y + 0.32, 0.36, 0.48, 0.11)
      p.fill()
    }
  }
  for (let i = 0; i < 32; i++) {
    p.fillStyle = '#45546126'
    p.fillRect(-24 + 1.6 * i, -3, 0.026, 6)
  }
  // The wing fairing casts a soft ambient shadow along the belly.
  p.save()
  p.scale(6.7, 1)
  const contact = p.createRadialGradient(-0.2, 0.84, 0.19, -0.2, 0.84, 1.58)
  contact.addColorStop(0, '#141a23ce')
  contact.addColorStop(1, '#141a2300')
  p.fillStyle = contact
  p.fillRect(-2, -2, 4, 5)
  p.restore()
  p.fillStyle = '#162326'
  p.fillRect(22.9, 0.96, 2.7, 0.13)
  poly('#0d1e25', [
    [25.42, -1.68],
    [27.16, -1.79],
    [29.24, -1.21],
    [29.57, -0.65],
    [27.38, -0.43],
    [25.16, -0.8],
  ])
  poly('#658188', [
    [25.58, -1.54],
    [26.62, -1.61],
    [26.51, -0.83],
    [25.36, -0.98],
  ])
  poly('#314c58', [
    [26.75, -1.61],
    [27.06, -1.61],
    [27.64, -1.45],
    [27.87, -0.65],
    [26.68, -0.76],
  ])
  poly('#405966', [
    [27.87, -1.39],
    [29.05, -1.1],
    [29.28, -0.8],
    [28.1, -0.7],
  ])
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return map
}

// Airfoil stations define span, sweep, rise, chord and half-thickness.
// The narrow tip rolls up into the winglet.
type Foil = [number, number, number, number, number]
function foil(path: Foil[], side: number, vertical = false) {
  const pos: number[] = [],
    tris: number[] = []
  const n = 48
  path.forEach(([z, x, y, w, h], j) => {
    for (let i = 0; i <= n; i++) {
      const a = (i * 2 * PI) / n
      const u = 0.5 * (1 - cos(a)),
        v = h * sin(a) * (1.27 - 0.8 * u) + 0.23 * h * sin(u * PI)
      if (vertical) pos.push(x - w * u, y, v)
      else pos.push(x - w * u, y + v, z * side)
      const q = j * (n + 1) + i
      if (i && j) tris.push(q - n - 2, q - n - 1, q - 1, q - 1, q - n - 1, q)
    }
  })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setIndex(tris)
  g.computeVertexNormals()
  return g
}

export function createFreighter(gl: T.WebGLRenderer) {
  const scene = new T.Scene()
  const plane = new T.Group()
  scene.add(plane)
  const mat = (color: string, metalness = 0.35, roughness = 0.31) =>
    new T.MeshStandardMaterial({ color, roughness, metalness, side: T.DoubleSide })
  const hull = mat('#ffffff', 0.17, 0.39)
  hull.map = livery()
  const skin = mat('#ccd4d6', 0.29, 0.39),
    steel = mat('#aeb6ba', 0.73, 0.27),
    mint = mat('#64c4a4'),
    dark = mat('#102028'),
    nozzle = mat('#373e42', 0.6)
  const put = (group: T.Group, g: T.BufferGeometry, m: T.Material) => {
    const o = new T.Mesh(g, m)
    group.add(o)
    return o
  }
  const seam = (pts: XYZ[], m: T.Material, r = 0.036) => {
    const points = pts.map((p) => new T.Vector3(...p))
    for (let i = 1; i < points.length; i++) {
      const path = new T.LineCurve3(points[i - 1], points[i])
      put(plane, new T.TubeGeometry(path, 1, r, 6, false), m)
    }
  }
  put(
    plane,
    shell(
      [
        [-32, 1.38, 0.15, 0.18],
        [-31, 1.32, 0.39, 0.45],
        [-28, 1.07, 0.98, 1.11],
        [-25, 0.78, 1.58, 1.7],
        [-22, 0.48, 2.17, 2.31],
        [-18, 0.13, 2.78, 2.81],
        [-15, 0, 3.02, 3.04],
        [-10, 0, 3.07, 3.08],
        [18, 0, 3.07, 3.08],
        [22, 0, 3.04, 3.04],
        [24, 0, 2.95, 2.94],
        [25.5, 0, 2.77, 2.8],
        [27, -0.07, 2.5, 2.62],
        [28, -0.19, 2.1, 2.36],
        [29, -0.41, 1.67, 2],
        [30, -0.5, 1.37, 1.63],
        [31, -0.5, 1.05, 1.17],
        [31.7, -0.54, 0.62, 0.69],
        [31.94, -0.54, 0.31, 0.32],
        [32, -0.55, 0, 0],
      ],
      true,
    ),
    hull,
  )
  const fin: Foil[] = [
    [0, -13, 2.05, 14, 0.52],
    [0, -19.6, 3.66, 8.35, 0.65],
    [0, -26.15, 12.58, 3.5, 0.22],
    [0, -26.52, 12.83, 3.13, 0.03],
  ]
  put(plane, foil(fin, 1, true), dark)
  put(
    plane,
    foil(
      [
        [0, -22.2, 3, 2.6, 0.76],
        [0, -26.93, 11.76, 1, 0.24],
      ],
      1,
      true,
    ),
    mint,
  )
  const wing: Foil[] = [
    [1, 8.5, -0.75, 16, 1.15],
    [4, 6.36, -0.62, 13.55, 1.02],
    [11, 1.57, -0.01, 8.85, 0.56],
    [19, -3.83, 0.93, 6.26, 0.35],
    [26.4, -8.8, 2.3, 3.9, 0.21],
    [30.4, -11.69, 3.58, 2.08, 0.105],
    [31.63, -12.84, 4.38, 1.17, 0.059],
    [32.15, -13.87, 5.62, 0.42, 0.035],
  ]
  const lamps: T.Mesh[] = []
  for (const side of [-1, 1]) {
    put(plane, foil(wing, side), skin)
    put(
      plane,
      foil(
        [
          [1, -22.66, 1.1, 7.23, 0.59],
          [7, -26.4, 1.97, 4.56, 0.32],
          [12, -29.97, 2.84, 1.6, 0.09],
          [12.35, -30.4, 2.99, 1.14, 0.025],
        ],
        side,
      ),
      skin,
    )
    for (const u of [0, 0.16, 0.73, 0.91]) {
      const points: XYZ[] = wing.map(([z, x, y, w, h]) => [
        x - w * u,
        y + h * (2 * Math.sqrt(u * (1 - u)) * (1.27 - 0.8 * u) + 0.23 * sin(u * PI)) + 0.006,
        z * side,
      ])
      seam(points, u === 0 ? steel : nozzle, u === 0 ? 0.079 : 0.022)
    }
    for (const [z, x, y, w, h] of wing.slice(1, 5)) {
      const strip: XYZ[] = Array.from({ length: 10 }, (_, i) => {
        const u = 0.73 + 0.026 * i
        return [
          x - w * u,
          y + h * (2 * Math.sqrt(u * (1 - u)) * (1.27 - 0.8 * u) + 0.23 * sin(u * PI)) + 0.007,
          z * side,
        ]
      })
      seam(strip, nozzle, 0.024)
      const fairing = put(plane, new T.SphereGeometry(1, 20, 10), steel)
      fairing.position.set(x - w * 0.94, y - 0.26 * h, side * z)
      fairing.scale.set(w * 0.188, 0.43 * h, 0.17)
    }
    const lamp = put(
      plane,
      new T.SphereGeometry(0.13, 12, 8),
      new T.MeshBasicMaterial({ color: side === 1 ? '#94ffdf' : '#ff7162' }),
    )
    lamp.position.set(-12.98, 4.48, side * 31.7)
    lamps.push(lamp)
    const power = new T.Group()
    plane.add(power)
    power.position.set(2.36, -2.36, side * 10.56)
    const circ = (m: T.Material, profile: number[][]) =>
      put(power, shell(profile.map(([x, r]) => [x, 0, r, r])), m)
    circ(steel, [
      [-4.7, 0.09],
      [-3.4, 0.77],
      [-2.8, 0.84],
    ])
    circ(nozzle, [
      [-3.75, 0.88],
      [-3.58, 0.96],
      [-2, 1.22],
      [-0.75, 1.36],
    ])
    circ(dark, [
      [-2, 1.55],
      [-1.42, 1.69],
      [0.65, 1.91],
      [2.43, 1.9],
    ])
    circ(mint, [
      [1.27, 1.922],
      [1.68, 1.924],
    ])
    circ(steel, [
      [2.43, 1.9],
      [2.68, 1.84],
      [2.83, 1.74],
      [2.85, 1.58],
      [2.75, 1.5],
      [2.52, 1.47],
    ])
    circ(nozzle, [
      [2.52, 1.47],
      [2.02, 1.44],
      [1.62, 1.46],
      [1.62, 0],
    ])
    circ(steel, [
      [1.62, 0.29],
      [1.91, 0.24],
      [2.04, 0],
    ])
    for (let j = 0; j < 20; j++) {
      const blade = put(power, new T.BoxGeometry(0.046, 1.2, 0.12), nozzle)
      const a = (j * PI) / 10
      blade.rotation.x = a
      blade.position.set(1.665, 0.87 * cos(a), 0.87 * sin(a))
    }
    const pylon = put(power, new T.BoxGeometry(4.63, 1.12, 0.7), steel)
    pylon.position.set(-1.68, 1.92, 0)
    pylon.rotation.z = -0.16
  }
  // A strip of warm reflected sunlight across the winglets and cold
  // overhead fill along the body reproduce moving highlights in a bank.
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 512
  const p = canvas.getContext('2d')!
  const sky = p.createLinearGradient(0, 0, 0, 512)
  sky.addColorStop(0, '#ccd5df')
  sky.addColorStop(0.42, '#809094')
  sky.addColorStop(0.5, '#4e5e67')
  sky.addColorStop(0.72, '#181b20')
  sky.addColorStop(1, '#090e13')
  p.fillStyle = sky
  p.fillRect(0, 0, 1024, 512)
  p.fillStyle = '#ffcb8b'
  p.fillRect(0, 232, 470, 11)
  p.fillStyle = '#e8f4ff'
  p.fillRect(0, 92, 1024, 21)
  p.fillRect(520, 176, 276, 12)
  const env = new T.CanvasTexture(canvas)
  env.colorSpace = T.SRGBColorSpace
  env.mapping = T.EquirectangularReflectionMapping
  scene.environment = env
  scene.environmentIntensity = 0.58
  const light = (color: string, intensity: number, pos: XYZ) => {
    const sun = new T.DirectionalLight(color, intensity)
    sun.position.set(...pos)
    scene.add(sun)
    return sun
  }
  scene.add(new T.HemisphereLight('#cfebff', '#536f76', 0.33))
  const key = light('#d8efff', 1.55, [3, 7, 1.77])
  light('#ffa757', 6.08, [-6, 1.55, -4])
  light('#ffb365', 1.33, [-2, -0.46, 0.5])
  light('#acffe5', 1.25, [5, -1, -1.7])
  const lens = new T.OrthographicCamera(-45, 45, (45 * 9) / 16, (-45 * 9) / 16, 1, 280)
  const pos = new T.Vector3()
  return (c: CanvasRenderingContext2D, t: number, x: number, y: number, width: number, angle: number) => {
    // Counter the camera roll so the fuselage remains aligned to the route.
    const yaw = 0.34 - 0.086 * sin(t * 0.91),
      pitch = 0.264 + 0.032 * Math.min(t, 5)
    lens.position.set(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch)).multiplyScalar(118)
    lens.lookAt(0, 0, 0)
    lens.rotateZ(-Math.atan(Math.tan(yaw) * sin(pitch)))
    plane.rotation.x = 0.082 * sin(t * 1.49 - 0.8)
    key.position.x = 3 - 1.05 * t
    if (width <= 0) return
    gl.setClearColor(0, 0)
    gl.render(scene, lens)
    c.save()
    c.translate(x, y)
    c.rotate(angle)
    // Orthographic nose-to-tail foreshortening under the current bank.
    const w = (width * 90) / (64 * Math.sqrt(1 - (sin(yaw) * cos(pitch)) ** 2))
    const h = (w * 9) / 16
    c.imageSmoothingQuality = 'high'
    c.drawImage(gl.domElement, -w / 2, -h / 2, w, h)
    lamps.forEach((lamp, i) => {
      lamp.getWorldPosition(pos).project(lens)
      const u = (w * pos.x) / 2,
        v = (-h * pos.y) / 2
      const flash = Math.pow(Math.max(0, cos(5 * t)), 64)
      const r = width * (0.017 + 0.013 * flash)
      const glow = c.createRadialGradient(u, v, 0, u, v, r)
      const color = i ? '#86ffcb' : '#ff7762'
      glow.addColorStop(0, '#ffffff')
      glow.addColorStop(0.12, color + 'ca')
      glow.addColorStop(1, color + '00')
      c.fillStyle = glow
      c.fillRect(u - r, v - r, 2 * r, 2 * r)
    })
    c.restore()
  }
}
