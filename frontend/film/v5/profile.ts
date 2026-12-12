import * as T from 'three'
import {
  type Ctx,
  aura,
  bead,
  code,
  gate,
  label,
  light,
  line,
  local,
  mint,
  mix,
  pi,
  s,
  tau,
  white,
} from '../ink'
import { impellers } from '../../src/launch/profiles.json'

// The impeller is sampled as a solid in model space. The same particles
// follow the swept blades as the order, promise and receipt converge.
// Only the metal pins around the final rim are measurements, one per line.
const cos = Math.cos,
  sin = Math.sin
const lead = impellers[0].lines.find((r) => r.po === '4500318907' && r.line === 1)!
const calendar = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})
const fields = [
  ['Requested date', lead.requested],
  ['Promised date', lead.promised],
  ['Receipt date', lead.actual],
]
const silver = '#d1ddd9'
const pitch = (t: number) => -0.8 * (1 - s(1.7, 7.7, t)) + 0.22 * sin(t * 0.74) - 0.08
const yaw = (t: number) => -0.18 * cos(0.62 * t) + 0.28 * (1 - s(0, 3.8, t))
const move = (t: number) => 0.04 * t + 0.075 * sin(0.87 * t) + 0.32 * s(16, 20.2, t)
const angle = (i: number, n: number, t: number) => -pi / 2 + (tau * i) / n + move(t)
const wave = (i: number, n: number, t: number, start: number, span: number) =>
  s(start + (i * span) / n, start + (i * span) / n + 0.58, t)
const divide = (t: number) => s(25.58, 27.68, t)
const focal = 2200
const phase = (t: number, i: number) => (i ? t + 3.1 : t)
function pose(t: number, i: number) {
  const u = phase(t, i)
  const reveal = i ? s(26.02, 28.1, t) : 1
  const exit = s(31.3, 32.6, t)
  const split = divide(t)
  const entry = 1 - s(-0.32, 1.89, t)
  const x = i ? 1393 + (1 - reveal) * 404 : 606 - 71 * split + 31 * sin(0.47 * u) * (1 - split)
  const y = 500 + 26 * split + 14 * sin(0.75 * u) * (1 - split)
  const scale =
    (1 + 1.28 * entry + 0.032 * sin(t * 0.9) + 0.1 * sin(s(4.05, 8.33, t) * pi) - 0.12 * split) *
    (0.76 + reveal * 0.24) *
    (1 + 0.095 * exit)
  const tilt = pitch(u) * (1 - 0.67 * split) - (1 - reveal) * 0.5
  const turn = yaw(u) * (1 - 0.5 * split) + (1 - reveal) * 0.65
  const c1 = cos(tilt),
    s1 = sin(tilt),
    c2 = cos(turn),
    s2 = sin(turn)
  function project(a: number, radius: number, height: number) {
    const x0 = radius * cos(a),
      y0 = radius * sin(a)
    const z1 = y0 * s1 + height * c1
    const z = z1 * c2 - x0 * s2
    const k = (scale * focal) / (focal - z)
    return {
      x: x + k * (x0 * c2 + z1 * s2),
      y: y + k * (y0 * c1 - height * s1),
      z,
      k,
    }
  }
  return { x, y, scale, tilt, turn, reveal, u, project }
}
type Pose = ReturnType<typeof pose>

