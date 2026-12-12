import * as T from 'three'
import { feature } from 'topojson-client'
import type { Topology, GeometryCollection } from 'topojson-specification'
import land from 'world-atlas/land-50m.json'
import feeds from '../../src/launch/intelligence.json'
import { suppliers } from '../../src/launch/proof.json'
import {
  type Ctx,
  picture,
  sheet,
  local,
  mint,
  amber,
  white,
  s,
  gate,
  mix,
  bead,
  aura,
  label,
  tau,
  pi,
} from '../ink'

const { cos, sin, pow, exp } = Math
const rad = pi / 180
type Geo = [number, number]
type Project = (lon: number, lat: number) => [number, number, number]
const port: Geo = [114.27, 22.57]
const hamburg: Geo = [9.98, 53.54]

// The shader and every ship, weather vector and port on the surface use the
// same orthographic projection and clock. Black Marble is the cached NASA
// texture from launch/assets.py. Coastlines come from Natural Earth.
function coast() {
  const m = sheet(4096, 2048)
  const topo = land as unknown as Topology<{ land: GeometryCollection }>
  const shape = feature(topo, topo.objects.land).features[0].geometry
  m.beginPath()
  if (shape.type === 'MultiPolygon')
    for (const poly of shape.coordinates)
      for (const path of poly) {
        path.forEach(([x, y], i) => {
          const u = (4096 * (x + 180)) / 360
          const v = (2048 * (90 - y)) / 180
          if (i) m.lineTo(u, v)
          else m.moveTo(u, v)
        })
        m.closePath()
      }
  m.fillStyle = '#fff'
  m.fill('evenodd')
  return new T.CanvasTexture(m.canvas)
}

const earth = `
uniform sampler2D lights;
uniform sampler2D continents;
uniform vec3 globe;
uniform vec4 pivot;
uniform float time;

float hash(vec2 p){
 vec3 d=fract(p.xyx*vec3(.1031,.1030,.0973));
 d+=dot(d,d.yzx+33.33);
 return fract((d.x+d.y)*d.z);
}
float noise(vec2 p){
 vec2 a=floor(p),d=fract(p);d=d*d*(3.-2.*d);
 return mix(mix(hash(a),hash(a+vec2(1,0)),d.x),mix(hash(a+vec2(0,1)),hash(a+vec2(1,1)),d.x),d.y);
}
void main(){
 vec2 screen=gl_FragCoord.xy;
 vec2 p=(screen-globe.xy)/globe.z;
 float dist=length(p);
 vec3 light=normalize(vec3(-.72,.87,-.08));
 float dawn=max(0.,dot(p/(dist+.001),light.xy));
 float sunset=pow(dawn,12.);
 vec3 sky=mix(vec3(.29,.83,.83),vec3(.94,.99,.9),sunset);
 float height=abs(dist-1.);
 vec3 color=vec3(.001,.002,.003);
 if(dist>1.){
    vec2 grid=(screen+vec2(19.,5.)*time)/6.;
    vec2 cell=floor(grid);
    float star=smoothstep(.988,1.,hash(cell+7.));
    vec2 pos=fract(grid)-vec2(hash(cell)*.6+.2,hash(cell-2.)*.6+.2);
    color+=star*exp(-dot(pos,pos)*68.)*vec3(.29,.34,.34);
    color+=sky*(.025+.26*dawn+.46*sunset)*(.72*exp(-height*90.)+.37*exp(-height*22.)+.13*exp(-height*6.));
 }else{
    vec3 n=vec3(p,sqrt(max(0.,1.-dot(p,p))));
    float v=n.z*pivot.z-n.y*pivot.w;
    float z=n.y*pivot.z+n.z*pivot.w;
    vec2 w=vec2(v*pivot.x-n.x*pivot.y,v*pivot.y+n.x*pivot.x);
    vec2 uv=vec2(atan(w.y,w.x)/6.2831853,asin(clamp(z,-1.,1.))/3.14159265)+.5;
    // At the dateline the longitude wraps by 2 pi. Use continuous
    // derivatives so mip selection doesn't carve a seam in the ocean.
    vec2 dx=dFdx(uv),dy=dFdy(uv);
    dx.x-=floor(dx.x+.5); dy.x-=floor(dy.x+.5);
    float land=textureGrad(continents,uv,dx,dy).r;
    vec3 map=textureGrad(lights,uv,dx,dy).rgb;
    float sharp=map.r-.16*map.b;
    vec3 low=textureGrad(lights,uv,4.*dx,4.*dy).rgb;
    vec3 bloom=textureGrad(lights,uv,16.*dx,16.*dy).rgb;
    float material=noise(uv*112.)*.34+noise(uv*478.)*.22+noise(uv*1600.)*.29+noise(uv*4400.)*.15;
    float day=clamp(dot(n,light)+.065,0.,1.);
    vec3 ground=vec3(.26,.40,.37)*(.31+material*.84);
    vec3 sea=vec3(.038,.145,.151)*(.79+material*.32);
    vec3 albedo=mix(sea,ground,land);
    color=mix(albedo*.24,albedo,day);
    vec3 halfVector=normalize(light+vec3(0.,0.,1.));
    color+=vec3(.69,.78,.72)*pow(max(0.,dot(n,halfVector)),39.)*.54*(1.-land);
    // Warm city lights and low haze on the night side.
    float lit=1.-day*.79;
    float signal=max(0.,sharp-.012)*2.65;
    float halo=max(0.,low.r-.037)*1.1 + max(0.,bloom.r-.06)*.58;
    color+=(vec3(1.,.72,.39)*(signal+halo)+vec3(.18,.37,.45)*signal*signal*.31)*lit;
    // Vary the length of the atmospheric path with incidence at the limb.
    float limb=1.-n.z;
    color+=sky*pow(limb,4.)*(.16+.63*dawn+.55*sunset);
    color+=sky*pow(limb,11.)*(.16+.75*dawn);
    color+=vec3(.32,.68,.72)*pow(limb,1.8)*day*.22;
    // Pull the glowing city grid below the shipment traces on the descent.
    float fall=smoothstep(18.87,20.95,time);
    color=mix(color,vec3(.30,.39,.39)*(1.-exp(-.89*color)),fall);
    color=mix(color,vec3(dot(color,vec3(.31,.60,.09)))*vec3(.75,1.,.92),fall*.63);
 }
 vec2 k=(screen-vec2(960.,540.))/vec2(1160.,890.);
 color*=1.-.59*smoothstep(.26,1.1,dot(k,k));
 color+=.014*(hash(screen+mod(time,31.))-.5);
 gl_FragColor=vec4(color,1.);
}`

