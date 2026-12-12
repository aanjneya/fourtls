import * as T from 'three'
import { type Ctx, local, s, mix, label, amber, white, tau } from '../ink'
import { radar } from '../../../launch/v4/scout.json'

// Stock moves on two independently lit sets of belts. A common drive slows
// to a halt as the last bank of overhead lights switches off.
const vertex = `
attribute float surface;
varying float kind, depth;
varying vec3 p, n, object;
void main(){
  object=position;
  kind=surface;
  n=mat3(instanceMatrix)*normal;
  vec4 world=instanceMatrix*vec4(position,1.);
  p=world.xyz;
  vec4 eye=viewMatrix*world;
  depth=-eye.z;
  gl_Position=projectionMatrix*eye;
}
`
const fragment = `
varying float kind,depth;
varying vec3 p,n,object;
uniform float time,focus;
float noise3(vec3 n){
  n=fract(n*.1137);
  n+=dot(n,n.yzx+17.71);
  return fract((n.x+n.y)*n.z);
}
float lobe(float x){return exp(-x*x);}
void main(){
  vec3 norm=normalize(n);
  vec3 view=normalize(cameraPosition-p);
  vec3 dir=reflect(-view,norm);
  float q=length(object.xz);
  float gr=noise3(floor(object*318.))-.5;
  float edge=pow(1.-clamp(dot(view,norm),0.,1.),4.);
  vec3 tint=p.x<0.?vec3(.48,.98,.79):vec3(1.,.72,.47);
  vec3 ice=vec3(.87,.97,1.);
  float bright=.19+.81*lobe(sin(p.z*.53+1.4*time)*1.32);
  bright*=.40+.60*lobe(sin(p.x*.62+time*.25));
  float power=1.-smoothstep(3.19,3.98,time-(p.z*.010+abs(p.x)*.003));
  float track=length(vec2(dir.x*.9-.66,dir.z*.65+.47));
  vec3 light=vec3(.006,.009,.009)*(.3+max(0.,norm.y));
  light+=ice*(.83*bright+.17)*(.21*lobe(track*2.)+.5*lobe((dir.x+.3+.22*sin(.3*p.z+time))*6.)+.26*lobe((dir.z+.6)*7.));
  light+=ice*(.84*bright+.16)*(1.32*lobe((dir.z+.89)*46.)+.88*lobe((dir.x+.83)*84.)+.86*lobe((dir.x-.71)*37.));
  light+=tint*(.35+.65*bright)*.92*lobe((dir.x-.9)*13.);
  vec3 col=light*(.63+edge);
  if(kind<.5){
    float angle=atan(-object.z,object.x);
    float h=max(0.,object.y);
    float g=clamp((q-.23)/.72,0.,1.);
    float d=abs(fract((angle-.67*g-.24*g*g)*1.59154943+.5)-.5)*.62832*q;
    float occlusion=.08+.67*smoothstep(.0,.17,d);
    col*=.36+.64*smoothstep(.0,.135,h);
    if(q<.961 && h<.006) col*=.29*occlusion;
    col+=.035*edge;
  } else if (kind<1.5){
    float angle=atan(-object.z,object.x)+time*.58;
    col*=1.6;
    col+=ice*.82*pow(abs(cos(angle)),6.)*abs(norm.y);
    col*=.55+.45*smoothstep(-.05,.18,object.y);
  } else if(kind<2.5){
    col*=.047+.071*edge;
    col*=.2+.8*smoothstep(.95,1.31,q);
  } else if(kind<3.5){
    col*=.24;
  } else {
    col=tint*.15;
    if(abs(p.x)<.28)col*=.24;
    if(mod(abs(p.x),9.36)>.25)col*=.24;
    float flash=lobe((p.z-4.+mod(time*14.,22.))*1.33);
    col+=2.*tint*flash;
    col*=.6+.4*cos(p.x*7.);
    power=1.-smoothstep(3.48,4.24,time-p.z*.011);
  }
  float aisle=abs(floor(p.x/2.34)+.5);
  float lane=1.-smoothstep(.54,.65,aisle);
  float back=.01+.99*smoothstep(.5,1.96,time);
  float exposure=mix(back,1.,lane);
  float fade=exp(-max(0.,depth-focus*.88)*mix(.21,.046,smoothstep(.3,1.9,time)));
  float orange=lobe((p.z-(time-3.68)*82.)*.38);
  col=col*(1.+gr*.185)*fade*exposure*power;
  col+=orange*vec3(.70,.27,.078)*.6*max(0.,norm.y)*fade;
  col=pow(col/(.38+col),vec3(.59));
  gl_FragColor=vec4(col,clamp(.5+(depth-focus)/max(focus,2.),.01,.99));
}
`

