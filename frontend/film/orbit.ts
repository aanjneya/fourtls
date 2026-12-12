import * as T from 'three'

// Illustrative routes. Only the image beneath them is observation data.
// Coordinates are geographic, so the endpoint stays registered at every angle.
const cities = {
  Shenzhen: [114.27, 22.57],
  Hamburg: [9.99, 53.55],
  Tokyo: [139.69, 35.68],
  Seoul: [127, 37.57],
  Taipei: [121.56, 25.04],
  Shanghai: [121.47, 31.23],
  Jakarta: [106.84, -6.21],
  Singapore: [103.85, 1.29],
  Hanoi: [105.83, 21.03],
  Bangkok: [100.5, 13.75],
  Mumbai: [72.88, 19.08],
  Chennai: [80.27, 13.08],
  Delhi: [77.21, 28.61],
  Karachi: [67.01, 24.86],
  Dubai: [55.27, 25.2],
  Istanbul: [28.98, 41.01],
  Cairo: [31.24, 30.04],
  Mombasa: [39.67, -4.04],
  Nairobi: [36.82, -1.29],
  Durban: [31.02, -29.85],
  Milan: [9.19, 45.46],
  Madrid: [-3.7, 40.42],
  Paris: [2.35, 48.86],
  Rotterdam: [4.48, 51.92],
  London: [-0.13, 51.51],
  Berlin: [13.4, 52.52],
  Stockholm: [18.07, 59.33],
  Barcelona: [2.17, 41.39],
  Warsaw: [21.01, 52.23],
  Athens: [23.73, 37.98],
  Lisbon: [-9.14, 38.72],
  Lagos: [3.38, 6.52],
  Casablanca: [-7.59, 33.57],
  NewYork: [-74.01, 40.71],
  SaoPaulo: [-46.63, -23.55],
  Beijing: [116.39, 39.9],
  Manila: [120.98, 14.6],
  Sydney: [151.21, -33.87],
}
type City = keyof typeof cities
const routes: [City, City][] = [
  ['Shenzhen', 'Hamburg'],
  ['Shenzhen', 'Singapore'],
  ['Hamburg', 'Milan'],
  ['Shanghai', 'Istanbul'],
  ['Seoul', 'Shenzhen'],
  ['Hamburg', 'Rotterdam'],
  ['Singapore', 'Mumbai'],
  ['Tokyo', 'Shanghai'],
  ['Mumbai', 'Dubai'],
  ['Madrid', 'Istanbul'],
  ['Istanbul', 'Hamburg'],
  ['Jakarta', 'Singapore'],
  ['Delhi', 'Shenzhen'],
  ['Istanbul', 'Cairo'],
  ['Milan', 'Athens'],
  ['Tokyo', 'Seoul'],
  ['Chennai', 'Taipei'],
  ['Hamburg', 'London'],
  ['Dubai', 'Delhi'],
  ['Singapore', 'Dubai'],
  ['London', 'NewYork'],
  ['Rotterdam', 'Stockholm'],
  ['Hanoi', 'Tokyo'],
  ['Karachi', 'Dubai'],
  ['Cairo', 'Mombasa'],
  ['Lisbon', 'NewYork'],
  ['Nairobi', 'Mombasa'],
  ['Bangkok', 'Taipei'],
  ['Cairo', 'Dubai'],
  ['Seoul', 'Manila'],
  ['Singapore', 'Durban'],
  ['Berlin', 'Warsaw'],
  ['Lagos', 'Cairo'],
  ['Paris', 'Madrid'],
  ['Hanoi', 'Mumbai'],
  ['Shenzhen', 'Jakarta'],
  ['Shanghai', 'Beijing'],
  ['Paris', 'Stockholm'],
  ['Athens', 'Dubai'],
  ['Singapore', 'Sydney'],
  ['Durban', 'Dubai'],
  ['Shenzhen', 'Manila'],
  ['Lagos', 'Barcelona'],
  ['London', 'Casablanca'],
  ['Taipei', 'Beijing'],
  ['Stockholm', 'Istanbul'],
  ['Athens', 'Mombasa'],
  ['Mumbai', 'Hamburg'],
  ['SaoPaulo', 'Lisbon'],
  ['Hanoi', 'Delhi'],
  ['Cairo', 'Warsaw'],
  ['Beijing', 'Istanbul'],
  ['Mumbai', 'Mombasa'],
  ['Paris', 'Cairo'],
]
const deg = Math.PI / 180
function pin(city: City) {
  const [lon, lat] = cities[city].map((v) => v * deg)
  return new T.Vector3(Math.cos(lon) * Math.cos(lat), Math.sin(lat), -Math.sin(lon) * Math.cos(lat))
}