// Curves represent shipping lanes, not live individual vessel positions.
const east: Geo[] = [
  port,
  [114.8, 20.7],
  [112.7, 14],
  [108, 5],
  [104.4, 1.55],
  [103.7, 1.15],
  [100.75, 2.7],
  [97, 6.45],
  [87.2, 5.9],
  [80.4, 5.6],
  [76, 6.5],
  [70, 9.3],
  [62, 12.25],
]
const west: Geo[] = [
  [-10.3, 36.3],
  [-10.7, 43.3],
  [-5.7, 49.5],
  [1.44, 50.96],
  [5.2, 53.7],
  [8.2, 54.1],
  hamburg,
]
const suez: Geo[] = [
  ...east,
  [54.4, 13.2],
  [48.3, 12.3],
  [43.4, 12.58],
  [41.2, 15.88],
  [38.8, 20.2],
  [35.2, 26.8],
  [32.5, 29.9],
  [32.38, 31.27],
  [27.2, 33.32],
  [15, 35.63],
  [11.3, 37.5],
  [6.4, 37.8],
  [-1.4, 36],
  [-6.3, 35.9],
  ...west,
]
const cape: Geo[] = [
  ...east,
  [57, 6],
  [52.3, -4.4],
  [47.6, -14.5],
  [42.75, -19.7],
  [37, -29.4],
  [28.2, -34.2],
  [19.1, -35.91],
  [15.2, -32.5],
  [9.4, -20.4],
  [3.6, -6.7],
  [-10.3, 2.5],
  [-19.6, 14.4],
  [-18.6, 24],
  ...west,
]
const branch: Geo[][] = [
  [[125.4, 36.2], [124.9, 31.7], [124.2, 27], [119.3, 23.7], port],
  [
    [139.7, 34.9],
    [136.4, 32.4],
    [128, 26.8],
    [123, 19.5],
    [117, 18.3],
    [112.7, 14],
  ],
  [
    [146.8, -19.2],
    [142.3, -10.4],
    [131, -7.3],
    [118, -6.2],
    [109.1, -4.8],
    [104.4, 1.55],
  ],
  [
    [72.6, 18.9],
    [70.7, 11.9],
    [73.1, 5.4],
    [79.6, 4.7],
    [92.3, 5.7],
    [97, 6.45],
  ],
  [
    [54.7, 25],
    [56.4, 26.4],
    [60, 22.8],
    [64.2, 16.3],
    [70, 9.3],
  ],
  [
    [-73.88, 40.5],
    [-56.4, 41.1],
    [-28.7, 47.5],
    [-5.7, 49.5],
    [1.44, 50.96],
    [4, 53.3],
  ],
  [
    [-39.2, -9.6],
    [-25.6, 1],
    [-18.9, 12.1],
    [-19.3, 24],
    [-10.3, 36.3],
  ],
  [
    [-17.8, 14.55],
    [-23.6, 9.5],
    [-19.5, 3.8],
    [-6.7, 2.5],
    [8.5, 2.9],
  ],
]

