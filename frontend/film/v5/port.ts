import * as T from 'three'
import { type Ctx, code, label, local, amber, white, s } from '../ink'

// The moving camera and its reflection share one scene. Distances are in metres.
// This is an illustrative berth, with no attempt to identify a real ship.
const noise = `
  float hash(vec2 p){
    vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float field(vec2 p) {
    vec2 k=floor(p),u=fract(p);u*=u*(3.-2.*u);
    return mix(mix(hash(k),hash(k+vec2(1,0)),u.x),mix(hash(k+vec2(0,1)),hash(k+1.0),u.x),u.y);
  }
`
const worldVertex = `
  varying vec3 p;
  void main(){
    p=(modelMatrix*vec4(position,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`
const sky = `
  varying vec3 p;
  uniform vec3 light;
  ${noise}
  void main(){
    vec3 d=normalize(p-cameraPosition);
    float h=max(.0,d.y);
    float r=distance(d,light);
    vec3 zenith=vec3(.015,.102,.164);
    vec3 haze=vec3(1.,.52,.252);
    vec3 outColor=mix(haze,zenith,smoothstep(.018,.317,h));
    vec2 uv=2.7*d.xz/(h+.09);
    uv.y*=1.83;float clouds=.56*field(uv)+.26*field(uv*2.15)+.115*field(uv*4.5)+.07*field(uv*9.2);
    outColor=mix(outColor,outColor*.21+vec3(.09,.055,.036),smoothstep(.29,.83,clouds)*smoothstep(.08,.209,h));
    outColor+=vec3(.9,.38,.115)*exp(-r*5.45)+vec3(4.,2.,.8)*exp(-r*18.);
    outColor+=vec3(11.,8.,5.)*(1.-smoothstep(.018,.021,r));
    outColor+=vec3(1.,.61,.32)*exp(-abs(d.y-light.y)*72.-r*14.);
    gl_FragColor=vec4(outColor,1.);
  }`

const sea = `
  varying vec3 p;
  uniform sampler2D reflection;
  uniform float t;
  uniform vec3 light;
  uniform float travel;
  ${noise}
  float waves(vec2 uv) {
    vec2 drift=vec2(.65*t,-.58*t);
    float a=field(uv*vec2(.062,.21)-.32*drift);
    float b=field(uv*vec2(.26,.65)+.5*drift+a);
    float c=field(uv*vec2(.63,1.56)-drift*.75+2.*b);
    float d=field(uv*vec2(1.46,4.)+drift+1.5*c);
    return a*.7+b*.32+c*.129+d*.062;
  }
  void main(){
    vec3 eye=normalize(cameraPosition-p);
    float dist=length(cameraPosition-p);
    vec2 uv=p.xz*mat2(.91,-.41,.41,.91);
    float h=waves(uv);
    vec2 g=vec2(waves(uv+vec2(.14,0.))-h,waves(uv+vec2(0.,.14))-h);
    vec3 n=normalize(vec3(-g.x*2.7,1.,-g.y*2.));
    vec2 lookup=gl_FragCoord.xy/vec2(1920.,1080.);
    lookup.y=1.-lookup.y;
    lookup+=vec2(.26,.94)*n.xz*min(1.,200./dist);
    vec3 mirror=texture2D(reflection,lookup).rgb;
    float f=.034+.89*pow(1.-clamp(dot(n,eye),0.,1.),5.);
    vec3 water=vec3(.006,.037,.048)*(1.+h*.47);
    vec3 color=mix(water,mirror,f);
    float spec=pow(max(0.,dot(n,normalize(eye+light))),1150.);
    color+=spec*vec3(13.,6.1,2.1);
    // Turbulence clings to the bow then fans out to both sides.
    vec2 q=vec2(130.+travel-p.x,abs(p.z));
    float side=19.*sqrt(clamp((q.x+1.)/53.,0.,1.));
    float arc=side+.048*q.x;
    float err=abs(q.y-arc);
    float trail=exp(-err/(1.3+.045*max(q.x,0.)))*exp(-max(q.x,0.)*.012);
    float detail=field(uv*2.7+vec2(2.3*t,.24*t))*.55+field(uv*1.13-t)*.45;
    float inner=exp(-abs(q.y-side)/(1.1+.024*max(q.x,0.)));
    float foam=smoothstep(.15,.65,trail*.63+inner*.49+detail-.62+(h-.5)*.41)*smoothstep(-2.,4.,q.x);
    color=mix(color,vec3(.62,.59,.53),foam*.85);
    color+=vec3(.3,.2,.1)*smoothstep(215.,800.,dist);
    gl_FragColor=vec4(color,1.);
  }`