function paths() {
  const pos: number[] = [],
    tangent: number[] = [],
    flow: number[] = [],
    index: number[] = []
  const nodes = new Map<City, number>()
  const steps = 96
  routes.forEach(([from, to], i) => {
    const a = pin(from),
      b = pin(to)
    const length = a.angleTo(b)
    const height = Math.min(0.202, length * (i === 0 ? 0.146 : 0.077 + (0.062 * (i % 7)) / 6))
    function arc(t: number) {
      return new T.Vector3()
        .addScaledVector(a, Math.sin((1 - t) * length))
        .addScaledVector(b, Math.sin(t * length))
        .normalize()
        .multiplyScalar(1.002 + height * Math.sin(Math.PI * t))
    }
    const start = i === 0 ? 0 : 1.55 + (9.5 * i) / routes.length
    if (!nodes.has(from)) nodes.set(from, start)
    if (!nodes.has(to)) nodes.set(to, start + (i === 0 ? 2.36 : 1.2))
    for (let n = 0; n <= steps; n++) {
      const t = n / steps
      const p = arc(t),
        d = arc(t + 0.001)
          .sub(arc(t - 0.001))
          .normalize()
      const j = pos.length / 3
      for (const side of [-1, 1]) {
        pos.push(p.x, p.y, p.z)
        tangent.push(d.x, d.y, d.z)
        flow.push(t, side, start, i)
      }
      if (n < steps) index.push(j, j + 1, j + 2, j + 1, j + 2, j + 3)
    }
  })
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geometry.setAttribute('direction', new T.Float32BufferAttribute(tangent, 3))
  geometry.setAttribute('flow', new T.Float32BufferAttribute(flow, 4))
  geometry.setIndex(index)
  const points = new T.BufferGeometry()
  points.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [...nodes.keys()].flatMap((city) => pin(city).multiplyScalar(1.003).toArray()),
      3,
    ),
  )
  points.setAttribute('start', new T.Float32BufferAttribute([...nodes.values()], 1))
  return { geometry, points }
}

// The upper limb is projected analytically so the atmosphere hugs the sphere
// even during the close pass, when the centre is outside the camera gate.
const common = `
  uniform vec2 size,center,flare;
  uniform float radius,glint,phase,market,seconds;
  vec2 screen(){return (gl_FragCoord.xy-center)/size.y;}
  float noiseAt(vec2 p){
    vec3 n=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    n+=dot(n,n.yzx+33.33);
    return fract((n.x+n.y)*n.z);
  }
  float margin(){
    return mix(1.,smoothstep(.54,.65,gl_FragCoord.x/size.x),market);
  }
`
const backdrop =
  common +
  `
  float stars(vec2 p,float sparsity,float width){
    vec2 grid=floor(p);
    float v=noiseAt(grid);
    vec2 loc=fract(p)-.2-.6*vec2(noiseAt(grid+139.),noiseAt(grid-71.));
    return smoothstep(sparsity,1.,v)*exp(-dot(loc,loc)*width);
  }
  void main(){
    vec2 p=gl_FragCoord.xy/size.y + seconds * vec2(.0021,-.00059);
    float dust=stars(p*147.,.977,115.)*.57+stars(p*49.,.972,388.)*.62;
    float d=length(screen())-radius;
    float dawn=.3+.7*max(0.,dot(normalize(screen()),flare));
    vec3 c=vec3(.005,.011,.021)+vec3(.72,.82,1.)*dust;
    c+=vec3(.105,.32,.74)*dawn*(.82*exp(-abs(d)*339.)+.26*exp(-abs(d)*48.)+.043*exp(-abs(d)*11.));
    gl_FragColor=vec4(c*margin(),1.);
  }`