function cloud() {
  const renderer = new T.WebGLRenderer({
    preserveDrawingBuffer: true,
    antialias: false,
  })
  renderer.setSize(1920, 1080, false)
  renderer.setClearColor(0, 1)
  const scene = new T.Scene()
  const camera = new T.Camera()
  const geo = new T.BufferGeometry()
  const positions: number[] = [],
    ridges: number[] = [],
    seed: number[] = []
  let state = 0x5d1b3
  const rnd = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296
  // Thirty-two nested whorls make up one contoured surface. Clocking the
  // two molds differently lets the viewer follow the original one.
  for (let j = 0; j < 32; j++) {
    const samples = 340 + 47 * j
    for (let k = 0; k < samples; k++) {
      const row = (j + 1) / 32
      const u = k / samples
      const th = tau * u
      const v = rnd(),
        h = rnd()
      const a = ((k % 10) * tau) / 10
      const layer = rnd()
      let r: number, direction: number, z: number
      if (layer < 0.57) {
        r = 76 + 286 * v
        direction = a + 0.83 * v + 0.09 * sin(pi * v) + 0.035 * (rnd() - 0.5)
        z = (-43 + 145 * h) * (1 - v * 0.38)
      } else if (layer < 0.69) {
        r = h > 0.74 ? 51 + v * 34 : 50 + 34 * Number(v > 0.5)
        direction = tau * rnd()
        z = h > 0.74 ? 101 : -43 + rnd() * 144
      } else if (layer < 0.9) {
        r = 362 + 14 * Number(h > 0.75)
        direction = tau * rnd()
        z = -51 + 82 * v
      } else {
        r = 54 + 321 * v
        direction = tau * rnd()
        z = -49
      }
      positions.push(r * cos(direction), r * sin(direction), z)
      ridges.push(row, th, (cos(2 * th + row * 6) + 0.25 * sin(7 * th)) * 8)
      seed.push(rnd(), rnd(), rnd())
    }
  }
  for (const [name, data] of Object.entries({
    position: positions,
    ridge: ridges,
    seed,
  })) {
    geo.setAttribute(name, new T.Float32BufferAttribute(data, 3))
  }
  const parameters = {
    clock: { value: 0 },
    life: { value: 0 },
    pivot: { value: new T.Vector3() },
    lens: { value: new T.Vector3() },
  }
  const mat = new T.ShaderMaterial({
    uniforms: parameters,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    blending: T.AdditiveBlending,
    vertexShader: `
      attribute vec3 ridge;
      attribute vec3 seed;
      uniform float clock, life;
      uniform vec3 pivot, lens;
      const vec3 palette = vec3(.61,.98,.83);
      varying vec3 tint;
      varying float soften;
      const float PI = 3.14159265;
      vec2 turn(vec2 p,float a){
        return vec2(p.x*cos(a)-p.y*sin(a),p.x*sin(a)+p.y*cos(a));
      }
      void main(){
        float q = ridge.x;
        float a = ridge.y;
        float form = smoothstep(4.7+q*.5,7.15+seed.y*.62,life);
        float swirl = sin(form*PI);
        float t = clock;
        vec3 p = position;
        p.xy = turn(p.xy,.61*t + .19*sin(1.48*t) + swirl*1.07 + 2.4*smoothstep(4.,7.1,life));
        float r = q*285.;
        vec2 loop = r*vec2(cos(a)*.805,sin(a));
        loop.x += 32.*sin(loop.y*.017 + .26*t) + 32.*cos(loop.y*.014)*sin(q*PI);
        loop.y += 14.*sin(loop.x*.023-.54*t);
        loop = turn(loop, -.38 + .22*sin(.56*t) + .06*t);
        float rise = 98.*(1.-q*q)+ridge.z+14.*cos(q*11. + 2.1*t);
        float opening = smoothstep(22.,26.7,life);
        vec2 band = vec2(cos(a),sin(a))*(244.+q*65.);
        loop = mix(loop,band,opening);
        vec3 fingerprint = vec3(loop,rise*(1.-opening));
        p = mix(p, fingerprint, form);
        p.xy += swirl*turn(vec2(seed.x*125.,0.),a+t);
        p.z += swirl*380.*(seed.z-.5);
        p.yz = turn(p.yz,lens.x);
        p.xz = turn(p.xz,-lens.y);
        float k = pivot.z*2200./(2200.-p.z);
        vec2 screen = pivot.xy + k*p.xy;
        gl_Position = vec4(screen.x/960.-1.,1.-screen.y/540.,0.,1.);
        float shade = .5+.5*cos(atan(p.y,p.x)*2.-t*1.2+q*2.7*form);
        float highlight = pow(shade,9.);
        float focus = abs(p.z - 64.*sin(.75*t));
        float blur = smoothstep(78.,390.,focus)*9.*(1.-.72*form);
        float pulse = exp(-abs(fract(q - t*.43)-.5)*22.);
        float fleck = pow(seed.z,22.);
        float size = (1.12 + seed.y*1.86 + 1.55*fleck + 1.15*pulse);
        float fade = 1.-.86*opening;
        float intensity = mix(.55+.6*seed.x+.41*highlight, .43+.39*pulse+.33*highlight, form);
        vec3 steel = mix(vec3(.43,.58,.54), vec3(.99,1.,1.),highlight);
        vec3 color = mix(steel, mix(vec3(.24,.56,.47), palette, .46+.46*pulse), form);
        soften = size/(size+blur);
        tint = color * intensity * fade * soften * (.62+fleck+ .55*pulse) * lens.z;
        gl_PointSize = (size + blur)*k;
      }`,
    fragmentShader: `
      varying vec3 tint;
      varying float soften;
      void main(){
        vec2 uv = gl_PointCoord-.5;
        float d = dot(uv,uv);
        float g = (1.-smoothstep(.01,.25,d)) * exp(-(6.-soften*3.)*d);
        gl_FragColor = vec4(tint*g,1.);
      }`,
  })
  const obj = new T.Points(geo, mat)
  obj.frustumCulled = false
  scene.add(obj)
  return (c: Ctx, t: number, p: Pose) => {
    parameters.clock.value = p.u
    parameters.life.value = t
    parameters.pivot.value.set(p.x, p.y, p.scale)
    parameters.lens.value.set(p.tilt, p.turn, p.reveal)
    renderer.render(scene, camera)
    local(c, 1, () => {
      c.globalCompositeOperation = 'lighter'
      c.drawImage(renderer.domElement, 0, 0)
    })
  }
}
let paint: ReturnType<typeof cloud> | undefined

