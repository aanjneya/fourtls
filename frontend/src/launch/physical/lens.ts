import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

// One depth buffer does double duty. It sets the radius of the lens blur and
// traces the silhouette of moving objects as the engineering view sweeps in.
export function lens(renderer: T.WebGLRenderer) {
  const size = renderer.getDrawingBufferSize(new T.Vector2())
  const target = new T.WebGLRenderTarget(size.x, size.y, {
    type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
    samples: 4,
    depthTexture: new T.DepthTexture(size.x, size.y),
  })
  const uniforms = {
    imageMap: { value: target.texture },
    zMap: { value: target.depthTexture },
    size: { value: size },
    nearClip: { value: 0 },
    farClip: { value: 0 },
    focalDepth: { value: 0 },
    iris: { value: 0 },
    reveal: { value: 0 },
  }
  const shader = new T.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      varying vec2 v;
      void main() {
        v = uv;
        gl_Position = vec4(position.xy,0.,1.);
      }
    `,
    fragmentShader: `
      varying vec2 v;
      uniform sampler2D imageMap,zMap;
      uniform float nearClip,farClip,focalDepth,iris,reveal;
      uniform vec2 size;
      float depth(vec2 p) {
        float z = texture2D(zMap,p).r;
        return (nearClip * farClip) / (farClip + z*(nearClip-farClip));
      }
      float grain(vec2 p) {
        return fract(52.982 * fract(dot(p,vec2(.06711056,.00583715))));
      }
      float brightness(vec3 c) { return dot(c,vec3(.21,.72,.07)); }
      vec3 lensBlur(float d, float dir) {
        // Thin-lens circle of confusion, sampled in a golden-angle spiral.
        float radius = min(.013,max(0.,abs(1.-focalDepth/d)*iris-.0005));
        vec3 col = texture2D(imageMap,v).rgb;
        if(radius*size.y < .45) return col;
        float weight = 1.;
        vec2 stepDir = vec2(cos(dir),sin(dir));
        for(int i=1;i<=27;i++){
          stepDir = mat2(-.73737,.67549,-.67549,-.73737) * stepDir;
          vec2 offset = stepDir * vec2(size.y/size.x,1.) * radius * sqrt(float(i)/27.);
          vec3 sampleCol = texture2D(imageMap,v+offset).rgb;
          float w = 1.+clamp(brightness(sampleCol)-.6,0.,1.4);
          // A sharply focused foreground silhouette should occlude the blurred
          // background. Limit the foreground contribution to its own blur disc.
          float z = depth(v+offset);
          if(z < d*.97) {
            float coc = abs(1.-focalDepth/z)*iris;
            float tap = radius*sqrt(float(i)/27.);
            w *= smoothstep(tap-.0006,tap+.0006,coc);
          }
          col += w*sampleCol;
          weight += w;
        }
        return col / weight;
      }
      // Second differences reject flat surfaces, including receding roadways.
      float line(vec2 delta,float d) {
        float a = depth(v-delta), b = depth(v+delta);
        float contour = abs(2.-d/a-d/b);
        vec3 c = texture2D(imageMap,v+delta).rgb;
        vec3 n = texture2D(imageMap,v-delta).rgb;
        float sheen = abs(brightness(c)-brightness(n))/(.12+brightness(c+n));
        return max(smoothstep(.00055,.004,contour),.45*smoothstep(.16,.68,sheen));
      }
      void main(){
        float d = depth(v), g = grain(gl_FragCoord.xy);
        vec3 col = lensBlur(d,g*6.28318);
        float vignette = smoothstep(.16,.78,length(v-.5));
        col *= 1.-.45*vignette;
        #ifdef TONE_MAPPING
          col = toneMapping(col);
        #endif
        if(reveal>0.) {
          vec2 pixel = 1./size;
          float lines = max(line(vec2(pixel.x,0.),d),line(vec2(0.,pixel.y),d));
          vec2 grid = abs(fract((v-.5)*size/(size.y/16.)+.5)-.5);
          float paper = 1.-smoothstep(.0,.018,min(grid.x,grid.y));
          vec3 ink = vec3(.004,.015,.037)+vec3(.015,.095,.15)*(brightness(col)+.08*paper);
          ink += vec3(.19,.62,.86)*lines;
          float x = reveal*1.35 - .18 - v.x - .14*(v.y-.5);
          col = mix(col,ink,smoothstep(-.044,.044,x));
          col += vec3(.2,.6,.77)*(.07*exp(-abs(x)*40.) + .42*exp(-abs(x)*710.));
        }
        gl_FragColor = vec4(col,1.);
        #include <colorspace_fragment>
        gl_FragColor.rgb += (g-.5)*.014;
      }
    `,
  })
  const quad = new FullScreenQuad(shader)
  return {
    render(scene: T.Scene, camera: T.PerspectiveCamera, focus: number, iris: number, reveal: number) {
      renderer.getDrawingBufferSize(size)
      target.setSize(size.x, size.y)
      uniforms.nearClip.value = camera.near
      uniforms.farClip.value = camera.far
      uniforms.focalDepth.value = focus
      uniforms.iris.value = iris
      uniforms.reveal.value = reveal
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
      renderer.setRenderTarget(null)
      quad.render(renderer)
    },
    dispose() {
      quad.dispose()
      shader.dispose()
      target.dispose()
    },
  }
}
