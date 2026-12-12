import * as T from 'three'
import { batch, box, group, luminous, paint } from '../../cinema/studio'

type Vec = [number, number, number]
export function studio(env: T.Texture) {
  const world = new T.Scene()
  world.environment = env
  const root = group(world)
  const camera = new T.PerspectiveCamera(36, 16 / 9, 0.06, 250)
  const aim = new T.Vector3()
  const key = new T.DirectionalLight('#fff2d6', 3.3)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.bias = -0.00012
  key.shadow.normalBias = 0.006
  key.shadow.radius = 3.2
  const rim = new T.DirectionalLight('#a9dbff', 2.4)
  rim.position.set(1, 3, -4)
  world.add(key, key.target, rim, new T.HemisphereLight('#bcdaf7', '#39363b', 0.4))
  function light(from: Vec, center: Vec, radius: number) {
    key.position.fromArray(from)
    key.target.position.fromArray(center)
    Object.assign(key.shadow.camera, {
      left: -radius,
      right: radius,
      top: radius,
      bottom: -radius,
      near: 0.1,
      far: 80,
    })
    key.shadow.camera.updateProjectionMatrix()
  }
  function view(eye: Vec, target: Vec, fov: number, roll = 0) {
    camera.position.fromArray(eye)
    camera.lookAt(aim.fromArray(target))
    camera.rotateZ(roll)
    camera.fov = fov
    camera.updateProjectionMatrix()
    return camera.position.distanceTo(aim)
  }
  return { world, root, camera, key, rim, light, view }
}

export function destroy(scene: T.Scene) {
  const parts = new Set<{ dispose: () => void }>()
  scene.traverse((o) => {
    if (o instanceof T.Mesh || o instanceof T.Sprite) {
      if (o instanceof T.InstancedMesh) parts.add(o)
      if (o instanceof T.Mesh) parts.add(o.geometry)
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        parts.add(m)
        for (const v of Object.values(m)) if (v instanceof T.Texture) parts.add(v)
      }
    }
    if (o instanceof T.DirectionalLight) parts.add(o.shadow)
  })
  parts.forEach((resource) => resource.dispose())
}

export function softboxes(renderer: T.WebGLRenderer) {
  const studio = new T.Scene()
  const rig = group(studio)
  const strip = (color: string, intensity: number) => {
    const m = luminous(color)
    m.color.multiplyScalar(intensity)
    return m
  }
  const warm = strip('#ffdfbe', 8),
    cool = strip('#cae9ff', 10),
    white = strip('#ffffff', 7)
  const room = paint('#8498a8')
  room.side = T.BackSide
  box(rig, room, 0, 0, 0, 23, 23, 23)
  studio.add(new T.HemisphereLight('#e6f4ff', '#242a2c', 1.45))
  for (let i = -1; i <= 1; i++) {
    box(rig, white, i * 4, 8, -2, 2.4, 0.1, 12)
    box(rig, cool, i * 5, 3, -8, 2, 9, 0.1)
    box(rig, warm, -9, 3, i * 4, 0.1, 9, 1.3)
  }
  box(rig, cool, 9, 1.8, 0, 0.1, 3, 14)
  box(rig, white, 3, 5, 8, 7, 2, 0.1)
  box(rig, warm, -5, -4, 6, 6, 0.7, 0.1)
  batch(rig)
  const pmrem = new T.PMREMGenerator(renderer)
  const env = pmrem.fromScene(studio, 0.015)
  pmrem.dispose()
  destroy(studio)
  return env
}

// Repeatable microsurface grain, stored as a single-channel height texture.
export function grit(repeatU: number, repeatV: number) {
  const n = 256,
    data = new Uint8Array(n * n)
  let seed = 576
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    data[i] = seed >>> 24
  }
  const map = new T.DataTexture(data, n, n, T.RedFormat)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.repeat.set(repeatU, repeatV)
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}