// A single instanced mesh per level, keeping the ten swept vanes and
// turned bore visible even on the first frame.
function buildRack(detail: number) {
  const pos: number[] = [],
    norm: number[] = [],
    tri: number[] = [],
    surfaces: number[] = []
  function part(geometry: T.BufferGeometry, material: number) {
    const shift = pos.length / 3
    const p = geometry.getAttribute('position'),
      n = geometry.getAttribute('normal')
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i))
      norm.push(n.getX(i), n.getY(i), n.getZ(i))
      surfaces.push(material)
    }
    const index = geometry.index
    if (index) for (let i = 0; i < index.count; i++) tri.push(shift + index.getX(i))
    else for (let i = 0; i < p.count; i++) tri.push(shift + i)
  }
  const on = detail === 1
  const side = on ? 88 : 28
  function lathe(profile: number[][], id: number) {
    part(
      new T.LatheGeometry(
        profile.map(([r, y]) => new T.Vector2(r, y)),
        side,
      ),
      id,
    )
  }
  lathe(
    [
      [0.17, -0.16],
      [0.976, -0.16],
      [0.99, -0.124],
      [0.99, -0.014],
      [0.97, 0],
      [0.17, 0],
    ],
    0,
  )
  lathe(
    [
      [0.16, 0.0],
      [0.29, 0.0],
      [0.26, 0.289],
      [0.248, 0.309],
      [0.17, 0.309],
    ],
    0,
  )
  lathe(
    [
      [0.127, -0.17],
      [0.178, -0.17],
      [0.178, 0.311],
      [0.168, 0.321],
      [0.114, 0.321],
      [0.101, 0.308],
      [0.101, -0.17],
    ],
    1,
  )
  for (let j = 0; j < 10; j++) {
    const steps = on ? 18 : 5
    const section: number[] = [],
      index: number[] = []
    for (let i = 0; i <= steps; i++) {
      const f = i / steps
      const a = 0.67 * f + 0.24 * f * f + (j * tau) / 10
      const r = 0.231 + 0.724 * f,
        h = 0.17 + 0.132 * (1 - f) ** 2
      const b = a + Math.atan2(r * (0.67 + 0.48 * f), 0.724)
      const w = mix(0.034, 0.021, f)
      const points = on
        ? [
            [-1, 0],
            [-0.83, h - 0.018],
            [-0.73, h - 0.006],
            [-0.5, h],
            [0.5, h],
            [0.73, h - 0.006],
            [0.83, h - 0.018],
            [1, 0],
          ]
        : [
            [-1, 0],
            [-0.7, h],
            [0.7, h],
            [1, 0],
          ]
      for (const [p, y] of points) {
        const d = p * w + 0.041 * (1 - f) * (y / h) ** 2
        section.push(Math.cos(a) * r + d * Math.sin(b), y, -Math.sin(a) * r + d * Math.cos(b))
      }
      if (i) {
        const n = points.length
        for (let l = 0; l < n - 1; l++) {
          const k = (i - 1) * n + l
          index.push(k, k + 1, k + n, k + n, k + 1, k + n + 1)
        }
        if (i === steps) for (let k = 1; k < n - 1; k++) index.push(i * n, i * n + k, i * n + k + 1)
      }
    }
    const blade = new T.BufferGeometry()
    blade.setAttribute('position', new T.Float32BufferAttribute(section, 3))
    blade.setIndex(index)
    blade.computeVertexNormals()
    part(blade, 0)
  }
  part(new T.BoxGeometry(2.26, 0.1, 2.284).translate(0, -0.213, 0), 2)
  lathe(
    [
      [1.013, -0.175],
      [1.013, -0.126],
      [1.029, -0.117],
      [1.045, -0.126],
      [1.045, -0.17],
    ],
    3,
  )
  for (const sign of [-1, 1]) {
    part(new T.BoxGeometry(0.046, 0.22, 2.3).translate(sign * 1.126, -0.122, 0), 3)
    part(new T.BoxGeometry(0.011, 0.022, 2.1).translate(sign * 1.124, 0.004, 0), 4)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new T.Float32BufferAttribute(norm, 3))
  geo.setAttribute('surface', new T.Float32BufferAttribute(surfaces, 1))
  geo.setIndex(tri)
  return geo
}

