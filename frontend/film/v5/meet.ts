import * as T from 'three'
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js'
import { type Ctx, local, label, white, s, mix } from '../ink'

// The closing lockup's two paths share one machined face and one camera.
// Radii, bevels and lens distance are measured in the original logo units.
const outline =
  'M1 6a2 2 0 0 1 2-2h6l6 19 5-15a5 5 0 0 1 5-4h3l-9 26a4 4 0 0 1-4 3h-4z M22 25l4-12 3 10 5-17a3 3 0 0 1 3-2h5l-9 26a4 4 0 0 1-4 3h-4z'

const vertexShader = `
varying vec3 p,n;
void main(){
 p = position;
 n = normal;
 gl_Position = projectionMatrix * viewMatrix * vec4(p,1.);
}`
const fragmentShader = `
varying vec3 p,n;
uniform float time;
float gaussian(float a){ return exp(-a*a); }
float hash(vec2 p) {
 vec3 q = fract(vec3(p.xyx)*.1031);
 q += dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
void main() {
 vec3 v = normalize(cameraPosition - p);
 vec3 N = normalize(n);
 float f = max(0.,dot(v,N));
 float brush = hash(floor(p.xy*vec2(.95,96.)))-.5;
 float grain = hash(floor(p.xy*55.))-.5;
 float textureStrength = (1.-smoothstep(.007,.088,fwidth(p.y)));
 N = normalize(N + textureStrength*(brush*.03*vec3(.2,.8,.2)+grain*.02*vec3(.2,.4,.6)));
 vec3 r = reflect(-v,N);
 vec3 cool = vec3(.83,.94,1.);
 vec3 mint = vec3(.16,.99,.67);
 float at = (p.x + .33*p.y)*.035;
 float move = smoothstep(.16,1.52,time);
 float key = r.x*.88 + r.y*.46;
 float cut = .61 - 1.27*move;
 float walk = at + cut;
 float strip = gaussian((walk-.31)*6.);
 float lobe = gaussian((key-.66-.14*cos(time*4.))*4.8);
 float bevel = 1.-abs(N.z);
 float fresnel = pow(1.-f, 4.);
 float stepLight = smoothstep(.02,.58,N.z);
 float edge = gaussian((r.y+.85)*9.)+gaussian((r.x+.87)*16.);
 float shine = gaussian((key-.48)*13.)+gaussian((key+.61)*31.);
 float kick = gaussian((time-.42)*9.);
 vec3 side = vec3(.008,.01,.013) + cool*(shine*2.7 + pow(fresnel,2.)*.95 + edge*.18);
 side += mint*(.8+1.6*kick)*gaussian((r.x+.89)*7.)*(.25+strip);
 side += cool*(.03+.95*strip)*(.3+.9*abs(r.y));
 vec3 top = vec3(.016,.017,.02) + cool*(.125*lobe + .28*strip + .18*fresnel);
 top += vec3(.91,.97,.99)*(.1+.35*move)*gaussian((walk+.46)*2.1);
 top += cool*(.34+1.5*kick)*gaussian((walk-.26)*28.);
 vec3 rgb = mix(side,top,stepLight);
 rgb += vec3(1.7)*shine*(.04+bevel);
 float lift = smoothstep(.49,1.02,time);
 float slot = gaussian((p.x-.33*p.y-2.85)*1.57);
 float keyline = gaussian((at+.32-.67*lift)*16.);
 float flash = gaussian((time-.66)*4.);
 float coolLine = gaussian((r.y+.12+time*.2)*24.);
 rgb *= .44+.56*smoothstep(-3.,-.2,p.z);
 rgb += cool*(.12+flash*.68)*keyline*(.3+.7*stepLight);
 rgb += mint*(.49*keyline*flash+kick*.22*coolLine+.085*flash*slot);
 rgb += cool*.56*gaussian((r.y-.82)*30.);
 rgb *= .48+.52*smoothstep(-.5,1.63,time);
 rgb *= 1.+(.16*brush+.082*grain)*textureStrength;
 rgb = pow(rgb/(.6+rgb),vec3(.51));
 float settle = smoothstep(.74,1.9,time);
 vec3 whiteFace = mix(vec3(.79,.85,.82),vec3(.99,1.,.992),smoothstep(-.4,.91,cos(at*2.4+time*1.72)));
 rgb = mix(rgb,whiteFace,settle*stepLight*.88);
 gl_FragColor=vec4(rgb,1.);
}`

export function createMeet() {
  const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
  renderer.setSize(2880, 1620, false)
  renderer.setClearColor(0, 1)
  const camera = new T.PerspectiveCamera(29, 16 / 9, 0.2, 900)
  const scene = new T.Scene()
  const asset = new SVGLoader().parse(
    '<svg xmlns="http://www.w3.org/2000/svg"><path d="' + outline + '"/></svg>',
  )
  const shapes = asset.paths[0].subPaths.map((part) => {
    const shape = new T.Shape()
    shape.curves = part.curves
    return shape
  })
  const body = new T.ExtrudeGeometry(shapes, {
    depth: 3.85,
    bevelSegments: 12,
    bevelSize: 0.28,
    bevelThickness: 0.29,
    curveSegments: 26,
  })
  body.translate(-21.5, -18.5, 0.29)
  body.rotateX(Math.PI)
  const clock = { value: 0 }
  const mat = new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { time: clock } })
  scene.add(new T.Mesh(body, mat))
  const focus = new T.Vector3()
  return (c: Ctx, t: number) => {
    const pull = s(0.1, 1.34, t)
    const lock = s(0.68, 1.42, t)
    const word = s(1.12, 1.59, t)
    const line = s(1.62, 2.25, t)
    const roll = 1 - s(0.08, 1.41, t)
    const size = 1.85 - 0.37 * s(0.78, 5.23, t)
    const end = 1080 / (2 * Math.tan((29 * Math.PI) / 360) * 3.12 * size)
    const d = Math.exp(mix(Math.log(15.7 + 6 * t), Math.log(end), pull))
    focus.set((-4.4 + 2.9 * t) * (1 - pull), 3.4 * (1 - pull), 0)
    const pitch = 0.69 * roll
    const yaw = 1.26 * roll + 0.016 * Math.sin(1.3 * t)
    camera.position
      .set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
      .multiplyScalar(d)
      .add(focus)
    camera.lookAt(focus)
    camera.rotateZ(-0.27 * roll)
    const x = 232 * lock
    const y = size * 27.5 * line
    camera.setViewOffset(1920, 1080, size * x, y + 8 * lock, 1920, 1080)
    clock.value = t
    renderer.render(scene, camera)
    c.save()
    c.fillStyle = '#000'
    c.fillRect(0, 0, 1920, 1080)
    local(c, s(-0.04, 0.21, t) * (1 - s(3.91, 4.3, t)), () => {
      c.drawImage(renderer.domElement, 0, 0, 1920, 1080)
      c.translate(960, 540 - y)
      c.scale(size, size)
      local(c, word, () => {
        c.filter = word < 0.99 ? 'blur(' + (1 - word) * 6 + 'px)' : 'none'
        label(c, 'Walter', 65 + 28 * (1 - word), 1, 133, white, 'center', 600)
      })
      local(c, line, () => {
        label(c, 'AI-native supply chain platform', 0, 104 + 11 * (1 - line), 30, '#bfd0c9', 'center', 450)
      })
    })
    c.restore()
  }
}
