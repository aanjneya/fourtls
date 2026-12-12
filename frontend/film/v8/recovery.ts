import * as T from 'three'
import {
  type Ctx,
  picture,
  label,
  aura,
  bead,
  mint,
  light,
  white,
  amber,
  s,
  mix,
  local,
  line,
  tau,
} from '../ink'
import { createFreighter } from './freighter'
import { impeller } from '../../src/launch/intelligence.json'
import plan from '../../../launch/v8/recovery.json'

// Flight above the night side of a curved, moving Earth. Surface and cloud
// layers share a projection but pass the lens at different velocities.
const sky = `
uniform sampler2D atlas;
uniform float time;
uniform float reveal;

float hash(vec2 p){
 vec3 d=fract(p.xyx*vec3(.1031,.1030,.0973));
 d+=dot(d,d.yzx+33.33);
 return fract((d.x+d.y)*d.z);
}
float noise(vec2 p){
 vec2 a=floor(p),d=fract(p);d=d*d*(3.-2.*d);
 return mix(mix(hash(a),hash(a+vec2(1,0)),d.x),mix(hash(a+vec2(0,1)),hash(a+vec2(1,1)),d.x),d.y);
}
float clouds(vec2 p){
 mat2 fold=mat2(1.71,1.15,-1.15,1.71);
 float sum=0., amp=.56;
 for(int k=0;k<6;k++){
  sum+=amp*noise(p);
  p=fold*p+vec2(2.4,1.9);
  amp*=.494;
 }
 return sum;
}
void main(){
 vec2 screen=gl_FragCoord.xy/1080.;
 vec2 xy=screen-vec2(.88,.52);
 float roll=.14-.027*time-.106*reveal;
 vec2 p=mat2(cos(roll),-sin(roll),sin(roll),cos(roll))*xy;
 float r=3.91-1.6*reveal;
 float altitude=-.030+.092*sin(.86*time)-.26*reveal;
 vec2 point=vec2(p.x,p.y+r-altitude);
 float h=length(point)-r;
 float sunX=-.49-.094*time;
 float west=exp(-pow(abs((p.x-sunX)*2.),1.33));
 vec3 sunrise=mix(vec3(.21,.56,.58),vec3(1.,.51,.19),west);
 vec3 col=vec3(.001,.002,.003);
 if (h>0.){
  vec2 a=(p+vec2(.011*time,0.))*174.;
  vec2 star=fract(a)-.5;
  float strength=smoothstep(.988,1.,hash(floor(a)));
  col+=strength*exp(-dot(star,star)*54.)*vec3(.26,.29,.26)*smoothstep(.0,.11,h);
  col+=sunrise*(.47+.4*west)*(.52*exp(-h*145.)+.28*exp(-h*42.)+.13*exp(-h*13.));
  col+=vec3(.99,.74,.43)*exp(-h*7.)*west*.32;
 } else {
  vec3 n=vec3(point/r,sqrt(max(0.,1.-dot(point,point)/(r*r))));
  float lat=-.63-time*.04;
  float longit=1.65+time*.12;
  float v=n.z*cos(lat)-n.y*sin(lat);
  float z=n.y*cos(lat)+n.z*sin(lat);
  vec2 uv=vec2((atan(n.x,v)+longit)/6.2831853,asin(clamp(z,-1.,1.))/3.14159265)+.5;
  vec3 city=texture2D(atlas,uv).rgb;
  vec3 bloom=texture2D(atlas,uv,3.).rgb;
  vec2 wind=uv*vec2(65.,82.)+vec2(.022*time,.0);
  float density=clouds(wind+vec2(.63*noise(wind*1.72),.34*noise(wind*.82)));
  float cover=smoothstep(.425,.85,density);
  vec3 cloudLight=mix(vec3(.16,.29,.33),vec3(.54,.42,.33),west);
  col=vec3(.011,.026,.037)+vec3(1.,.67,.33)*(max(0.,city.r-.04)*1.61+max(0.,bloom.r-.047)*.74)*(1.-.91*cover);
  col+=cloudLight*cover*(.45+.53*density+.14*noise(wind*64.));
  col=mix(col,sunrise*(.25+.44*west),.91*exp(12.*h));
  col+=vec3(.68,.74,.71)*exp(240.*h)*.59;
 }
 vec2 sun=p-vec2(sunX,-.5*sunX*sunX/r+altitude+.004);
 float d=length(sun);
 col+=vec3(1.,.79,.54)*(.105/(1.+12.*d)+.16*exp(-18.*d)+.83*exp(-85.*d)+.86*exp(-260.*d));
 col+=vec3(1.,.66,.35)*.11*exp(-420.*abs(sun.y)-2.5*abs(sun.x));
 col*=1.-.5*dot(xy,xy);
 gl_FragColor=vec4(col,1.);
}`