function engraving(c: Ctx, p: Pose, t: number) {
  const { project, x, y, scale } = p
  const shine = t * 0.61
  const ox = 418 * scale * cos(shine),
    oy = 418 * scale * sin(shine)
  const gr = c.createLinearGradient(x - ox, y - oy, x + ox, y + oy)
  const silver = ['#bacac7', '#2d3834', '#151b1a', '#68746f', '#13201f', '#343f3b', '#d5e5e3']
  silver.forEach((v, i) => gr.addColorStop(i / (silver.length - 1), v))
  for (const [radius, weight, high] of [
    [311, 2, 0],
    [326, 1.3, 0],
    [361, 1, 1],
    [393, 1.25, 0],
    [398, 2.1, 0],
  ]) {
    c.beginPath()
    for (let i = 0; i <= 200; i++) {
      const pt = project((i * tau) / 200, radius, high)
      c.lineTo(pt.x, pt.y)
    }
    c.strokeStyle = gr
    c.lineWidth = weight * scale
    c.stroke()
  }
}

function pins(c: Ctx, p: Pose, t: number, index: number) {
  const data = impellers[index]
  const n = data.total
  const sorted = data.lines
    .map((row, i) => {
      const seen = index ? wave(i, n, t, 26.4, 1.7) : wave(i, n, t, 6.3, 1.42)
      const first = index ? 1 : wave(i, n, t, 12.39, 1.92)
      const second = index ? 1 : wave(i, n, t, 17.46, 2.83)
      const signal = first * mix(Number(row.daysVsPromise <= 0), Number(row.daysVsRequest <= 0), second)
      const on = 1 - first + signal
      const a = angle(i, n, p.u)
      const surge = sin(second * pi) + sin(first * pi)
      const shaft = p.project(a, 361, -14)
      const top = p.project(a, 361, 12 + 25 * on + 42 * surge)
      return { seen, first, signal, on, surge, shaft, top, a }
    })
    .sort((a, b) => a.top.z - b.top.z)
  local(c, s(5.83, 7.5, t) * p.reveal, () => engraving(c, p, p.u))
  for (const { seen, first, signal, on, surge, shaft, top, a } of sorted) {
    local(c, seen, () => {
      const k = top.k * (0.3 + 0.7 * seen),
        r = 18 * k
      const tone = first > 0.22 ? mint : silver
      const dx = top.x - shaft.x,
        dy = top.y - shaft.y
      const x = shaft.x + dx * seen,
        y = shaft.y + dy * seen
      c.lineCap = 'round'
      // Light departs a ridge and lands on the corresponding delivery.
      local(c, seen < 1 ? sin(seen * pi) : 0, () => {
        const start = p.project(a - 0.28, 197, 36)
        const control = p.project(a - 0.31, 288, 48)
        c.beginPath()
        c.moveTo(start.x, start.y)
        c.quadraticCurveTo(control.x, control.y, x, y)
        const light = c.createLinearGradient(start.x, start.y, x, y)
        light.addColorStop(0, '#00000000')
        light.addColorStop(1, '#e1fff6')
        c.lineWidth = 1.6
        c.strokeStyle = light
        c.stroke()
        aura(c, x, y, 55, mint, 0.32)
      })
      line(c, shaft.x, shaft.y, x, y, '#222a28', 2 * r)
      const glint = 0.5 + 0.5 * cos(4 * a + t * 1.55)
      const rim = c.createLinearGradient(x - r, y - r, x + r, y + r)
      rim.addColorStop(0, '#e5f4ed')
      rim.addColorStop(0.21, '#495353')
      rim.addColorStop(0.56, '#131d1a')
      rim.addColorStop(0.8, `rgb(${133 + 108 * glint},${148 + 107 * glint},${144 + 111 * glint})`)
      rim.addColorStop(1, '#141a18')
      c.fillStyle = rim
      c.beginPath()
      c.arc(x, y, r, 0, tau)
      c.fill()
      bead(c, x, y, 15 * k, '#141716')
      if (on > 0) {
        aura(c, x, y, (46 + surge * 30) * k, tone, on * (0.28 + surge * 0.4 + 0.11 * glint))
        local(c, on, () => {
          bead(c, x, y, 13.4 * k, tone)
          aura(c, x - 4 * k, y - 5 * k, 11 * k, white, 0.95)
        })
      }
      local(c, surge * 0.8, () => aura(c, x, y, 61 * k, white, 0.46))
      if (signal > 0.5) {
        line(c, x - 6.2 * k, y + 0.1 * k, x - 1.6 * k, y + 4.4 * k, '#104e38', 3.3 * k)
        line(c, x - 1.6 * k, y + 4.4 * k, x + 6.6 * k, y - 4.1 * k, '#104e38', 3.3 * k)
      }
    })
  }
  return sorted.filter((r) => r.signal > 0.5).length
}