export function createOpening() {
  const renderer = new T.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true })
  renderer.setSize(1920, 1080, false)
  const target = new T.WebGLRenderTarget(2400, 1350, { samples: 4 })
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(42, 16 / 9, 0.05, 110)
  const clock = { value: 0 },
    focus = { value: 0 }
  const mat = new T.ShaderMaterial({
    uniforms: { time: clock, focus },
    vertexShader: vertex,
    fragmentShader: fragment,
    side: T.DoubleSide,
  })
  const meshes = [1, 0].map((level, i) => {
    const mesh = new T.InstancedMesh(buildRack(level), mat, i ? 960 : 58)
    mesh.frustumCulled = false
    scene.add(mesh)
    return mesh
  })
  const flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const finish = new T.ShaderMaterial({
    uniforms: { source: { value: target.texture }, time: clock },
    vertexShader: `varying vec2 uv0; void main(){ uv0=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader: `
    varying vec2 uv0;
    uniform sampler2D source;
    uniform float time;
    void main(){
      vec4 c=texture2D(source,uv0);
      vec3 rgb=c.rgb;
      float blur=abs(c.a-.5)*mix(15.,3.,smoothstep(.9,2.,time));
      vec2 px=vec2(1./1920.,1./1080.);
      for(int i=1;i<=16;i++){
        float k=float(i);
        vec2 d=vec2(cos(2.40*k),sin(2.40*k))*sqrt(k/16.);
        rgb+=texture2D(source,uv0+px*d*blur).rgb;
      }
      rgb/=17.;
      vec2 p=uv0-.5;
      rgb*=1.-1.48*dot(p,p);
      gl_FragColor=vec4(rgb,1.);
    }`,
  })
  const screen = new T.Mesh(new T.PlaneGeometry(2, 2), finish)
  const transform = new T.Matrix4()
  return (c: Ctx, t: number) => {
    const boom = s(0.56, 2.65, t)
    // Integrate a linear deceleration so the belts never reverse.
    const brake = Math.min(0.68, Math.max(0, t - 3.23))
    const u = Math.min(t, 3.91) - (brake * brake) / 1.36
    const d = 3.1 * Math.exp(boom * 2.22) + t * 0.13
    const angle = 0.25 + boom * 1.05 + 0.19 * s(0, 1.15, t)
    const turn = -0.2 + 0.38 * s(0.08, 1.19, t) - 0.53 * s(0.94, 3.61, t)
    const x = -0.22 + boom * 0.34
    const offset = -0.19 * (1 - boom)
    camera.position.set(
      x + Math.sin(turn) * Math.cos(angle) * d,
      Math.sin(angle) * d + offset,
      Math.cos(turn) * Math.cos(angle) * d,
    )
    camera.lookAt(x, 0.06, 0)
    camera.rotateZ(0.18 - 0.54 * s(0.68, 2.92, t))
    focus.value = d - 0.29
    clock.value = t
    for (const mesh of meshes) mesh.count = 0
    for (let j = -15; j < 15; j++) {
      const col = (j + 0.5) * 2.34
      for (let k = -15; k < 15; k++) {
        const sign = j < 0 ? 1 : -1
        const z = 2.31 * k + sign * 2.94 * u
        const mesh = meshes[Number(Math.abs(j + 0.5) > 2 || Math.abs(z) > 6.95)]
        transform.makeTranslation(col, 0, z)
        mesh.setMatrixAt(mesh.count++, transform)
      }
    }
    for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    renderer.render(screen, flat)
    c.save()
    c.fillStyle = '#000'
    c.fillRect(0, 0, 1920, 1080)
    local(c, 1 - s(3.84, 4.45, t), () => c.drawImage(renderer.domElement, 0, 0))
    const wash = c.createRadialGradient(960, 521, 8, 960, 521, 860)
    wash.addColorStop(0, '#000000f5')
    wash.addColorStop(0.58, '#000000c8')
    wash.addColorStop(1, '#00000000')
    local(c, s(1.09, 1.62, t), () => {
      c.fillStyle = wash
      c.fillRect(0, 0, 1920, 1080)
    })
    const progress = s(1.15, 1.62, t)
    local(c, progress * (1 - s(3.15, 3.52, t)), () => {
      c.translate(960, 504 + 52 * (1 - progress))
      const scale = 1.28 - 0.28 * progress - 0.08 * s(1.61, 3.44, t)
      c.scale(scale, scale)
      label(c, radar.startUnits.toLocaleString('en-US'), 0, -64, 267, white, 'center', 542)
      label(c, 'impellers in stock', 0, 145, 65, '#dbede7', 'center', 480)
    })
    local(c, s(3.55, 3.81, t) * (1 - s(4.97, 5.19, t)), () => {
      const k = 1.14 - 0.14 * s(3.48, 4.37, t) + 0.075 * (t - 4.1)
      c.translate(960, 508)
      c.scale(k, k)
      label(c, 'Day ' + radar.firstShortDay, 0, -58, 257, amber, 'center', 546)
      label(c, 'Stockout simulation', 0, 151, 59, '#dcd7d0', 'center', 450)
    })
    c.restore()
  }
}
