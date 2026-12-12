import * as T from 'three'
import { type Ctx, s, mix, local, label, code, mint, white, tau, bead, line } from '../ink'

// A swept blade. Each successive section rolls away from the hub, narrowing and
// losing height toward the outlet. The last sections round the discharge edge.
function vane() {
  const pos: number[] = []
  const faces: number[] = []
  const steps = 80
  const capSteps = 8
  const corner = 7
  const sectionSize = 4 * (corner + 1)
  for (let k = 0; k <= steps + capSteps; k++) {
    const f = Math.min(k / steps, 1)
    const cap = (Math.max(0, k - steps) * Math.PI) / (2 * capSteps)
    const r = 0.77 + 2.4 * f
    const a = 0.67 * f + 0.24 * f * f
    const b = a + Math.atan2(r * (0.67 + 0.48 * f), 2.4)
    const w = mix(0.115, 0.071, f)
    const h = 0.58 + 0.43 * (1 - f) ** 2 + 0.035 * Math.sin(Math.PI * f)
    const tip = w * Math.sin(cap)
    const half = w * Math.cos(cap) + 0.0001
    const roll = 0.62 * half
    for (let cornerIndex = 0; cornerIndex < 4; cornerIndex++) {
      for (let j = 0; j <= corner; j++) {
        const angle = -Math.PI * (1 + (cornerIndex + j / corner) * 0.5)
        const y = (cornerIndex < 2 ? h - roll : -0.02) + roll * Math.sin(angle)
        const q =
          ((cornerIndex === 0 || cornerIndex === 3 ? -1 : 1) * (half - roll) + roll * Math.cos(angle)) *
            (1 - (0.24 * y) / h) +
          0.175 * (1 - f) * (y / h) ** 2
        pos.push(
          r * Math.cos(a) + tip * Math.cos(b) + q * Math.sin(b),
          y,
          -r * Math.sin(a) - tip * Math.sin(b) + q * Math.cos(b),
        )
      }
    }
    if (k === 0) continue
    for (let j = 0; j < sectionSize; j++) {
      const i = sectionSize * (k - 1) + j
      const next = sectionSize * (k - 1) + ((j + 1) % sectionSize)
      faces.push(i, next, i + sectionSize, next, next + sectionSize, i + sectionSize)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setIndex(faces)
  geo.computeVertexNormals()
  return geo
}

// A studio of moving soft boxes and narrow edge lights. Use the same light rig
// across moulded PPS and the machined centre. Alpha stores the focus distance.
const vertexShader = `
varying vec3 p, n, localPt;
varying float viewZ;
void main(){
  localPt = position;
  n = mat3(modelMatrix) * normal;
  p = (modelMatrix * vec4(position,1.)).xyz;
  vec4 eye = viewMatrix * vec4(p,1.);
  viewZ = -eye.z;
  gl_Position = projectionMatrix * eye;
}`
const fragmentShader = `
varying vec3 p,n,localPt;
varying float viewZ;
uniform float metal, base, phase, sweep, gain, focal;
float hash(vec3 p){
  p = fract(p*.1031); p += dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
float panel(vec3 r, vec3 axis, float width, float height, float soft){
  vec3 u = normalize(cross(axis,vec3(0.,1.,0.)));
  vec3 v = cross(u,axis);
  vec2 q = abs(vec2(dot(u,r),dot(v,r)));
  float face = max(0.,dot(axis,r));
  vec2 w = vec2(width,height)*face;
  vec2 blur = vec2(soft);
  vec2 box = 1.-smoothstep(w-blur,w+blur,q);
  return box.x*box.y*face;
}
float openSky(vec3 q){
  float r = length(q.xz);
  float f = clamp((r-.77)/2.40,0.,1.);
  float a = .67*f+.24*f*f;
  float th = atan(-q.z,q.x)-phase;
  float d = abs(fract((th - a)*1.59154943+.5)-.5)*.62831853*r;
  float blocked = (1.-smoothstep(.08,.38,d))*(1.-smoothstep(3.06,3.43,r));
  blocked = max(blocked,1.-smoothstep(.72,1.08,r));
  float h = .58+.43*(1.-f)*(1.-f);
  return 1.-blocked*(1.-smoothstep(h-.07,h+.08,q.y));
}
void main(){
  vec3 V = normalize(cameraPosition - p);
  vec3 N = normalize(n);
  float r = length(localPt.xz);
  float th = atan(-localPt.z,localPt.x);
  float gr = hash(floor(localPt*312.))-.5;
  float fine = hash(floor(localPt*1440.))-.5;
  float striation = sin(r*624.)*.4 + sin(r*1181.)*.2 + sin(r*127.)*.4;
  float nick = (gr+fine)*(.037-.027*metal)+metal*.024*striation;
  N = normalize(N+vec3(nick,-.2*nick,.5*nick));
  vec3 R = reflect(-V,N);
  float fres = pow(1.-clamp(dot(N,V),0.,1.),4.);
  vec3 key = normalize(vec3(cos(sweep),.62,sin(sweep)));
  vec3 fill = normalize(vec3(-.6,.65,.95));
  vec3 edge = normalize(vec3(.4,.13,-1.));
  vec3 ice = vec3(.73,.96,1.);
  vec3 green = vec3(.27,1.,.72);
  vec3 gold = vec3(1.,.8,.61);
  float soft = .245 - metal*.13;
  vec3 strip = normalize(vec3(.33*cos(sweep),1.,-.66+.13*sin(sweep)));
  vec3 cap = normalize(vec3(.72,1.,.51));
  float shadow=1.;
  for(int j=1;j<=6;j++) shadow=min(shadow,openSky(p+key*(.21*float(j))));
  shadow=.22+.78*shadow;
  float eye = smoothstep(-1.,1.,.68*p.x+.47*p.z+1.5*cos(sweep));
  float peak = mix(.46,1.15,eye);
  vec3 light =
    panel(R,key,.75,.19,soft)*vec3(1.)*7.0*shadow +
    panel(R,cap,.66,.28,soft+.18)*ice*2.35*peak +
    panel(R,strip,.88,.13,soft*.77)*ice*4.9*peak +
    panel(R,fill,.56,.58,soft+.18)*ice*1.6 +
    panel(R,edge,1.56,.16,soft*.99)*green*7.2 +
    panel(R,normalize(vec3(.93,.18,.12)),.11,1.3,soft)*gold*4.9;
  float diff = .07 + max(dot(N,key),0.)*1.56*shadow + max(dot(N,fill),0.)*.29;
  vec3 col = vec3(.015,.018,.019)*diff*peak*(1.+metal*3.);
  col += light*(.116+metal*.47+fres*.5) + ice*fres*(.096+.03*diff);
  if(metal>.5){
    float angle = atan(p.x,p.z)+sweep*.38;
    float w = .02+1.23*pow(abs(cos(angle)),5.)+.72*pow(abs(cos(angle*2.)),26.);
    col = col*.56+mix(gold,ice,.5)*w*abs(N.y);
  }
  col *= 1.+nick*4.+metal*.09*striation;
  float ao = .45+.55*smoothstep(-.05,.48,localPt.y);
  if(base>.5){
    float f = clamp((r-.77)/2.40,0.,1.);
    float a = .67*f+.24*f*f;
    float d = abs(fract((th - a)*1.59154943+.5)-.5)*.62831853*r;
    ao = .044+.39*smoothstep(.04,.66,d);
    ao*=.38+.62*shadow;
    ao *= .28+.72*smoothstep(.8,1.5,r);
    ao = mix(ao,1.,smoothstep(3.21,3.32,r));
  }
  if(metal>.5) ao = .38+.62*smoothstep(.3,1.01,localPt.y);
  col *= ao*gain;
  col = pow(col/(.65+col),vec3(.54));
  gl_FragColor = vec4(col, clamp(.5+(viewZ-focal)*.105,0.,1.));
}`

// Focus falls off across the blades only at macro distances. A short directional
// shutter follows the projected rotor axis, including its perspective tilt.
const lens = `
uniform sampler2D pass;
uniform vec2 center;
uniform float blur, motion, roll, angle;
varying vec2 coord;
void main(){
  vec2 px = vec2(1./1920.,1./1080.);
  vec4 c = .25 * (
      texture2D(pass,coord+px*vec2(-.28,-.28)) +
      texture2D(pass,coord+px*vec2(.28,-.28)) +
      texture2D(pass,coord+px*vec2(-.28,.28)) +
      texture2D(pass,coord+px*vec2(.28,.28)));
  float rad = abs(c.a-.5)*blur*2.;
  float co=cos(roll), si=sin(roll);
  mat2 rot=mat2(co,si,-si,co);
  vec2 loc = transpose(rot)*((coord-center)/px);
  vec2 vel = rot*vec2(-loc.y/angle,loc.x*angle)*motion;
  float amount=length(vel);
  vec3 col=c.rgb;
  if((rad>.32 || amount>1.) && c.a>.001){
    float weight=1.;
    for(int i=1;i<=16;i++){
      float k=float(i);
      vec2 offset=vec2(cos(2.4*k),sin(2.4*k))*(sqrt(k/16.)*rad) + vel*(k/16.-.53125);
      vec4 b=texture2D(pass,coord+offset*px);
      float w=smoothstep(.0,.08,b.a);
      col+=b.rgb*w;
      weight+=w;
    }
    col/=weight;
  }
  float d=distance(coord,vec2(.5,.52));
  col*=1.-.52*d*d;
  gl_FragColor=vec4(col,1.);
}`

export function createRotor() {
  const renderer = new T.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true })
  renderer.setSize(1920, 1080, false)
  renderer.setClearColor(0, 0)
  // Sample at 4K to resolve the fine moving ridges on delivery at 1080p.
  const target = new T.WebGLRenderTarget(3840, 2160, { samples: 2 })
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(36, 16 / 9, 0.06, 60)
  const wheel = new T.Group()
  scene.add(wheel)
  const phase = { value: 0 },
    sweep = { value: 0 },
    gain = { value: 1 },
    focal = { value: 0 }
  const finish = (metal = 0, base = 0) =>
    new T.ShaderMaterial({
      uniforms: { phase, sweep, gain, focal, metal: { value: metal }, base: { value: base } },
      vertexShader,
      fragmentShader,
    })
  const plastic = finish(),
    steel = finish(1)
  const lathe = (mat: T.Material, profile: number[][]) => {
    const geo = new T.LatheGeometry(
      profile.map(([r, y]) => new T.Vector2(r, y)),
      384,
    )
    wheel.add(new T.Mesh(geo, mat))
  }
  lathe(finish(0, 1), [
    [0.4, -0.31],
    [3.16, -0.31],
    [3.21, -0.3],
    [3.28, -0.255],
    [3.305, -0.226],
    [3.31, -0.2],
    [3.31, -0.16],
    [3.306, -0.15],
    [3.28, -0.142],
    [3.28, -0.117],
    [3.306, -0.105],
    [3.31, -0.096],
    [3.31, -0.05],
    [3.305, -0.026],
    [3.287, -0.008],
    [3.26, 0],
    [3.23, 0],
    [0.4, 0],
    [0.4, -0.31],
  ])
  lathe(plastic, [
    [0.365, -0.52],
    [0.79, -0.52],
    [0.816, -0.49],
    [0.816, -0.4],
    [0.851, -0.32],
    [0.97, -0.02],
    [0.91, 0.042],
    [0.861, 0.16],
    [0.849, 0.33],
    [0.839, 0.95],
    [0.826, 1.01],
    [0.787, 1.045],
    [0.759, 1.05],
    [0.689, 1.05],
    [0.665, 1.045],
    [0.645, 1.029],
    [0.64, 1.018],
    [0.64, 0.976],
    [0.365, 0.976],
    [0.365, -0.52],
  ])
  lathe(steel, [
    [0.333, -0.56],
    [0.585, -0.56],
    [0.61, -0.535],
    [0.61, 1.047],
    [0.603, 1.067],
    [0.592, 1.076],
    [0.569, 1.076],
    [0.564, 1.073],
    [0.56, 1.059],
    [0.544, 1.059],
    [0.541, 1.073],
    [0.535, 1.076],
    [0.39, 1.076],
    [0.377, 1.07],
    [0.339, 1.031],
    [0.333, 1.022],
    [0.333, -0.56],
  ])
  const blade = vane()
  for (let i = 0; i < 10; i++) {
    const mesh = new T.Mesh(blade, plastic)
    mesh.rotation.y = (tau * i) / 10
    wheel.add(mesh)
  }
  const center = new T.Vector2()
  const pp = new T.ShaderMaterial({
    uniforms: {
      pass: { value: target.texture },
      center: { value: center },
      blur: { value: 0 },
      motion: { value: 0 },
      roll: { value: 0 },
      angle: { value: 1 },
    },
    vertexShader: `varying vec2 coord;void main(){coord=uv; gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: lens,
  })
  const screen = new T.Mesh(new T.PlaneGeometry(2, 2), pp)
  const flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  return (c: Ctx, t: number) => {
    // The same model appears again as the pump returns to work.
    const ending = t >= 8
    const u = t - 8
    const reveal = s(0.88, 3.72, t)
    const identify = s(3.32, 4.55, t)
    const tilt = s(4.5, 8.5, t)
    const dive = s(0.96, 4.05, u)
    const pitch = ending
      ? mix(0.55, 1.53, s(0, 3.8, u))
      : 0.41 + 0.15 * s(0, 1.56, t) + 0.69 * reveal - 0.72 * tilt
    const roll = ending ? -0.36 + 0.5 * s(0, 3.7, u) : -0.4 + 0.64 * reveal - 0.77 * tilt
    const distance = ending ? mix(12.05, 1.01, dive) : 3.67 + 0.55 * t + 6.84 * reveal - 0.92 * tilt
    const angle = ending
      ? 2.45 + 0.47 * u + 0.85 * u * u
      : 0.4 + 0.46 * t + 2.65 * s(0.6, 3.66, t) + 0.3 * s(6, 8, t)
    const offset = ending ? 0 : 345 * identify
    const focus = new T.Vector3(
      ending ? 0 : -0.97 * (1 - reveal),
      0.34 + (ending ? 0.5 * dive : 0.28 * (1 - reveal)),
      ending ? 0 : 0.93 * (1 - reveal),
    )
    camera.position.copy(focus).add(new T.Vector3(0, Math.sin(pitch) * distance, Math.cos(pitch) * distance))
    camera.lookAt(focus)
    camera.rotateZ(-roll)
    camera.setViewOffset(1920, 1080, -offset, 0, 1920, 1080)
    camera.updateMatrixWorld()
    const axis = new T.Vector3(0, 0.58, 0).project(camera)
    center.set(0.5 + 0.5 * axis.x, 0.5 + 0.5 * axis.y)
    phase.value = angle
    wheel.rotation.y = angle
    sweep.value = ending ? -2.07 + 0.87 * u : -2.57 + 1.6 * s(-0.3, 1.6, t) + 0.57 * t
    gain.value = ending ? 1.14 : mix(0.31, 1.19, s(-0.04, 0.55, t))
    focal.value = distance - 0.09
    pp.uniforms.blur.value = ending ? 0.8 + 8 * dive : mix(28, 1.8, reveal)
    pp.uniforms.motion.value = ending
      ? (0.47 + 1.7 * u) * 0.032
      : 0.006 + 0.033 * Math.sin(Math.PI * s(0.6, 3.66, t))
    pp.uniforms.roll.value = roll
    pp.uniforms.angle.value = Math.sin(pitch)
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    renderer.render(screen, flat)
    local(c, ending ? 1 - s(3.82, 3.958, u) : 1, () => c.drawImage(renderer.domElement, 0, 0))
    if (ending) return
    local(c, s(3.85, 4.36, t) * (1 - s(7.5, 7.99, t)), () => {
      const x = 184 - 36 * s(3.75, 4.66, t)
      label(c, 'Impeller', x, 509, 144, white, 'left', 520)
      code(c, 'CMP-ECP-003', x + 8, 642, mint, 'left', 34)
      const reach = s(4.05, 4.82, t)
      const x0 = x + 300
      const x1 = mix(x0, 848, reach)
      line(c, x0, 642, x1, 642, '#83e2ba99', 2)
      if (reach > 0) bead(c, x1, 642, 6 * reach, mint)
    })
  }
}