function sources(c: Ctx, p: Pose, t: number) {
  const show = gate(t, 0.82, 7.3, 0.74)
  if (!show) return
  const text = 1112 + 48 * (1 - show) - t * 3
  local(c, show, () => {
    code(c, 'ACME    /    ORDER ' + lead.po + ' · ' + lead.line, text, 228, light, 'left', 25)
    label(c, lead.received.toLocaleString('en-US') + ' impellers', text - 4, 328, 80)
    for (const [i, [what, date]] of fields.entries()) {
      const entry = [1.71, 3.68, 4.92][i]
      const appear = s(entry, entry + 0.68, t)
      const sy = 482 + i * 121
      const go = s(entry + 0.25, entry + 1.39, t)
      const path = (q: number) => {
        const a = -1.02 + i * 0.88 + t * 0.066
        const destination = p.project(a, 285, 39)
        return {
          x: mix(text - 52, destination.x, q),
          y: mix(sy, destination.y, s(0, 1, q)) + (i - 1) * sin(pi * q) * 31,
        }
      }
      local(c, appear, () => {
        label(c, what, text, sy + 22 * (1 - appear), 40, silver)
        label(
          c,
          calendar.format(new Date(date)),
          1742,
          sy + 22 * (1 - appear),
          51,
          i === 2 ? mint : white,
          'right',
        )
        const end = path(go)
        c.beginPath()
        for (let l = 0; l <= 48; l++) {
          const { x, y } = path((go * l) / 48)
          c.lineTo(x, y)
        }
        const g = c.createLinearGradient(text - 52, sy, end.x, end.y)
        g.addColorStop(0, '#97c8bb73')
        g.addColorStop(1, '#baeff122')
        c.strokeStyle = g
        c.lineWidth = 1.6
        c.stroke()
        bead(c, text - 52, sy, 5.6, silver)
        local(c, 1 - s(0.86, 1, go), () => {
          aura(c, end.x, end.y, 70, mint, 0.69)
          bead(c, end.x, end.y, 6, mint)
          bead(c, end.x, end.y, 4, white)
        })
      })
    }
  })
}

