import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import type { Handoff } from '../../../API_CONTRACT'

export type Shot = 'dock' | 'rotor' | 'short' | 'transit' | 'pack' | 'board' | 'complete'
export const pi = Math.PI
export const lerp = T.MathUtils.lerp
export const phase = (t: number, a = 0, b = 1) => T.MathUtils.clamp((t - a) / (b - a), 0, 1)
export function ease(t: number, a = 0, b = 1) {
  const p = phase(t, a, b)
  return p * p * p * (10 + p * (6 * p - 15))
}
export function group(o: T.Object3D, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  g.position.set(x, y, z)
  o.add(g)
  return g
}
export function paint(color: string, metalness = 0.1, roughness = 0.54) {
  return new T.MeshStandardMaterial({ color, metalness, roughness })
}
export function luminous(color: string) {
  return new T.MeshBasicMaterial({ color, toneMapped: false })
}
export function mesh(o: T.Object3D, geom: T.BufferGeometry, m: T.Material, x = 0, y = 0, z = 0) {
  const piece = new T.Mesh(geom, m)
  piece.position.set(x, y, z)
  piece.castShadow = piece.receiveShadow = m instanceof T.MeshStandardMaterial
  o.add(piece)
  return piece
}
export function box(
  o: T.Object3D,
  m: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  r = 0,
) {
  if (r) return mesh(o, new RoundedBoxGeometry(w, h, d, 2, r), m, x, y, z)
  const b = mesh(o, new T.BoxGeometry(1, 1, 1), m, x, y, z)
  b.scale.set(w, h, d)
  return b
}
export function cylinder(
  o: T.Object3D,
  m: T.Material,
  x: number,
  y: number,
  z: number,
  r: number,
  d: number,
  axis: 'x' | 'y' | 'z' = 'y',
) {
  const c = mesh(o, new T.CylinderGeometry(1, 1, 1, 32), m, x, y, z)
  c.scale.set(r, d, r)
  if (axis === 'x') c.rotation.z = pi / 2
  if (axis === 'z') c.rotation.x = pi / 2
  return c
}
// Batch repeated steelwork, rollers, fasteners and markings in each rigid assembly.
export function batch(root: T.Group) {
  const sets = new Map<string, T.Mesh<T.BufferGeometry, T.Material>[]>()
  root.updateWorldMatrix(true, true)
  const inv = root.matrixWorld.clone().invert()
  root.traverse((node) => {
    if (!(node instanceof T.Mesh) || node instanceof T.InstancedMesh) return
    if (
      !['BoxGeometry', 'CylinderGeometry'].includes(node.geometry.type) ||
      node.geometry.parameters.widthSegments > 1
    )
      return
    const key = node.geometry.type + node.material.uuid
    const set = sets.get(key) || []
    set.push(node)
    sets.set(key, set)
  })
  for (const set of sets.values()) {
    if (set.length < 3) continue
    const first = set[0]
    const row = new T.InstancedMesh(first.geometry, first.material, set.length)
    row.castShadow = first.castShadow
    row.receiveShadow = first.receiveShadow
    set.forEach((m, i) => {
      row.setMatrixAt(i, inv.clone().multiply(m.matrixWorld))
      m.removeFromParent()
      if (i) m.geometry.dispose()
    })
    root.add(row)
  }
}
function texture(width: number, height: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  const g = c.getContext('2d')!
  draw(g)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
export function marking(
  o: T.Object3D,
  text: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  color = '#eefffa',
) {
  const map = texture(1024, 144, (g) => {
    g.fillStyle = color
    g.font = 'bold 114px monospace'
    g.textBaseline = 'middle'
    g.textAlign = 'center'
    g.fillText(text, 512, 76, 1000)
  })
  return mesh(
    o,
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }),
    x,
    y,
    z,
  )
}
export function halo(
  o: T.Object3D,
  color: string,
  x: number,
  y: number,
  z: number,
  w: number,
  opacity = 0.55,
) {
  const map = texture(64, 64, (g) => {
    const f = g.createRadialGradient(32, 32, 1, 32, 32, 32)
    f.addColorStop(0, '#fff')
    f.addColorStop(0.31, '#ffffff60')
    f.addColorStop(1, '#ffffff00')
    g.fillStyle = f
    g.fillRect(0, 0, 64, 64)
  })
  const sprite = new T.Sprite(
    new T.SpriteMaterial({
      map,
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  )
  sprite.scale.set(w, w, 1)
  sprite.position.set(x, y, z)
  o.add(sprite)
  return sprite
}
export function shade(o: T.Object3D, x: number, y: number, z: number, w: number, d: number, opacity = 0.7) {
  const map = texture(128, 128, (g) => {
    const f = g.createRadialGradient(64, 64, 0, 64, 64, 64)
    f.addColorStop(0, '#000')
    f.addColorStop(0.55, '#000b')
    f.addColorStop(1, '#0000')
    g.fillStyle = f
    g.fillRect(0, 0, 128, 128)
  })
  const plane = mesh(
    o,
    new T.PlaneGeometry(w, d),
    new T.MeshBasicMaterial({ map, transparent: true, opacity, depthWrite: false }),
    x,
    y,
    z,
  )
  plane.rotation.x = -pi / 2
  return plane
}
export type Camera = (aim: number[], eye: number[], width: number, height: number) => void
export type Setup = (root: T.Group, h: Handoff) => (t: number, camera: Camera, portrait: boolean) => void
function dispose(root: T.Object3D) {
  const materials = new Set<T.Material>()
  root.traverse((node) => {
    if (node instanceof T.Mesh || node instanceof T.Sprite) {
      if (node instanceof T.Mesh) node.geometry.dispose()
      if (node instanceof T.InstancedMesh) node.dispose()
      for (const m of Array.isArray(node.material) ? node.material : [node.material]) materials.add(m)
    }
  })
  materials.forEach((m) => {
    if ('map' in m && m.map instanceof T.Texture) m.map.dispose()
    m.dispose()
  })
}
export function studio(host: HTMLDivElement, h: Handoff) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(1.6, window.devicePixelRatio || 1))
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.04
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  host.append(renderer.domElement)
  const world = new T.Scene()
  const camera = new T.PerspectiveCamera(29, 1, 0.05, 160)
  const room = new RoomEnvironment()
  const pmrem = new T.PMREMGenerator(renderer)
  const lightmap = pmrem.fromScene(room, 0.05)
  world.environment = lightmap.texture
  world.environmentIntensity = 0.68
  room.dispose()
  pmrem.dispose()
  const main = new T.DirectionalLight('#fff0cd', 2.45)
  main.position.set(-5, 12, 6)
  main.castShadow = true
  Object.assign(main.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.1, far: 48 })
  main.shadow.camera.updateProjectionMatrix()
  main.shadow.mapSize.set(1024, 1024)
  main.shadow.normalBias = 0.018
  main.shadow.bias = -0.00015
  const rim = new T.DirectionalLight('#78edff', 3.65)
  rim.position.set(1, 4, -6)
  const edge = new T.DirectionalLight('#97bcff', 1.8)
  edge.position.set(5, 1, 2)
  world.add(main, rim, edge, new T.HemisphereLight('#e4ffff', '#283849', 0.52))
  const eye = new T.Vector3(),
    aim = new T.Vector3()
  const pose: Camera = (a, v, width, height) => {
    aim.fromArray(a)
    const dist = Math.max(width / camera.aspect, height) / (2 * Math.tan((camera.fov * pi) / 360))
    camera.position.copy(eye.fromArray(v).normalize().multiplyScalar(dist).add(aim))
    camera.lookAt(aim)
  }
  let w = 0,
    hgt = 0
  let actor: T.Group | undefined, animate: ReturnType<Setup> | undefined
  let active: Shot | undefined
  function draw(shot: Shot, setup: Setup, t: number) {
    if (w !== host.clientWidth || hgt !== host.clientHeight) {
      w = host.clientWidth
      hgt = host.clientHeight
      if (!w || !hgt) return
      renderer.setSize(w, hgt, false)
      camera.aspect = w / hgt
      camera.updateProjectionMatrix()
    }
    if (!w || !hgt) return
    if (active !== shot) {
      if (actor) {
        dispose(actor)
        actor.removeFromParent()
      }
      actor = group(world)
      active = shot
      const yard = shot === 'dock' || shot === 'transit'
      world.fog = yard ? new T.FogExp2('#102535', camera.aspect < 1 ? 0.017 : 0.023) : null
      world.environmentIntensity = yard ? 0.43 : 0.77
      main.intensity = yard ? 1.95 : 2.55
      animate = setup(actor, h)
    }
    animate?.(t, pose, camera.aspect < 1.05)
    renderer.render(world, camera)
  }
  return {
    draw,
    close() {
      dispose(world)
      main.shadow.dispose()
      lightmap.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}