const grade = `
  uniform sampler2D frame;
  uniform float t;
  varying vec2 v;
  ${noise}
  void main(){
    vec3 base=texture2D(frame,v).rgb;
    vec3 glow=vec3(0.);
    for(int k=0;k<12;k++) {
      float a=float(k)*2.3999;
      vec2 b=vec2(cos(a),sin(a))*float(k)*vec2(.0016,.0025);
      glow+=max(vec3(0.),texture2D(frame,v+b).rgb-.96);
    }
    vec3 x=(base+glow*.009)*.87;
    x*=1.15-.84*dot(v-.5,v-.5);
    x=1.-exp(-x*1.25);
    x=pow(max(x,vec3(.0)),vec3(.52,.51,.49));
    x+=.018*(hash(gl_FragCoord.xy+t)-.5);
    gl_FragColor=vec4(x,1.);
  }`

type V = [number, number, number]
const point = (p: V) => new T.Vector3(...p)
function boxes(parent: T.Object3D) {
  const block = new T.BoxGeometry(1, 1, 1)
  const batches = [
    new T.MeshStandardMaterial({ roughness: 0.72 }),
    new T.MeshBasicMaterial(),
    new T.MeshStandardMaterial({ roughness: 0.68 }),
  ]
  const transforms: { m: T.Matrix4; color: T.Color }[][] = [[], [], []]
  // Pressed steel ribs, corner fittings and frame rails are resolved using
  // derivatives so the distant stacks do not flicker between frames.
  batches[2].onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 vBox;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vBox=position;')
    shader.fragmentShader =
      'varying vec3 vBox;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
       #include <color_fragment>
       vec3 face=abs(vBox);
       bool end=face.x>.4999;
       float u=end?vBox.z*7.:vBox.x*35.;
       float y=face.y>.4999?face.z:face.y;
       float edge=max(end?face.z:face.x,y);
       float rib=(sin(u*6.283)+.28*sin(u*12.566))*(1.-smoothstep(.18,1.,fwidth(u)));
       diffuseColor.rgb*=1.+.42*rib;
       diffuseColor.rgb*=1.-.44*smoothstep(.465,.494,edge);
       if(end)diffuseColor.rgb*=.69+.38*smoothstep(.76,.98,cos(25.1*vBox.z));
       if(y<.08&&abs(vBox.x+.32)<.062&&face.z>.499)diffuseColor.rgb*=1.96;
     `,
      )
  }
  function box(pos: V, dims: V, color: number, batch = 0, rot = new T.Quaternion()) {
    transforms[batch].push({
      m: new T.Matrix4().compose(point(pos), rot, point(dims)),
      color: new T.Color(color),
    })
  }
  function beam(a: V, b: V, w: number, col: number, d = w) {
    const vector = point(b).sub(point(a))
    const length = vector.length()
    const mid = point(a).lerp(point(b), 0.5)
    box(
      [mid.x, mid.y, mid.z],
      [w, length, d],
      col,
      0,
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), vector.normalize()),
    )
  }
  function finish() {
    transforms.forEach((items, i) => {
      if (!items.length) return
      const mesh = new T.InstancedMesh(block, batches[i], items.length)
      items.forEach(({ m, color }, j) => {
        mesh.setMatrixAt(j, m)
        mesh.setColorAt(j, color)
      })
      mesh.castShadow = i !== 1
      mesh.receiveShadow = i !== 1
      parent.add(mesh)
    })
  }
  return { box, beam, finish }
}

const colors = [
  0xbd6940, 0x9a3e21, 0x7d4234, 0x515e55, 0xd1c4a4, 0x6a716c, 0x25535b, 0x433d35, 0x304354, 0x993928,
  0x394751,
]
function ship(rnd: () => number) {
  const body = new T.Group()
  const { box, beam, finish } = boxes(body)
  const ivory = 0xd6cbb4,
    blue = 0x193043,
    black = 0x111f22
  // The hull is lofted through stations from the transom to the stem.
  const stations = [
    [-132, 15],
    [-128, 17],
    [-120, 18.3],
    [-110, 19],
    [-84, 19],
    [70, 19],
    [85, 18.6],
    [100, 17.1],
    [113, 14],
    [120, 11],
    [126, 7.8],
    [130, 4.7],
    [133, 1.8],
    [134, 0.3],
  ]
  const rows = [
    [-5, 0.82],
    [0, 0.91],
    [1.6, 0.93],
    [8, 0.983],
    [12, 1],
    [12.52, 1],
  ]
  const vertices: number[] = [],
    triangles: number[] = []
  for (const sign of [-1, 1]) {
    const first = vertices.length / 3
    for (const [x, w] of stations) {
      for (const [y, k] of rows) {
        const lift = s(104, 135, x)
        vertices.push(x - lift * (12 - y) * 0.34, y + lift * 2.36 * Math.max(y / 12, 0), sign * w * k)
      }
    }
    for (let i = 0; i < stations.length - 1; i++) {
      for (let j = 0; j < rows.length - 1; j++) {
        const a = first + i * rows.length + j,
          b = a + rows.length
        if (sign > 0) triangles.push(a, b, b + 1, a, b + 1, a + 1)
        else triangles.push(a, b + 1, b, a, a + 1, b + 1)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setIndex(triangles)
  geo.computeVertexNormals()
  const steel = new T.MeshStandardMaterial({ roughness: 0.68, side: T.DoubleSide })
  steel.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 localPos;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nlocalPos=position;')
    shader.fragmentShader =
      'varying vec3 localPos;\n' +
      noise +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      vec2 coord=localPos.xy;
      float rust=field(coord*vec2(2.,.13))*.3+field(coord*.35)*.7;
      vec3 color=mix(vec3(.006,.013,.022),vec3(.048,.089,.139),rust);
      color*=.68+.46*smoothstep(.0,.32,fract(coord.y/2.39));
      if(coord.y<1.38)color=vec3(.44,.07,.009)*rust;
      if(coord.y>11.87+2.36*smoothstep(104.,135.,coord.x))color=vec3(.16,.105,.044);
      diffuseColor.rgb=color;
    `,
      )
  }
  const hull = new T.Mesh(geo, steel)
  hull.castShadow = hull.receiveShadow = true
  body.add(hull)
  // Fill the top of the forecastle and run safety railing around its edge.
  const deck = new T.Shape()
  for (const sign of [1, -1]) {
    const path = sign > 0 ? stations : stations.slice().reverse()
    for (let i = 0; i < path.length; i++) {
      const [x, w] = path[i]
      if (i === 0 && sign === 1) deck.moveTo(x, w)
      else deck.lineTo(x, w * sign)
      if (!i) continue
      const [a, d] = path[i - 1]
      const rail = (u: number, h: number): V => {
        const b = a + (x - a) * u
        return [b, 12.5 + s(104, 135, b) * 2.36 + h, (d + (w - d) * u) * sign]
      }
      beam(rail(0, 1), rail(1, 1), 0.115, ivory)
      for (let j = 0; j < Math.ceil(Math.abs(x - a) / 2.8); j++) {
        const u = j / Math.ceil(Math.abs(x - a) / 2.8)
        beam(rail(u, 0), rail(u, 1), 0.091, blue)
      }
    }
  }
  const deckMesh = new T.Mesh(
    new T.ShapeGeometry(deck),
    new T.MeshStandardMaterial({ color: 0x493227, side: T.DoubleSide }),
  )
  deckMesh.rotation.x = -Math.PI / 2
  deckMesh.position.y = 12.4
  body.add(deckMesh)
  for (let i = 0; i < 19; i++) {
    if (i === 3 || i === 4) continue
    const x = -123 + i * 12.77
    const n = i >= 18 ? 10 : i === 0 ? 12 : 14
    const high = i < 3 ? 5 : i < 7 ? 5 : i > 16 ? 4 : i === 12 ? 5 : 7
    for (let j = 0; j < n; j++) {
      const tiers = high - Math.floor(rnd() * 2.13)
      for (let k = 0; k < tiers; k++) {
        box(
          [x, 14.18 + k * 2.77, (j - (n - 1) / 2) * 2.48],
          [12.16, 2.68, 2.39],
          colors[Math.floor(rnd() * colors.length)],
          2,
        )
      }
    }
    for (const z of [-17.59, 17.59]) {
      if (n !== 14) continue
      box([x, 12.76, z], [12.51, 0.24, 0.31], black)
      for (let j = 0; j < 3; j++)
        beam([x - 6.12, 12.82 + j * 2.77, z], [x - 3.1, 15.46 + j * 2.77, z], 0.081, ivory)
      box([x - 6.22, 17.04, z], [0.16, 8.7, 0.26], ivory)
    }
  }
  // Deckhouse, bridge wings, glazing, radars, stack and mast.
  box([-71, 23, 0], [12, 22, 25], ivory)
  for (let i = 0; i < 6; i++) {
    const y = 16 + i * 3.5
    box([-71, y, 0], [13, 0.32, 26], 0xedeadd)
    for (const z of [-12.55, 12.55])
      for (let j = 0; j < 5; j++)
        box([-76 + 2.4 * j, y + 1.28, z], [1.37, 1, 0.14], rnd() < 0.09 ? 0xffbe6c : black, 1)
    for (let j = 0; j < 9; j++) box([-64.96, y + 1.28, -10 + 2.5 * j], [0.15, 0.82, 1.08], black, 1)
  }
  box([-71, 35, 0], [15, 2.6, 39], ivory)
  box([-71, 37.99, 0], [14, 2.2, 38], 0x31404c)
  box([-71, 39.6, 0], [15, 0.69, 40], ivory)
  for (let k = 0; k < 19; k++) box([-64, 37.99, k * 2 - 18], [0.25, 2.4, 0.15], ivory)
  box([-81, 30, 0], [6, 33, 8], 0x873020)
  box([-81, 45, 0], [6.2, 4.1, 8.2], black)
  for (let k = 0; k < 5; k++) box([-81, 48, -3 + 1.5 * k], [1.05, 3, 1.05], black)
  for (let j = -1; j < 2; j++) {
    const z = j * 8
    box([-71, 40.5, z], [3, 2, 2], ivory)
    beam([-71, 41, z], [-71, 53 - 4 * Math.abs(j), z], 0.26, ivory)
    box([-71, 48 - Math.abs(j) * 3, z], [0.27, 0.28, 4.5], ivory)
  }
  for (const z of [-1, 1]) {
    box([114, 14.25, z * 5], [5, 2.6, 6], black)
    beam([110, 14, z * 6], [121, 15, z * 6], 0.2, ivory)
  }
  beam([126, 14, 0], [126, 27, 0], 0.32, ivory)
  box([126, 24, 0], [0.26, 0.28, 4], ivory)
  box([126, 27, 0], [0.72, 0.8, 0.72], 0xffdea8, 1)
  for (const z of [-1, 1]) {
    for (let i = 0; i < 8; i++)
      box([111 + i * 0.13, 2.1 + i * 0.36, z * (14.29 + i * 0.077)], [0.49, 0.1, 0.18], ivory)
    for (const i of [1, 2, 3]) box([-130 + i * 1.32, 10.6, z * (17.35 + 0.44 * i)], [0.83, 0.48, 0.21], black)
    for (const i of [0, 1, 2]) box([119 + i * 0.93, 13.47, z * (11.35 - 0.41 * i)], [0.62, 0.37, 0.15], black)
    for (let i = 0; i < 8; i++) box([-94 + i * 23, 10.42, z * 19.0], [0.69, 0.2, 0.1], ivory)
    beam([104, 9.7, z * 16.72], [114, 9.63, z * 14.17], 0.21, ivory)
    box([-71, 36.64, z * 19.3], [6.4, 0.15, 0.9], black)
  }
  for (const x of [-53, -22, 13, 39, 68, 93]) {
    box([x, 13.3, 18.48], [0.3, 1.67, 0.24], ivory)
    box([x, 14.28, 18.48], [0.71, 0.19, 0.38], 0xffde9d, 1)
  }
  finish()
  return body
}