function figure(c: Ctx, x: number, y: number, n: number, total: number, size: number) {
  label(c, String(n), x, y, size, mint, 'left', 535)
  label(c, 'of ' + total, x + size * 1.25, y + size * 0.095, size * 0.45, white, 'left', 455)
}
function tally(c: Ctx, t: number, n: number, p: Pose) {
  const supplier = impellers[0]
  const show = gate(t, 7.04, 25.96, 0.71)
  const x = 1130 + 26 * cos(0.51 * t) + 52 * (1 - s(7.04, 7.75, t))
  const y = 230 + 8 * sin(0.86 * t)
  local(c, show, () => {
    code(c, 'SUPPLIER PROFILE', x + 2, y - 46, light, 'left', 25)
    label(c, supplier.city, x, y + 34, 81)
    local(c, 1 - s(12.02, 12.58, t), () => {
      label(c, String(supplier.total), x - 7, y + 252, 218, white, 'left', 520)
      label(c, 'impeller deliveries', x, y + 436, 55, silver)
    })
    local(c, s(12.57, 13.07, t) * (1 - s(22.82, 23.28, t)), () => {
      figure(c, x - 6, y + 252, n, supplier.total, 193)
    })

    const basis = s(16.8, 17.75, t)
    local(c, s(12.45, 13.15, t) * (1 - s(0, 0.5, basis)), () => {
      label(c, 'By the promised date', x, y + 422 - 38 * basis, 51, silver)
    })
    local(c, s(0.48, 1, basis), () => {
      label(c, 'By your requested date', x, y + 422 + 38 * (1 - basis), 49, silver)
    })
  })
  // Carry the 41% into the same ring as the second profile comes into view.
  local(c, s(23.28, 23.81, t), () => {
    const shift = s(25.46, 26.67, t)
    const tx = mix(x + 168, p.x, shift),
      ty = mix(y + 252, p.y + 4, shift) - 57 * sin(pi * shift)
    aura(c, tx, ty, 400, '#000000', sin(pi * shift))
    label(c, Math.round((100 * n) / supplier.total) + '%', tx, ty, mix(202, 124, shift), mint, 'center', 535)
  })
}
function pair(c: Ctx, t: number, p: Pose, i: number) {
  const rec = impellers[i]
  const show = i === 0 ? s(26.61, 27.23, t) : s(26.87, 28.27, t)
  local(c, show, () => {
    const x = p.x,
      y = p.y + 36 * (1 - show)
    label(c, rec.city, x, p.y - 108 - 29 * (1 - show), 51, white, 'center')
    if (i) label(c, Math.round((100 * rec.byRequest) / rec.total) + '%', x, y + 4, 124, mint, 'center', 535)
    label(c, rec.byRequest + ' of ' + rec.total, x, y + 111, 41, silver, 'center')
  })
}

export function profile(c: Ctx, t: number) {
  c.save()
  c.fillStyle = '#000'
  c.fillRect(0, 0, 1920, 1080)
  paint ??= cloud()
  const left = pose(t, 0)
  for (const i of [0, 1]) {
    const p = i ? pose(t, 1) : left
    if (p.reveal <= 0) continue
    aura(c, p.x, p.y, 500 * p.scale, '#95c1b6', 0.06 * p.reveal)
    paint(c, t, p)
    const n = pins(c, p, t, i)
    if (i === 0) {
      sources(c, p, t)
      tally(c, t, n, p)
    }
    pair(c, t, p, i)
  }
  local(c, s(25.92, 27.1, t), () => label(c, 'By your requested date', 960, 92, 55, white, 'center'))
  c.restore()
}

// Reuse the same moving fingerprint when the camera travels from physical
// deliveries to the shared record. Here it carries no quantitative rings.
export function core(c: Ctx, t: number, x: number, y: number, z: number) {
  paint ??= cloud()
  const p = pose(10 + t, 0)
  paint(c, 12, { ...p, x, y, scale: z, u: t + 11 })
}