const { on_hand: stock, daily_demand: rate } = impeller
const left = (d: number) => stock - d * rate
const before = left(plan.day)
const after = before + plan.quantity
const last = left(plan.horizon) + plan.quantity
const fmt = (n: number) => n.toLocaleString('en-US')
function point(c: Ctx, x: number, y: number, t: number, ink: string) {
  aura(c, x, y, 72, ink, 0.56)
  c.beginPath()
  c.arc(x, y, 16 + 17 * (1 + Math.sin(3 * t)) * 0.5, 0, tau)
  c.lineWidth = 2
  c.strokeStyle = ink + '8c'
  c.stroke()
  bead(c, x, y, 11, '#02110c')
  bead(c, x, y, 7, white)
}

// Magnify just the last days of the same stock trace. At the day 11 tick
// the warehouse receives and releases the air shipment in this scenario.
function trace(c: Ctx, t: number) {
  const rise = s(4.03, 4.87, t)
  const travel = s(4.78, 6.23, t)
  const ok = s(5.58, 6.42, t)
  const l = 702 - 35 * s(3.42, 8.1, t),
    r = 1669 + 43 * s(3.42, 8.1, t)
  const x = (day: number) => mix(l, r, (day - plan.day) / (plan.horizon - plan.day))
  const base = 768 + 12 * Math.sin(t * 0.7)
  const y = (n: number) => base - n * 0.0178
  const sx = 150,
    start = x(plan.day),
    stop = x(plan.horizon)
  const xx = mix(start, stop, travel)
  const yy = y(mix(before, after, rise) - (after - last) * travel)
  const loss = x(stock / rate)
  const first = y(before + ((rate * (l - sx)) / (r - l)) * (plan.horizon - plan.day))
  c.lineCap = 'round'
  local(c, s(3.8, 4.26, t), () => {
    line(c, 105, base, 1811, base, '#c7e1d777', 2)
    label(c, '0', 89, base, 32, light, 'right')
    for (let d = plan.day; d <= plan.horizon; d++) {
      const px = x(d)
      line(c, px, base - 440, px, base + 12, '#cee6de22', 1.5)
      line(c, px, base - 7, px, base + 8, d === plan.day || d === plan.horizon ? white : light, 2.4)
      label(
        c,
        'Day ' + d,
        px,
        base + 69,
        d === plan.day || d === plan.horizon ? 51 : 34,
        d === plan.horizon ? mint : d === plan.day ? white : '#999999',
        'center',
      )
    }
    line(c, sx, first, l, y(before), mint, 4.6)
    line(c, l, y(before), loss, base, amber, 3.8)
    local(c, 1 - 0.6 * rise, () => point(c, loss, base, t, amber))
    const shade = c.createLinearGradient(0, y(after), 0, base)
    shade.addColorStop(0, mint + '55')
    shade.addColorStop(1, mint + '04')
    c.fillStyle = shade
    c.beginPath()
    c.moveTo(sx, base)
    c.lineTo(sx, first)
    c.lineTo(l, y(before))
    c.lineTo(l, y(mix(before, after, rise)))
    c.lineTo(xx, yy)
    c.lineTo(xx, base)
    c.closePath()
    c.fill()
    const high = y(mix(before, after, rise))
    line(c, l, y(before), l, high, mint, 6)
    line(c, l, high, xx, yy, mint, 5)
    point(c, xx, yy, t, mint)
    if (travel > 0.02) bead(c, l, high, 6, white)
    local(c, ok, () => {
      const x1 = stop - 9
      label(c, fmt(last) + ' wheels left', x1, 414 + 28 * (1 - ok), 59, white, 'right')
      label(c, 'Day 14 covered', x1, 290 + 28 * (1 - ok), 87, mint, 'right', 563)
      line(c, stop, 486, stop, 486 + (y(last) - 509) * ok, mint + '99', 2.4)
    })
  })
}