function lane(coords: Geo[]) {
  // Soften the rudder change without swinging the path across the coast.
  const points: T.Vector3[] = []
  coords.forEach(([lon, lat], i) => {
    const at = new T.Vector3(lon, lat, 0)
    if (i > 0) points.push(at.clone().lerp(new T.Vector3(...coords[i - 1]), 0.18))
    points.push(at)
    if (i + 1 < coords.length) points.push(at.clone().lerp(new T.Vector3(...coords[i + 1]), 0.18))
  })
  const path = new T.CatmullRomCurve3(points)
  path.arcLengthDivisions = 1200
  return path.getSpacedPoints(400).map((p) => [p.x, p.y] as Geo)
}
const route = lane(suez),
  detour = lane(cape),
  lanes = branch.map(lane)
function orbit(c: Ctx, project: Project, path: Geo[], t: number, reveal: number, col: string, major = false) {
  if (reveal <= 0) return
  const projected = path.map(([lon, lat]) => project(lon, lat))
  const n = projected.length - 1
  const draw = (weight: number, opacity: number) => {
    c.strokeStyle = col
    c.lineWidth = weight
    c.beginPath()
    for (let i = 0; i <= reveal * n; i++) {
      const [x, y, z] = projected[i]
      if (z <= 0.025 || i === 0 || projected[i - 1][2] <= 0.025) c.moveTo(x, y)
      else c.lineTo(x, y)
    }
    local(c, opacity, () => c.stroke())
  }
  draw(major ? 12 : 5, 0.08)
  draw(major ? 3.2 : 1.55, major ? 0.94 : 0.53)
  for (let i = 0; i < (major ? 6 : 2); i++) {
    const u = (((t * 0.09 + i / (major ? 6 : 2)) % 1) + 1) % 1
    if (u > reveal) continue
    const ix = u * n
    const k = Math.floor(ix)
    const [x, y, z] = projected[k]
    const [dx, dy] = projected[k + 1]
    if (z < 0.04) continue
    const a = mix(x, dx, ix - k),
      b = mix(y, dy, ix - k)
    local(c, s(0.04, 0.31, z), () => {
      aura(c, a, b, major ? 37 : 16, col, 0.63)
      c.translate(a, b)
      c.rotate(Math.atan2(dy - y, dx - x))
      if (major) {
        // Narrow wakes extend behind each hull.
        const g = c.createLinearGradient(-57, 0, 9, 0)
        g.addColorStop(0, col + '00')
        g.addColorStop(1, col)
        c.fillStyle = g
        c.beginPath()
        c.moveTo(-57, -6)
        c.lineTo(9, 0)
        c.lineTo(-57, 6)
        c.fill()
        c.fillStyle = white
        c.beginPath()
        c.moveTo(-8, -3.45)
        c.lineTo(3, -3.45)
        c.lineTo(9, 0)
        c.lineTo(3, 3.45)
        c.lineTo(-8, 3.45)
        c.fill()
      } else bead(c, 0, 0, 2.4, white)
    })
  }
}
function beacon(c: Ctx, x: number, y: number, t: number, col: string, r = 66) {
  for (let i = 0; i < 2; i++) {
    const q = (t * 0.47 + i * 0.5) % 1
    local(c, 0.93 * (1 - q), () => {
      c.beginPath()
      c.arc(x, y, 7 + r * q, 0, tau)
      c.lineWidth = 2.9 - 1.6 * q
      c.strokeStyle = col
      c.stroke()
    })
  }
  aura(c, x, y, 69, col, 0.74)
  bead(c, x, y, 8, col)
  bead(c, x, y, 4.6, white)
}

