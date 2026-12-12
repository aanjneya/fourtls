import * as T from 'three'
import { batch, box, cylinder, group, luminous, mesh, paint } from '../../src/cinema/studio'
import { softboxes } from '../../src/launch/physical/studio'
import { type Ctx, s, mix } from '../ink'

const { PI, cos, sin } = Math
const vector = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
const tube = (g: T.Group, m: T.Material, a: number[], b: number[], r: number) => {
  const p = new T.Vector3().fromArray(a),
    q = new T.Vector3().fromArray(b)
  const o = cylinder(g, m, 0, 0, 0, r, q.distanceTo(p))
  o.position.addVectors(p, q).multiplyScalar(0.5)
  o.quaternion.setFromUnitVectors(vector(0, 1, 0), q.sub(p).normalize())
}

// The cab, trailer, and five rolling axles are in metres, relative to the front bumper.
function tractor(scene: T.Scene) {
  const rig = group(scene)
  const hull = group(rig)
  const black = paint('#111214', 0.26, 0.43)
  const body = paint('#ccccc6', 0.4, 0.31)
  const graphite = paint('#363938', 0.5, 0.4)
  const bright = paint('#bbbcb6', 0.86, 0.24)
  const trim = paint('#5d6260', 0.73, 0.26)
  const glass = paint('#20323a', 0.51, 0.115)
  const tyre = paint('#141417', 0, 0.86)
  const led = luminous('#f4fbff')
  const amber = luminous('#ffb046')
  const wheels: T.Group[] = []
  const beams: T.Mesh[] = []
  // Ladder chassis, tanks and under-run protection.
  for (const x of [-0.47, 0.47]) box(hull, black, x, 0.72, -3.04, 0.18, 0.4, 5.72)
  box(hull, graphite, 0, 0.53, -3.31, 1.97, 0.64, 1.67, 0.1)
  box(hull, black, 0, 1, -1.28, 2.38, 0.35, 2.31, 0.1)
  for (const z of [-1.46, -5.03, -12.15, -13.47, -14.79]) {
    cylinder(hull, black, 0, 0.51, z, 0.13, 2.15, 'x')
    for (const side of [-1, 1]) {
      const root = group(rig, side * 1.04, 0.507, z)
      wheels.push(root)
      const g = group(root)
      g.rotation.y = (side * PI) / 2
      cylinder(g, tyre, 0, 0, 0, 0.503, 0.32, 'z')
      for (const depth of [-0.152, 0.152])
        mesh(g, new T.TorusGeometry(0.466, 0.044, 12, 56), tyre, 0, 0, depth)
      for (const r of [0.44, 0.356, 0.396]) mesh(g, new T.TorusGeometry(r, 0.004, 6, 56), tyre, 0, 0, 0.168)
      cylinder(g, black, 0, 0, 0.15, 0.344, 0.055, 'z')
      cylinder(g, trim, 0, 0, 0.18, 0.296, 0.045, 'z')
      mesh(g, new T.TorusGeometry(0.299, 0.019, 10, 56), bright, 0, 0, 0.198)
      mesh(g, new T.TorusGeometry(0.32, 0.009, 9, 56), trim, 0, 0, 0.199)
      cylinder(g, bright, 0, 0, 0.185, 0.165, 0.082, 'z')
      cylinder(g, graphite, 0, 0, 0.235, 0.096, 0.033, 'z')
      for (let j = 0; j < 10; j++) {
        const a = (j * PI) / 5
        cylinder(g, black, 0.223 * cos(a), 0.223 * sin(a), 0.206, 0.043, 0.012, 'z')
        cylinder(g, bright, 0.127 * cos(a), 0.127 * sin(a), 0.239, 0.015, 0.036, 'z')
      }
      batch(g)
      box(hull, black, side * 1.01, 1.058, z, 0.43, 0.045, 1.1)
      if (z > -6) box(hull, black, side * 1.032, 0.59, z - 0.608, 0.396, 0.82, 0.055)
    }
  }
  // Forward-control cab, sculpted bumper, deep reveals at the windscreen and valance.
  box(hull, body, 0, 1.489, -1.27, 2.446, 1.168, 2.46, 0.125)
  box(hull, body, 0, 2.29, -1.484, 2.417, 1.9, 1.974, 0.142)
  box(hull, body, 0, 3.349, -1.36, 2.426, 0.691, 2.25, 0.148)
  box(hull, body, 0, 3.715, -1.68, 2.372, 0.346, 1.784, 0.161)
  box(hull, black, 0, 2.533, -0.357, 2.367, 1.106, 0.379, 0.112).rotation.x = -0.108
  // The moving reflection is anchored to the loading facade, in world space.
  const windshield = new T.ShaderMaterial({
    vertexShader: `varying vec3 wp;void main(){vec4 p=modelMatrix*vec4(position,1.);wp=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader: `
    varying vec3 wp;
    void main(){
      vec3 n=normalize(vec3(wp.x*.055,.12,1.));
      vec3 dir=reflect(normalize(wp-cameraPosition),n);
      vec3 wall=wp+dir*(-9.9-wp.x)/dir.x;
      float y=wall.y; float x=wall.z;
      float bar=smoothstep(.04,.09,abs(fract(x*.886)-.5));
      float facade=smoothstep(6.6,6.83,y)*(1.-smoothstep(8.6,8.75,y));
      float beam=smoothstep(.26,.41,abs(fract(x/6.)-.5));
      float side=bar*facade*(1.-smoothstep(.2,.6,abs(y-7.7))*.42);
      float sky=smoothstep(10.47,11.,y);
      float glint=smoothstep(.99,1.,cos(x*1.03))*smoothstep(5.18,5.34,y)*(1.-smoothstep(5.42,5.58,y));
      vec3 base=vec3(.014,.019,.022);
      vec3 light=vec3(.087,.124,.159)*(sky+side*.52+.08*bar+.14*beam);
      float aperture=smoothstep(2.07,2.53,wp.y);
      gl_FragColor=vec4((base+light+vec3(.39,.25,.056)*glint)*(.56+.44*aperture),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  })
  box(hull, windshield, 0, 2.542, -0.246, 2.241, 1.008, 0.267, 0.082).rotation.x = -0.108
  box(hull, black, 0, 3.073, -0.282, 2.397, 0.127, 0.379, 0.061).rotation.x = -0.066
  box(hull, body, 0, 3.201, -0.343, 2.401, 0.176, 0.275, 0.074)
  box(hull, body, 0, 1.864, -0.114, 2.323, 0.389, 0.166, 0.064)
  box(hull, body, 0, 0.666, -0.412, 2.467, 0.749, 0.814, 0.099)
  box(hull, black, 0, 1.269, -0.037, 1.886, 0.735, 0.108, 0.073)
  box(hull, graphite, 0, 1.617, 0.024, 1.845, 0.074, 0.044, 0.017)
  for (let i = 0; i < 17; i++) {
    box(
      hull,
      i % 4 === 0 ? trim : black,
      0,
      1.559 - 0.038 * i,
      0.026,
      1.735 - 0.01 * i,
      i % 4 === 0 ? 0.033 : 0.017,
      0.052,
    )
  }
  box(hull, black, 0, 0.625, -0.016, 1.58, 0.605, 0.155, 0.073)
  box(hull, graphite, 0, 0.308, -0.032, 2.28, 0.071, 0.156, 0.017)
  for (let i = 0; i < 7; i++) box(hull, trim, 0, 0.41 + i * 0.079, 0.067, 1.47 + 0.006 * i, 0.018, 0.024)
  box(hull, black, 0, 0.577, 0.07, 0.577, 0.162, 0.062, 0.025)
  box(hull, body, 0, 0.577, 0.107, 0.52, 0.112, 0.02)
  box(hull, trim, 0, 0.578, 0.119, 0.331, 0.038, 0.006)
  box(hull, black, -0.211, 0.577, 0.119, 0.046, 0.111, 0.008)
  for (const side of [-1, 1]) {
    const x = side * 1.209
    const a = side * 0.51
    tube(hull, black, [a - 0.226, 2.031, -0.072], [a + 0.166, 2.14, -0.066], 0.018)
    tube(hull, black, [a - 0.401, 2.125, -0.065], [a + 0.415, 2.141, -0.066], 0.019)
    box(hull, body, side * 1.13, 2.564, -0.416, 0.164, 1.101, 0.343, 0.072).rotation.x = -0.114
    box(hull, black, x, 2.505, -0.925, 0.06, 1.056, 1.193, 0.029)
    box(hull, glass, x + side * 0.022, 2.514, -0.931, 0.04, 0.975, 1.093, 0.019)
    box(hull, black, x + side * 0.056, 2.53, -0.607, 0.017, 1.003, 0.036)
    box(hull, black, x + side * 0.007, 2.117, -1.615, 0.018, 1.902, 0.013)
    box(hull, black, x + side * 0.016, 1.802, -1.378, 0.04, 0.082, 0.211, 0.017)
    box(hull, black, x + side * 0.011, 1.382, -0.968, 0.017, 0.024, 1.632)
    box(hull, body, x - side * 0.05, 2.48, -2.57, 0.108, 2.622, 0.333, 0.042)
    box(hull, graphite, x, 1.162, -1.04, 0.066, 0.136, 1.345, 0.027)
    box(hull, body, x - side * 0.067, 0.669, -0.454, 0.173, 0.71, 0.618, 0.074)
    for (let i = 0; i < 2; i++)
      box(hull, black, x + side * 0.022, 0.411 + i * 0.253, -0.485, 0.073, 0.127, 0.437, 0.022)
    box(hull, graphite, x - side * 0.14, 0.671, -0.118, 0.37, 0.467, 0.327, 0.072)
    box(hull, black, side * 0.978, 0.707, 0.01, 0.377, 0.284, 0.111, 0.044)
    box(hull, led, side * 0.977, 0.806, 0.073, 0.322, 0.03, 0.021)
    for (let i = 0; i < 2; i++)
      beams.push(box(hull, led, side * (0.91 + i * 0.132), 0.658, 0.069, 0.118, 0.092, 0.03, 0.014))
    box(hull, amber, side * 1.144, 0.706, 0.057, 0.032, 0.237, 0.04)
    box(hull, led, side * 0.998, 3.258, -0.202, 0.136, 0.04, 0.025)
    box(hull, body, side * 1.088, 0.68, -3.338, 0.26, 0.787, 2.015, 0.082)
    for (const z of [-2.594, -3.765]) box(hull, graphite, side * 1.225, 0.663, z, 0.013, 0.72, 0.021)
    box(hull, amber, side * 1.23, 0.474, -3.956, 0.023, 0.059, 0.172)
    tube(hull, black, [side * 1.159, 2.997, -0.31], [side * 1.45, 3.039, -0.054], 0.035)
    tube(hull, black, [side * 1.16, 2.028, -0.287], [side * 1.449, 2.024, -0.054], 0.032)
    cylinder(hull, black, side * 1.45, 2.535, -0.056, 0.029, 1.074)
    for (const [y, h] of [
      [2.683, 0.545],
      [2.242, 0.265],
    ]) {
      box(hull, graphite, side * 1.414, y, -0.089, 0.292, h, 0.192, 0.053).rotation.y = side * 0.32
    }
  }
  // Rubber seals, sun visor, cab vents, mirror stalks and a recessed lower lamp.
  const satin = paint('#42484c', 0.66, 0.35)
  const darkSteel = paint('#191c20', 0.45, 0.42)
  for (const a of [-1, 1]) {
    box(hull, satin, a * 1.152, 2.52, -0.291, 0.122, 1.022, 0.201, 0.05).rotation.x = -0.106
    box(hull, body, a * 1.02, 1.4, -0.067, 0.203, 0.66, 0.19, 0.037)
    for (let i = 0; i < 5; i++) {
      box(hull, black, a * 1.103, 0.831 + i * 0.058, -0.003, 0.131, 0.026, 0.097)
      box(hull, black, a * 1.113, 1.253 + i * 0.082, 0.033, 0.075, 0.026, 0.039)
      box(hull, satin, a * 1.202, 1.771 + i * 0.074, -2.14, 0.087, 0.033, 0.444)
    }
    box(hull, black, a * 0.992, 0.424, -0.006, 0.326, 0.098, 0.124, 0.038)
    box(hull, trim, a * 0.992, 0.425, 0.057, 0.243, 0.054, 0.032, 0.011)
    box(hull, body, a * 0.939, 0.571, 0.056, 0.25, 0.049, 0.084, 0.013)
    box(hull, black, a * 1.119, 3.376, -0.237, 0.058, 0.168, 0.042, 0.018)
    box(hull, trim, a * 1.17, 3.421, -0.378, 0.07, 0.224, 0.117, 0.013)
    tube(hull, black, [a * 1.096, 3.562, -0.401], [a * 0.978, 3.96, -0.866], 0.017)
    for (const z of [-1.76, -1.993, -2.227]) {
      box(hull, satin, a * 1.209, 2.72, z, 0.045, 0.36, 0.069, 0.014)
    }
  }
  for (const y of [1.672, 1.91]) {
    box(hull, satin, 0, y, -0.021, 1.84, 0.016, 0.027)
  }
  box(hull, satin, 0, 1.747, -0.016, 1.712, 0.035, 0.038)
  box(hull, darkSteel, 0, 2.032, -0.088, 2.188, 0.106, 0.07, 0.03)
  box(hull, bright, 0, 1.897, -0.021, 1.075, 0.022, 0.038)
  for (const z of [-5.102, -6.289]) box(hull, trim, 0, 1.118, z, 2.31, 0.082, 0.13)
  // Ribbed dry trailer, side rub rail and fastening hardware.
  const curtain = paint('#676e70', 0.46, 0.46)
  box(hull, curtain, 0, 2.565, -9.736, 2.477, 2.793, 13.438, 0.059)
  box(hull, black, 0, 1.026, -9.7, 1.837, 0.203, 13.252)
  for (const side of [-1, 1]) {
    const x = side * 1.239
    for (let i = 0; i < 148; i++) {
      const z = -3.062 - 0.09 * i
      box(hull, curtain, x, 2.609, z, 0.027, 2.563, 0.041)
    }
    for (const y of [1.223, 3.91]) box(hull, bright, x, y, -9.729, 0.082, 0.124, 13.44)
    for (const z of [-3.072, -16.37]) box(hull, bright, x, 2.571, z, 0.119, 2.69, 0.105)
    for (let i = 0; i < 18; i++) {
      const z = -3.285 - 0.76 * i
      box(hull, black, x + side * 0.044, 1.314, z, 0.026, 0.172, 0.058)
      if (i % 3 === 0) box(hull, amber, x + side * 0.06, 1.16, z, 0.035, 0.057, 0.157)
    }
    for (const z of [-7, -9, -11]) box(hull, black, side * 1.085, 0.675, z, 0.06, 0.731, 0.08)
    for (const y of [0.465, 0.78]) box(hull, trim, side * 1.116, y, -9, 0.092, 0.143, 4.422)
  }
  for (let i = 0; i < 7; i++) {
    box(hull, black, 0, 1.514 - i * 0.078, 0.045, 1.4, 0.046, 0.026)
  }
  for (const a of [-1, 1]) {
    box(hull, trim, a * 1.162, 3.132, -1.4, 0.083, 0.061, 1.673)
    for (let j = 0; j < 20; j++) {
      box(hull, satin, a * 1.254, 2.358, -3.15 - 0.657 * j, 0.012, 2.074, 0.039)
    }
  }
  batch(hull)
  return { rig, wheels, beams }
}

function docks(scene: T.Scene) {
  const shed = group(scene)
  const cladding = paint('#51585c', 0.48, 0.5)
  const beam = paint('#363635', 0.52, 0.38)
  const black = paint('#181b1c', 0.24, 0.59)
  const safety = paint('#ab701f', 0.03, 0.63)
  const sky = paint('#6f8184', 0.77, 0.16)
  const concrete = paint('#686661', 0.03, 0.94)
  const lamp = luminous('#ffe2bb')
  const warm = paint('#bc9c78', 0.43, 0.36)
  const lights: T.Mesh[] = []
  box(shed, cladding, -20, 5.51, -18, 20, 11.12, 125)
  box(shed, concrete, -10, 1.022, -18, 0.32, 2.053, 125)
  for (let i = 0; i < 20; i++) {
    const z = 40 - 6 * i
    box(shed, beam, -9.975, 5.57, z, 0.22, 11.34, 0.157)
    for (let n = 0; n < 27; n++) box(shed, cladding, -9.939, 5.543, z - 0.222 * n, 0.133, 10.94, 0.101)
    box(shed, black, -9.71, 2.723, z - 3, 0.757, 3.911, 3.69)
    box(shed, concrete, -9.31, 2.657, z - 3, 0.045, 3.23, 2.989)
    for (let n = 0; n < 9; n++) box(shed, beam, -9.279, 1.208 + n * 0.356, z - 3, 0.012, 0.035, 3.01)
    for (let n = 0; n < 3; n++) box(shed, sky, -9.255, 2.813, z - 2.1 - 0.9 * n, 0.046, 0.289, 0.73)
    for (const a of [-1, 1]) {
      box(shed, black, -9.209, 2.718, z - 3 + a * 1.633, 0.69, 3.718, 0.439)
      box(shed, beam, -9.1, 0.673, z - 3 + a * 1.443, 0.975, 0.776, 0.35)
      cylinder(shed, safety, -8.501, 0.6, z - 3 + a * 2.114, 0.105, 1.2)
      for (const y of [0.46, 0.824]) cylinder(shed, black, -8.501, y, z - 3 + a * 2.114, 0.107, 0.166)
    }
    for (let j = 0; j < 5; j++) {
      box(shed, black, -9.75, 7.77, z - 0.687 - j * 1.14, 0.097, 1.735, 1.125)
      for (let k = 0; k < 2; k++)
        box(
          shed,
          sin(i * 26 + j + k * 4) > 0.43 ? warm : sky,
          -9.693,
          7.339 + k * 0.852,
          z - 0.687 - j * 1.14,
          0.042,
          0.789,
          1.062,
        )
    }
    box(shed, beam, -8.91, 5.556, z - 3, 2.871, 0.115, 6.021)
    for (let n = 0; n < 5; n++) box(shed, cladding, -8.95, 5.513, z - 1.18 * n, 2.88, 0.18, 0.094)
    tube(shed, beam, [-9.964, 6.748, z], [-7.624, 5.531, z], 0.039)
    lights.push(box(shed, lamp, -8.481, 5.406, z - 3, 0.197, 0.088, 2.261))
    box(shed, beam, -9.731, 10.922, z - 3, 0.556, 0.17, 6.05)
    if (i % 3 === 0) {
      cylinder(shed, trimMetal, -9.774, 5.553, z + 0.37, 0.094, 11.09)
      box(shed, concrete, -13, 11.67, z, 3.434, 1.264, 1.88)
      for (let j = 0; j < 6; j++) box(shed, black, -11.27, 11.22 + j * 0.163, z, 0.062, 0.1, 1.762)
    }
  }
  for (let i = 0; i < 8; i++) {
    const z = 25 - 13 * i
    box(shed, beam, 32, 4.2, z, 12, 8.4, 12.788)
    cylinder(shed, beam, 19.48, 5.324, z, 0.081, 10.648)
    box(shed, beam, 18.44, 10.59, z, 2.18, 0.118, 0.116)
    box(shed, lamp, 17.69, 10.521, z, 0.746, 0.033, 0.325)
  }
  for (let i = 0; i < 26; i++) {
    const x = -20 + i * 3.13
    const h = 7 + sin(i * 17) * 3
    box(shed, beam, x, h * 0.5, -92, 4, h, 8)
    if (i % 3) continue
    cylinder(shed, concrete, x, h * 0.59, -85, 1.623, h * 1.18)
    cylinder(shed, beam, x, h * 0.92, -85, 0.263, h * 1.84)
    box(shed, beam, x, h * 1.81, -85, 1.134, 0.163, 1.442)
  }
  batch(shed)
  return lights
}
const trimMetal = paint('#909699', 0.73, 0.34)

// A second camera just below the apron captures the moving truck and changing
// dock reflections. Fine, world-locked aggregate breaks them into long streaks.
const asphalt = `
precision highp float;
varying vec3 worldPos;
uniform sampler2D planar;
uniform float zcab;
float noise(vec2 p){
 vec3 a=fract(vec3(p.xyx)*.1031);
 a+=dot(a,a.yzx+33.33);
 return fract((a.x+a.y)*a.z);
}
float n2(vec2 p){
 vec2 a=floor(p),b=fract(p);
 b=b*b*(3.-2.*b);
 return mix(mix(noise(a),noise(a+vec2(1.,0.)),b.x),mix(noise(a+vec2(0.,1.)),noise(a+vec2(1.)),b.x),b.y);
}
void main(){
 vec2 uv=gl_FragCoord.xy/vec2(1920.,1080.);
 uv.y=1.-uv.y;
 vec2 p=worldPos.xz;
 float grit=n2(118.*p)*.34+noise(floor(p*215.))*.33+n2(53.*p)*.16+n2(17.*p)*.17;
 float mud=n2(p*vec2(9.2,1.16))*.39+n2(p*.82)*.32+n2(p*vec2(2.42,.51))*.29;
 float wet=smoothstep(.15,.83,mud*.72+grit*.28);
 float r=(grit-.5)*.8+(mud-.5)*.25;
 vec3 refl=vec3(0.);
 vec2 centre=uv+r*vec2(.043,.31);
 for(int j=0;j<5;j++){
   vec2 offset=vec2(noise(p+float(j))-.5,noise(p-float(j))-.5);
   refl+=texture2D(planar,centre+offset*vec2(.017,.20)*(1.-wet*.89)).rgb*.20;
 }
 vec3 rain=vec3(.014,.019,.022)*(.25+1.25*grit+.4*mud);
 float dash=1.-step(.088,abs(abs(p.x)-2.51));
 float lot=step(-8.97,p.x)*(1.-step(-3.,p.x))*(1.-step(.075,abs(mod(p.y+2.,6.)-3.)));
 rain+=vec3(.125,.109,.063)*(dash+lot)*smoothstep(.2,.48,grit);
 float under=smoothstep(-1.,1.,zcab-p.y)*(1.-smoothstep(15.,17.2,zcab-p.y));
 float ao=(1.-smoothstep(1.,2.,abs(p.x)))*under;
 float beam=exp(-2.2*pow(max(0.,abs(abs(p.x)-.96)),2.))*(1.-smoothstep(.1,6.,abs(p.y-zcab)));
 vec3 light=vec3(.71,.81,1.)*beam*grit*wet*.49*step(zcab,p.y);
 vec3 col=(rain+refl*(.04+wet*wet*.72)+light)*(1.-.94*ao);
 float f=smoothstep(9.,57.,length(cameraPosition-worldPos));
 col=mix(col,vec3(.43,.29,.19),f*.74);
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
`

export function createTruck() {
  const r = new T.WebGLRenderer({
    antialias: true,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  })
  r.setSize(1920, 1080, false)
  r.toneMapping = T.ACESFilmicToneMapping
  r.toneMappingExposure = 0.85
  const scene = new T.Scene()
  const env = softboxes(r)
  scene.environment = env.texture
  scene.environmentIntensity = 0.31
  scene.background = new T.Color('#ffdfa4')
  scene.fog = new T.FogExp2('#9d9185', 0.0195)
  scene.add(new T.HemisphereLight('#bcd5ef', '#343330', 0.74))
  const sun = new T.DirectionalLight('#ffbb78', 4.61)
  sun.position.set(7, 4, -8)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -23, right: 23, bottom: -20, top: 20, near: 0.001, far: 90 })
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.bias = -0.0002
  sun.shadow.normalBias = 0.018
  sun.shadow.camera.updateProjectionMatrix()
  r.shadowMap.enabled = true
  r.shadowMap.type = T.PCFShadowMap
  scene.add(sun, sun.target)
  const sky = new T.DirectionalLight('#c7dbef', 0.7)
  sky.position.set(-4, 6, 3)
  scene.add(sky)
  const { rig, wheels, beams } = tractor(scene)
  const lamps = docks(scene)
  const shot = new T.PerspectiveCamera(32, 16 / 9, 0.06, 186)
  const low = shot.clone()
  const reflection = new T.WebGLRenderTarget(960, 540, { type: T.HalfFloatType })
  const uniforms = { planar: { value: reflection.texture }, zcab: { value: 0 } }
  const road = mesh(
    scene,
    new T.PlaneGeometry(230, 260),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: `varying vec3 worldPos;void main(){vec4 p=modelMatrix*vec4(position,1.);worldPos=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
      fragmentShader: asphalt,
    }),
  )
  road.rotation.x = -PI / 2
  const point = new T.Vector3()
  function bloom(c: Ctx, b: T.Mesh, color: string, radius: number, lum: number) {
    b.getWorldPosition(point)
    point.project(shot)
    if (point.z > 1 || point.z < 0 || Math.abs(point.x) > 1.3 || Math.abs(point.y) > 1.3) return
    const x = (1 + point.x) * 960,
      y = (1 - point.y) * 540
    const grad = c.createRadialGradient(x, y, 0, x, y, radius)
    grad.addColorStop(0, color)
    grad.addColorStop(0.15, color + '6e')
    grad.addColorStop(0.49, color + '13')
    grad.addColorStop(1, color + '00')
    c.globalAlpha = lum
    c.fillStyle = grad
    c.fillRect(x - radius, y - radius, 2 * radius, 2 * radius)
  }
  return (c: Ctx, t: number) => {
    const q = t / 3.8
    const travel = 5.65 * t - 0.18 * t * t
    const ease = s(0, 1.13, q)
    rig.position.z = travel
    uniforms.zcab.value = travel
    for (const w of wheels) w.rotation.x = travel / 0.507
    const eye = vector(3.84 + 7.61 * q, 0.948 + 2.271 * ease, travel + 7.6 + 6.84 * q)
    const focus = vector(-2.57 - 1.59 * q, 1.866 + 0.12 * q, travel - 1.03 - 1.55 * q)
    sun.position.set(19, 11, travel - 22)
    sun.target.position.set(-1, 1, travel - 1)
    scene.environmentRotation.y = 0.825
    shot.position.copy(eye)
    shot.lookAt(focus)
    low.position.copy(eye)
    low.position.y *= -1
    focus.y *= -1
    low.lookAt(focus)
    road.visible = false
    r.setRenderTarget(reflection)
    r.render(scene, low)
    road.visible = true
    r.setRenderTarget(null)
    r.render(scene, shot)
    c.save()
    c.filter = 'contrast(116%) saturate(83%)'
    c.drawImage(r.domElement, 0, 0)
    c.filter = 'none'
    c.globalCompositeOperation = 'screen'
    for (const light of lamps) {
      light.getWorldPosition(point)
      if (point.z > travel - 13) bloom(c, light, '#ffb25b', 130, 0.46)
    }
    c.globalAlpha = 0.6
    const mist = c.createRadialGradient(1804, 149, 10, 1804, 149, 1422)
    mist.addColorStop(0, '#ffbf74a3')
    mist.addColorStop(0.51, '#ffbd6e47')
    mist.addColorStop(1, '#ffae6900')
    c.fillStyle = mist
    c.fillRect(0, 0, 1920, 1080)
    for (const light of beams) bloom(c, light, '#d7f0ff', mix(129, 72, q), 0.67)
    c.globalCompositeOperation = 'source-over'
    c.globalAlpha = 1
    const vignette = c.createRadialGradient(1130, 464, 187, 949, 544, 1264)
    vignette.addColorStop(0, '#03060a00')
    vignette.addColorStop(0.67, '#02040929')
    vignette.addColorStop(1, '#010409bf')
    c.fillStyle = vignette
    c.fillRect(0, 0, 1920, 1080)
    c.restore()
  }
}