const ground =
  common +
  `
  uniform sampler2D marble;
  varying vec2 uv0;
  void main(){
    float d=max(.0,radius-length(screen()));
    float dawn=.16+.84*pow(max(0.,dot(normalize(screen()),flare)),3.);
    vec3 src=texture2D(marble,uv0).rgb;
    float lum=max(0.,src.r-src.b*.47-.032);
    vec3 city=vec3(1.,.82,.592)*pow(lum,.717)*1.35;
    vec3 night=src*vec3(.43,.58,.68)+vec3(.001,.006,.014);
    vec3 c=night*(1.-.86*smoothstep(.18,.61,lum))+city;
    c*=1.-.56*exp(-d*41.);
    c+=dawn*vec3(.117,.392,.92)*(1.25*exp(-d*271.)+.61*exp(-d*65.)+.168*exp(-d*18.));
    c+=vec3(.59,.8,1.)*dawn*.44*exp(-d*729.);
    gl_FragColor=vec4(c*margin(),1.);
  }`
const glimmer =
  common +
  `
  void main(){
    vec2 delta=screen()-flare*(radius+.001);
    float r=length(delta);
    float bloom=1.13*exp(-r*366.)+.46*exp(-r*68.)+.16*exp(-r*15.);
    float streak=.36*exp(-abs(delta.y)*929.-abs(delta.x)*14.)
      +.22*exp(-abs(delta.y+delta.x*.49)*730.-abs(delta.x)*47.);
    vec3 c=vec3(1.,.894,.703)*(bloom+streak)*glint*margin();
    gl_FragColor=vec4(c+vec3((noiseAt(gl_FragCoord.xy)-.5)*.009),1.);
  }`
const ribbon = `
  attribute vec4 flow;
  attribute vec3 direction;
  uniform vec2 size;
  uniform float elevation;
  varying vec4 wave;
  vec3 elevate(vec3 p){
    float d=length(p);
    return p * (1.002+(d-1.002)*elevation) / d;
  }
  void main(){
    wave=flow;
    vec4 p=projectionMatrix * modelViewMatrix * vec4(elevate(position),1.);
    vec4 b=projectionMatrix * modelViewMatrix * vec4(elevate(position+.001*direction),1.);
    vec2 dir=normalize(size*(b.xy/b.w-p.xy/p.w));
    p.xy += vec2(-dir.y,dir.x)*flow.y*vec2(size.y/size.x,1.)*.013*p.w;
    gl_Position=p;
  }`
const travelling =
  common +
  `
  varying vec4 wave;
  void main(){
    float t=wave.x, edge=abs(wave.y), elapsed=phase-wave.z;
    float mainRoute=1.-step(.5,wave.w);
    float duration=mix(1.22+.25*sin(wave.w),2.41,mainRoute);
    float lead=elapsed/duration;
    float cycle=mod(lead,1.35);
    float tail=cycle-t;
    float pulse=exp(-abs(tail)*(tail>0.?14.:95.));
    float path=smoothstep(t-.012,t+.009,lead);
    float width=.066+mainRoute*.029;
    float ink=1.-smoothstep(width-.041,width+.051,edge);
    float line=.14*exp(-edge*4.)+.57*ink;
    float spark=exp(-edge*edge*5.)*exp(-tail*tail*1470.)+.63*pulse*exp(-edge*8.);
    vec3 c=vec3(.42,.79,.99)*(line+spark+ink*pulse)*(.83+.57*mainRoute);
    c+=vec3(.63,.49,.35)*spark;
    gl_FragColor=vec4(c*path*margin(),1.);
  }`
const dots =
  common +
  `
  varying float power;
  void main(){
    float r=length(gl_PointCoord-.5)*2.;
    float glow=exp(-r*r*5.)*.32+exp(-r*r*155.)*1.13;
    gl_FragColor=vec4(vec3(.71,.91,1.)*glow*power*margin(),1.);
  }`