// Wind field over the North Sea. The gust value comes from the same
// simulated weather provider as the score. The flow is illustrative.
function wind(c: Ctx, project: Project, t: number) {
  const [x, y] = project(...hamburg)
  const [u, v] = project(2, 56)
  for (let i = 0; i < 620; i++) {
    const h = (i * 0.61803398875) % 1
    const age = (i * 0.7729 + t * (0.19 + 0.09 * h)) % 1
    const a = age * 3.4 + sin(i * 4.29) * pi
    const r = 21 + 355 * h
    const p = (j: number) => [u + r * cos(a - j), v + 0.67 * r * sin(a - j) - 0.19 * r * cos(a - j)]
    c.beginPath()
    for (let j = 0; j <= 5; j++) {
      const [a, b] = p(j * 0.033)
      c.lineTo(a, b)
    }
    c.strokeStyle = i % 3 ? '#d7f6f7' : '#9edcd9'
    c.lineWidth = i % 4 ? 2 : 3.1
    local(c, (1 - h * 0.66) * sin(age * pi) * 0.88, () => c.stroke())
  }
  beacon(c, x, y, t, amber, 98)
}

// Only the common port survives the transition from geographical space
// into the schematic. Expanding pulses sit on a shallow perspective plane.
function echo(c: Ctx, t: number, x: number, y: number) {
  const rise = s(19.22, 20.44, t)
  c.fillStyle = '#000'
  local(c, rise, () => c.fillRect(0, 0, 1920, 1080))
  const landing = s(24.68, 26.8, t)
  const pitch = 0.335 + 0.085 * s(20.3, 25.9, t)
  local(c, rise, () => {
    c.save()
    c.translate(x, y)
    c.scale(1, pitch)
    aura(c, 0, 0, 1020, '#1d493f', 0.28)
    for (let j = 0; j < 7; j++) {
      const life = ((t - 18) * 0.138 + j / 7) % 1
      const r = 56 + 1090 * life * (1 + 1.93 * landing)
      c.beginPath()
      c.ellipse(0, 0, r, r, 0, 0, tau)
      c.strokeStyle = '#87dbbc'
      c.lineWidth = 2.78
      local(c, (1 - life) * 0.22, () => c.stroke())
      for (let i = 0; i < 180; i++) {
        const a = (tau * i) / 180 - t * 0.051 + j * 1.67
        local(c, (1 - life) * (0.5 + 0.32 * sin(11 * a + t * 1.1)), () => {
          c.fillStyle = '#a5d5c6'
          c.fillRect(cos(a) * r - 1.42, sin(a) * r - 2, 2.84, 5.6)
        })
      }
    }
    c.restore()
    const flare = s(24.13, 26.6, t)
    local(c, flare, () => {
      c.translate(x, y)
      c.scale(1, 0.044 + 0.043 * flare)
      aura(c, 0, 0, 421 + 810 * flare, amber, 0.95)
    })
  })
}