function harbor(world: T.Scene, rnd: () => number) {
  const { box, beam, finish } = boxes(world)
  const steel = 0x364043,
    paint = 0x8c4c35,
    light = 0xa89776
  box([0, 1, -184], [1560, 5, 170], 0x414040)
  for (let i = -21; i < 15; i++) {
    const x = i * 12.8
    box([x, 2, -99], [2, 4, 1], steel)
    for (let j = 0; j < 11; j++)
      for (let k = 0; k < 2 + Math.floor(rnd() * 4); k++) {
        box(
          [x, 4.9 + 2.8 * k, -158 - j * 2.54],
          [12.2, 2.64, 2.4],
          colors[Math.floor(rnd() * colors.length)],
          2,
        )
      }
  }
  for (let i = -7; i < 4; i++) {
    const x = i * 74 - 17 + (i % 3) * 7
    for (const d of [-1, 1]) {
      const bx = x + 10 * d
      for (const z of [-145, -107]) {
        box([bx, 5, z], [7.3, 3, 3], steel)
        beam([bx, 6, z], [x + 5 * d, 48, z], 2.42, paint, 3.8)
        beam([bx, 12, z], [x + 4.9 * d, 46, z === -145 ? -107 : -145], 0.89, paint)
      }
      beam([x + d * 5, 47, -116], [x + 5 * d, 76, -120], 2.1, paint)
      beam([x + d * 5, 76, -120], [x + d * 5, 48, -146], 1.3, steel)
      for (const z of [-55, -84, -164]) beam([x + d * 5, 76, -120], [x + d * 5, 48, z], 0.32, steel)
      box([x + d * 5, 48, -110], [1.45, 3.6, 133], paint)
      box([x + d * 5, 50, -110], [2, 0.45, 133], light)
      for (let k = 0; k < 15; k++)
        beam([x + d * 5, 46, -46 - k * 4], [x + d * 5, 50, -50 - k * 4], 0.26, light)
    }
    box([x, 51, -151], [15, 8.5, 23], steel)
    box([x, 75, -120], [14, 3, 4], paint)
    box([x, 44, -105], [6, 5, 6], light)
    box([x, 44, -102], [5.3, 2.35, 0.4], steel)
    const lift = 13 + rnd() * 17
    for (const sign of [-1, 1]) {
      box([x + sign * 3.75, 48 - lift * 0.5, -71], [0.14, lift, 0.23], steel)
      box([x + sign * 4.3, 77, -120], [0.61, 0.72, 0.74], 0xff4c27, 1)
    }
    box([x, 48 - lift, -71], [12, 1.6, 4.4], light)
    for (let k = 0; k < 8; k++) box([x - 5 + k * 1.35, 7.4, -107], [1.2, 0.36, 0.4], 0xffc887, 1)
  }
  for (let j = 0; j < 250; j++) {
    const x = rnd() * 1800 - 980
    const h = 7 + rnd() ** 3 * 77
    box([x, h / 2, -318 - rnd() * 220], [8 + rnd() * 20, h, 12 + rnd() * 13], steel)
  }
  // Backlit three-dimensional ridgelines beyond the port.
  for (let j = 0; j < 3; j++) {
    const pts: number[] = [],
      ids: number[] = []
    for (let i = 0; i < 420; i++) {
      const x = -2500 + i * 10
      const h =
        88 +
        j * 52 +
        37 * Math.sin(x / 143 + j * 3) +
        23 * Math.cos(x / 54) +
        11 * Math.cos(x / 28) +
        rnd() * 6
      const z = -770 - j * 250 + rnd() * 19
      pts.push(x, 0, z, x, h, z)
      if (i > 0) ids.push(i * 2 - 2, i * 2, i * 2 + 1, i * 2 - 2, i * 2 + 1, i * 2 - 1)
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
    geo.setIndex(ids)
    world.add(new T.Mesh(geo, new T.MeshBasicMaterial({ color: [0x1b2b35, 0x2d3e51, 0x43453e][j] })))
  }
  finish()
}

export function createPort() {
  let seed = 21793
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const renderer = new T.WebGLRenderer({
    antialias: true,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  })
  renderer.setSize(1920, 1080, false)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const world = new T.Scene()
  const camera = new T.PerspectiveCamera(33, 16 / 9, 0.4, 4000)
  const refl = camera.clone()
  const light = point([-0.376, 0.186, -1]).normalize()
  const t = { value: 0 }
  const skyMesh = new T.Mesh(
    new T.SphereGeometry(2900, 50, 24),
    new T.ShaderMaterial({
      vertexShader: worldVertex,
      fragmentShader: sky,
      side: T.BackSide,
      uniforms: { light: { value: light } },
    }),
  )
  world.add(skyMesh)
  world.fog = new T.Fog(new T.Color(0.69, 0.391, 0.205), 191, 1030)
  const sun = new T.DirectionalLight(0xffc47a, 7.2)
  sun.position.copy(light).multiplyScalar(480)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -175, right: 175, top: 82, bottom: -82, near: 1, far: 900 })
  sun.shadow.normalBias = 0.054
  sun.shadow.bias = -0.00015
  sun.shadow.camera.updateProjectionMatrix()
  world.add(sun, new T.HemisphereLight(0xe6f2ff, 0xbcae9a, 1.75))
  harbor(world, rnd)
  const boat = ship(rnd)
  world.add(boat)
  // Amber berth and bridge lamps have a lens halo while their opaque
  // housings move with the vessel. No random values enter the animation.
  const pixels = new Uint8Array(64 * 64 * 4)
  for (let j = 0; j < 4096; j++) {
    const d = Math.hypot((j % 64) - 31.5, Math.floor(j / 64) - 31.5) / 32
    pixels.set(
      [255, 255, 255, Math.min(255, 255 * (Math.exp(-d * 5.5) * 0.35 + Math.exp(-d * d * 280)))],
      j * 4,
    )
  }
  const lampTexture = new T.DataTexture(pixels, 64, 64)
  lampTexture.magFilter = T.LinearFilter
  lampTexture.needsUpdate = true
  function bulb(parent: T.Object3D, x: number, y: number, z: number, r: number, red = false) {
    const material = new T.SpriteMaterial({
      map: lampTexture,
      transparent: true,
      opacity: 0.91,
      blending: T.AdditiveBlending,
      depthWrite: false,
      color: red ? 0xff4031 : 0xffbc6d,
    })
    material.color.multiplyScalar(2.4)
    const lamp = new T.Sprite(material)
    lamp.position.set(x, y, z)
    lamp.scale.setScalar(r)
    parent.add(lamp)
  }
  for (const x of [-53, -22, 13, 39, 68, 93]) bulb(boat, x, 14.28, 18.64, 6.1)
  for (const x of [-65, -71, -75]) bulb(boat, x, 36.4, 19.74, 5.3)
  bulb(boat, -71, 53, 0, 9, true)
  bulb(boat, 126, 27, 0.4, 8)
  for (let i = -7; i < 4; i++) {
    const x = i * 74 - 17 + (i % 3) * 7
    bulb(world, x, 76.8, -119.3, 11, true)
    bulb(world, x, 43, -101, 14)
    bulb(world, x + 5, 48, -43, 12)
    bulb(world, x + 9, 13, -104, 13)
  }
  const mirror = new T.WebGLRenderTarget(1280, 720, { type: T.HalfFloatType })
  const frame = new T.WebGLRenderTarget(1920, 1080, { type: T.HalfFloatType, samples: 4 })
  const travel = { value: 0 }
  const water = new T.Mesh(
    new T.PlaneGeometry(3000, 3000),
    new T.ShaderMaterial({
      vertexShader: worldVertex,
      fragmentShader: sea,
      uniforms: { t, light: { value: light }, travel, reflection: { value: mirror.texture } },
    }),
  )
  water.rotation.x = -Math.PI / 2
  world.add(water)
  const post = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: grade,
      uniforms: { t, frame: { value: frame.texture } },
    }),
  )
  const flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  return (c: Ctx, elapsed: number) => {
    t.value = elapsed
    const q = elapsed / 3.3
    travel.value = elapsed * 3.7
    boat.position.set(travel.value, 0.21 * Math.sin(elapsed * 0.67), 0)
    boat.rotation.z = 0.002 * Math.sin(elapsed * 0.61)
    const target = point([32 + travel.value, 26 - 9 * q, 0])
    camera.position.set(211 - 76 * q, 42 - 27 * q, 171 + 56 * q)
    camera.lookAt(target)
    refl.position.copy(camera.position)
    refl.position.y *= -1
    refl.lookAt(target.clone().setY(-target.y))
    renderer.setRenderTarget(mirror)
    water.visible = false
    renderer.render(world, refl)
    water.visible = true
    renderer.setRenderTarget(frame)
    renderer.render(world, camera)
    renderer.setRenderTarget(null)
    renderer.render(post, flat)
    c.drawImage(renderer.domElement, 0, 0)
    const veil = c.createLinearGradient(0, 460, 0, 1080)
    veil.addColorStop(0, '#00000000')
    veil.addColorStop(0.72, '#02050796')
    veil.addColorStop(1, '#020507df')
    c.fillStyle = veil
    c.fillRect(0, 460, 1920, 620)
    local(c, s(0.08, 0.38, elapsed) * (1 - s(3.14, 3.3, elapsed)), () => {
      const x = 103 + 24 * s(0.08, 0.51, elapsed) + 12 * q
      label(c, 'Yantian', x, 739, 109, white, 'left', 554)
      code(c, 'BOTH SUPPLIERS    /    ONE PORT', x + 5, 848, amber, 'left', 31)
    })
  }
}