export function createOrbit(renderer: T.WebGLRenderer, earth: HTMLImageElement) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(31, 16 / 9, 0.06, 20)
  const image = new T.Texture(earth)
  image.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  image.needsUpdate = true
  const size = renderer.getDrawingBufferSize(new T.Vector2())
  const uniforms = {
    elevation: { value: 1 },
    marble: { value: image },
    size: { value: size },
    center: { value: new T.Vector2() },
    radius: { value: 0 },
    glint: { value: 0 },
    flare: { value: new T.Vector2() },
    seconds: { value: 0 },
    phase: { value: 0 },
    market: { value: 0 },
  }
  const screenVertex = `void main(){ gl_Position=vec4(position.xy,.9999,1.); }`
  const sphereVertex = `
    varying vec2 uv0;
    void main(){ uv0=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }
  `
  const dotVertex = `
    attribute float start;
    uniform vec2 size;
    uniform float phase;
    varying float power;
    void main(){
      power=smoothstep(start-.12,start+.2,phase)*(.87+.16*cos((phase-start)*3.3));
      gl_PointSize=size.y*.024;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }
  `
  const mat = (vertexShader: string, fragmentShader: string, add = false, test = true) =>
    new T.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      toneMapped: false,
      transparent: add,
      side: T.DoubleSide,
      depthTest: test,
      depthWrite: test && !add,
      blending: add ? T.AdditiveBlending : T.NoBlending,
    })
  const { geometry, points } = paths()
  const sky = new T.Mesh(new T.PlaneGeometry(2, 2), mat(screenVertex, backdrop, false, false))
  const globe = new T.Mesh(new T.SphereGeometry(1, 256, 144), mat(sphereVertex, ground))
  globe.material.side = T.FrontSide
  const network = new T.Mesh(geometry, mat(ribbon, travelling, true))
  const sparks = new T.Points(points, mat(dotVertex, dots, true))
  const glint = new T.Mesh(new T.PlaneGeometry(2, 2), mat(screenVertex, glimmer, true, false))
  sky.frustumCulled = glint.frustumCulled = false
  sky.renderOrder = -2
  glint.renderOrder = 2
  scene.add(sky, globe, glint)
  globe.add(network, sparks)
  return {
    draw(time: number) {
      const market = time >= 130
      const ease = (a: number, b: number) => T.MathUtils.smootherstep(time, a, b)
      const pull = ease(111.75, 114.72),
        rise = ease(117.48, 120.13)
      const stage = ease(129.46, 142.8)
      const radius = market ? 0.931 - 0.13 * stage : 2.41 - 2.067 * pull + 0.767 * rise
      const cx = market ? 1.138 - 0.084 * stage : 0.5
      const cy = market ? 0.676 - 0.153 * stage : 2.45 - 1.95 * pull + 1.052 * rise
      const lon = market ? 127 - stage * 33 : 107.7 - (time - 112) * 2.1 - pull * 15.7 - rise * 11
      const lat = market ? 29 - stage * 6 : 8.5 + Math.pow(pull, 1.43) * 27.5 - rise * 30
      const roll = market ? 0.37 - 0.22 * stage : 0.28 - 0.315 * pull - 0.198 * rise
      const sun = market ? -1.266 + 0.343 * stage : 0.344 + 0.312 * pull - 0.261 * rise
      renderer.getDrawingBufferSize(size)
      uniforms.center.value.set(cx * size.x, (1 - cy) * size.y)
      uniforms.radius.value = radius
      uniforms.elevation.value = market ? 0.68 : 0.375 + pull * 0.665 - 0.743 * rise
      uniforms.seconds.value = time
      const signal = time - 112 - 0.18
      uniforms.phase.value = market
        ? 8 + (time - 130) * 0.71
        : signal * Math.min(1, 0.27 + (0.73 * signal) / 2.3)
      uniforms.market.value = Number(market)
      uniforms.flare.value.set(Math.sin(sun), Math.cos(sun))
      uniforms.glint.value = market
        ? 0.74 + 0.38 * stage
        : 0.13 +
          1.32 * Math.exp(-((time - 114.47) ** 2) / 0.52) +
          1.08 * Math.exp(-((time - 120.62) ** 2) / 1.01)
      globe.rotation.set(lat * deg, -Math.PI / 2 - lon * deg, roll, 'ZXY')
      camera.position.z = Math.hypot(1, 0.5 / (Math.tan(camera.fov * deg * 0.5) * radius))
      camera.setViewOffset(size.x, size.y, size.x * (0.5 - cx), size.y * (0.5 - cy), size.x, size.y)
      const autoClear = renderer.autoClear
      try {
        renderer.autoClear = true
        renderer.render(scene, camera)
      } finally {
        renderer.autoClear = autoClear
      }
    },
    dispose() {
      for (const o of [sky, globe, network, sparks, glint]) {
        o.geometry.dispose()
        o.material.dispose()
      }
      image.dispose()
    },
  }
}