// A hub diagram lifts off the coast as the camera descends. Only the port
// itself is georeferenced. Supplier names and counts follow the recorded run.
function connections(c: Ctx, t: number, x: number, y: number) {
  const close = s(24.68, 26.8, t)
  const size = 1 + 0.09 * s(19.2, 25, t) + 0.95 * close
  const halo = 56 + 14 * sin(t * 2.35)
  aura(c, x, y, 424, '#040907', 0.8)
  for (const [i, supplier] of suppliers.entries()) {
    const side = i ? -1 : 1
    const drift = 1 - s(19.56, 22.17, t)
    const startX = x + side * (522 * size - drift * 62)
    const startY = y - 223 * size - 45 * drift
    const col = i ? mint : '#eceff1'
    const from = 20.04 + i * 0.28
    const alpha = s(from, from + 0.8, t) * (1 - s(24.35, 25.69, t))
    local(c, alpha, () => {
      const name = supplier.name.split(' ')[0]
      aura(c, startX, startY - 104, 288, '#000000', 0.96)
      label(c, name, startX, startY - 160, 65, white, 'center', 548)
      label(c, supplier.shipments + ' shipments', startX, startY - 92, 43, col, 'center')
      beacon(c, startX, startY, t + i, col, 39)
    })
    const n = supplier.shipments
    for (let j = 0; j < n; j++) {
      const lane = j - (n - 1) * 0.5
      const path = (q: number) => {
        const distance = sin(q * pi)
        const xx = mix(startX, x, q) + side * 65 * distance
        const yy = mix(startY, y, q) + (-65 + lane * 43) * distance
        return [xx, yy]
      }
      const begin = 21.22 + i * 0.087 + j * 0.318
      const travel = s(begin, begin + 2.55, t)
      const link = s(begin - 0.86, begin + 1.32, t)
      local(c, (1 - s(24.83, 25.99, t)) * link, () => {
        const g = c.createLinearGradient(startX, startY, x, y)
        g.addColorStop(0, col + '6b')
        g.addColorStop(0.55, col)
        g.addColorStop(1, amber)
        c.lineWidth = 3.45
        c.strokeStyle = g
        c.beginPath()
        for (let k = 0; k <= 66; k++) {
          const [a, b] = path((k / 66) * link)
          c.lineTo(a, b)
        }
        c.stroke()
        const [a, b] = path(travel)
        aura(c, a, b, 58, travel > 0.77 ? amber : col, 0.64)
        bead(c, a, b, 10.3, white)
        local(c, s(0.93, 1, travel), () => aura(c, x, y, halo * 2.5, amber, 0.12))
      })
    }
  }
  local(c, s(22.13, 23.05, t) * (1 - s(25.54, 26.22, t)), () => {
    const total = suppliers.reduce((n, row) => n + row.shipments, 0)
    aura(c, x, y + 128, 311, '#000000', 0.94)
    label(c, 'Yantian', x, y + 119 + 26 * close, 89, white, 'center', 545)
    label(c, total + ' shipments  ·  1 port', x, y + 212 + 26 * close, 45, amber, 'center', 490)
  })
  local(c, s(19.15, 20.33, t), () => beacon(c, x, y, t, amber, 117 + close * 197))
}

function number(
  c: Ctx,
  x: number,
  y: number,
  headline: string,
  value: string,
  suffix: string,
  remark: string,
  alpha: number,
) {
  local(c, alpha, () => {
    const center = x + 36 * (1 - alpha)
    label(c, headline, center, y - 156, 62, white, 'center', 545)
    if (suffix === '%') {
      label(c, value, center + 42, y, 152, amber, 'right', 554)
      label(c, suffix, center + 50, y + 25, 78, amber, 'left', 520)
    } else {
      // Tabular spacing keeps the score's decimal and denominator still.
      const slots = [-194, -96, -31, 33]
      for (const [i, digit] of [...value].entries())
        label(c, digit, center + slots[i], y, 152, amber, 'center', 554)
      label(c, suffix, center + 93, y + 31, 61, '#c4d2cc', 'left', 500)
    }
    label(c, remark, center, y + 143, 43, '#c7ddd4', 'center', 475)
  })
}