export async function createRecovery() {
  const image = await picture('earth.jpg')
  const gl = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
  gl.setSize(1920, 1080, false)
  const plane = createFreighter(gl)
  const texture = new T.Texture(image)
  texture.wrapS = T.RepeatWrapping
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.needsUpdate = true
  const uniforms = { atlas: { value: texture }, time: { value: 0 }, reveal: { value: 0 } }
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const horizon = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: sky,
    }),
  )
  return (c: Ctx, t: number) => {
    const pull = s(1.63, 4.52, t)
    const night = s(2.88, 4.74, t)
    if (night < 1) {
      uniforms.time.value = t
      uniforms.reveal.value = pull
      gl.render(horizon, camera)
      local(c, 1 - night, () => c.drawImage(gl.domElement, 0, 0))
    }
    const x = 777 + 94 * t + 409 * pull + 965 * s(3.58, 5.08, t)
    const y = 623 - 61 * t - 139 * pull + 44 * Math.cos(1.1 * t)
    const w = 1435 - 192 * s(0, 2.37, t) - 871 * pull
    const angle = -0.17 + 0.115 * s(0.15, 2.85, t) + 0.087 * pull
    if (t < 5) {
      // Backlit vapour streaks dissolve as the camera leaves the aircraft.
      local(c, s(0.65, 2.17, t) * (1 - s(3.34, 4.59, t)), () => {
        c.translate(x, y)
        c.rotate(angle)
        for (const side of [-1, 1]) {
          const f = c.createLinearGradient(-1.6 * w, 0, -0.055 * w, 0)
          f.addColorStop(0, '#ffefe800')
          f.addColorStop(0.71, '#def7ee24')
          f.addColorStop(1, '#fafbf81c')
          c.beginPath()
          const y0 = 0.063 * w * side
          c.moveTo(-0.04 * w, y0)
          c.lineTo(-1.6 * w, y0 + 16)
          c.lineTo(-1.6 * w, y0 - 14)
          c.closePath()
          c.fillStyle = f
          c.fill()
        }
      })
      plane(c, t, x, y, w, angle)
    }
    local(c, 1 - s(7.45, 7.91, t), () => trace(c, t))
    local(c, s(2.16, 2.9, t) * (1 - s(7.21, 7.62, t)), () => {
      const drift = s(2.82, 4.08, t)
      const px = 139 + 29 * drift
      const py = 639 - 353 * drift
      c.shadowColor = '#030908'
      c.shadowBlur = 23
      label(c, '+' + fmt(plan.quantity), px - 5, py, 124 - 15 * drift, mint, 'left', 554)
      label(c, 'wheels by air', px, py + 113 - 10 * drift, 52, white)
    })
    local(c, 1 - s(7.21, 7.63, t), () => {
      c.shadowColor = '#000'
      c.shadowBlur = 12
      aura(c, 104, 86, 36, amber, 0.61)
      bead(c, 104, 86, 6, amber)
      label(c, 'Yantian closure simulation', 133, 86, 35, light)
    })
  }
}