export async function createRadar() {
  const image = await picture('earth.jpg')
  const texture = new T.Texture(image)
  texture.needsUpdate = true
  const mask = coast()
  for (const map of [mask, texture]) {
    map.wrapS = T.RepeatWrapping
    map.minFilter = T.LinearMipmapLinearFilter
  }
  const renderer = new T.WebGLRenderer({ antialias: false, alpha: false })
  renderer.setSize(1920, 1080, false)
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const globe = new T.Vector3(),
    pivot = new T.Vector4()
  const time = { value: 0 }
  const planet = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: {
        lights: { value: texture },
        continents: { value: mask },
        globe: { value: globe },
        pivot: { value: pivot },
        time,
      },
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: earth,
    }),
  )
  const market = feeds.markets.find((v) => v.question.includes('Red Sea'))!
  return (c: Ctx, t: number) => {
    const wide = s(0, 5.47, t)
    const north = s(3.31, 8.69, t)
    const recede = s(8.17, 11.61, t)
    const asia = s(13.13, 19.74, t)
    const descend = s(18.64, 22.63, t)
    const shift = s(18.63, 20.96, t)
    const down = s(24.7, 27.56, t)
    const drift = s(2.4, 19.4, t)
    const lon = (158 - 67 * wide - 85 * north + 25 * recede + 9 * drift + 74.27 * asia) * rad
    const lat = (13 + 6 * wide + 25 * north - 34 * recede + 12.57 * asia) * rad
    const radius = 340 + 531 * wide + 258 * north - 569 * recede + 22 * drift
    const r = radius * exp(1.95 * descend + 0.5 * s(20.3, 26.85, t) + 1.08 * down)
    const x = 960 + 218 * wide - 149 * north - 415 * recede + 346 * shift
    const y = 494 + 120 * wide - 27 * north - 91 * recede + 94 * shift - 50 * down
    globe.set(x, 1080 - y, r)
    pivot.set(cos(lon), sin(lon), cos(lat), sin(lat))
    time.value = t
    if (t < 20.44) renderer.render(planet, camera)
    const project: Project = (a, b) => {
      const h = rad * a - lon,
        z = rad * b,
        f = cos(h) * cos(z)
      return [
        x + r * sin(h) * cos(z),
        y + r * (sin(lat) * f - cos(lat) * sin(z)),
        cos(lat) * f + sin(lat) * sin(z),
      ]
    }
    const [px, py] = project(...port)
    c.save()
    if (t < 20.44) c.drawImage(renderer.domElement, 0, 0)
    c.lineJoin = 'round'
    c.lineCap = 'round'
    local(c, gate(t, 0.53, 19.84, 1.42), () => {
      local(c, 1 - s(9.26, 11.8, t) * 0.8, () => {
        for (const [i, lane] of lanes.entries()) {
          const q = 1.24 + i * 0.4
          orbit(c, project, lane, t + i, s(q, q + 1.65, t), mint)
        }
      })
      local(c, 1 - 0.56 * s(11.9, 14.2, t), () => orbit(c, project, route, t, s(0.8, 5.65, t), mint, true))
      orbit(c, project, detour, t - 10, s(11.28, 14.34, t), amber, true)
    })
    local(c, gate(t, 0.52, 19.87, 1.14), () => beacon(c, px, py, t, mint))
    local(c, gate(t, 5.19, 9.79, 1.32), () => wind(c, project, t))
    local(c, gate(t, 2.1, 10.18, 0.86), () => {
      const g = c.createLinearGradient(0, 0, 905, 0)
      g.addColorStop(0, '#000000ec')
      g.addColorStop(0.61, '#00000099')
      g.addColorStop(1, '#00000000')
      c.fillStyle = g
      c.fillRect(0, 0, 905, 1080)
      const xx = 110 + 31 * s(2, 10.1, t)
      label(c, 'Shortage Radar', xx, 338 - 14 * s(2, 8, t), 84, white, 'left', 554)
      local(c, gate(t, 4.24, 6.41, 0.4), () =>
        label(c, 'Ship tracking', xx + 3, 435 - 12 * s(2, 8, t), 51, mint),
      )
      local(c, gate(t, 6.38, 8.41, 0.4), () =>
        label(c, feeds.weather.gustKmh + ' km/h gusts', xx + 3, 435 - 12 * s(2, 8, t), 51, mint),
      )
      local(c, gate(t, 8.39, 10.1, 0.38), () =>
        label(c, 'News & trade alerts', xx + 3, 435 - 12 * s(2, 8, t), 51, mint),
      )
    })
    local(c, gate(t, 10.13, 19.88, 0.96), () => {
      aura(c, 1514, 515, 465, '#000000', 0.68)
      number(
        c,
        1514,
        508,
        'Polymarket',
        String(market.yes),
        '%',
        'Red Sea detours',
        gate(t, 10.59, 15.04, 0.5),
      )
      const score = mix(feeds.supplier.withoutMarkets, feeds.supplier.total, s(16.03, 17.41, t))
      number(
        c,
        1514,
        508,
        'Supplier risk',
        score.toFixed(1),
        '/ 100',
        'Guangzhou ProRotor',
        gate(t, 15.04, 19.54, 0.59),
      )
    })
    local(c, gate(t, 2.76, 19.57, 0.58), () => {
      c.shadowColor = '#000'
      c.shadowBlur = 14
      const position = s(9.5, 11.44, t)
      label(c, 'Simulated signals', 1818 - 142 * position, 88 + 35 * position, 38, '#d7e5df', 'right', 490)
    })
    if (t >= 19.15) {
      echo(c, t, px, py)
      connections(c, t, px, py)
    }
    local(c, s(24.71, 26.73, t), () => {
      aura(c, px, py, 212 + pow(down, 2) * 1560, '#ffb878', 0.75)
      aura(c, px, py, 73 + pow(down, 3) * 833, '#fff5df', 0.98)
    })
    c.restore()
  }
}
