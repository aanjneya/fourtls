import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { Focus, Layers, Minus, Plus, Rotate3D, Tags } from 'lucide-react'
import { pump } from './pump'
import type { AssemblyPart } from '../../API_CONTRACT'

const pins = [
  {
    key: 'housing',
    title: 'Pump housing',
    match: /pump housing/i,
    x: 16,
    y: 24,
    idx: 0,
    p: [-0.21, 0.73, 0.6],
  },
  { key: 'impeller', title: 'Impeller', match: /impeller/i, x: 37, y: 82, idx: 2, p: [-0.13, -0.65, 0.53] },
  {
    key: 'rotor',
    title: 'Rotor assembly',
    match: /rotor assembly/i,
    x: 54,
    y: 17,
    idx: 4,
    p: [0, 0.72, 0.88],
  },
  {
    key: 'board',
    title: 'Control board',
    match: /control board/i,
    x: 74,
    y: 77,
    idx: 5,
    p: [-0.04, -0.56, 0.66],
  },
  { key: 'bracket', title: 'Mounting bracket', match: /mounting bracket/i, x: 0, y: 0, idx: 7, p: [0, 0, 0] },
]
function scene(host: HTMLDivElement, onPick: (key: string) => void) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.98
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  host.prepend(renderer.domElement)
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-6, 6, 3, -3, 0.05, 110)
  const pmrem = new T.PMREMGenerator(renderer)
  const env = new RoomEnvironment()
  const sky = pmrem.fromScene(env, 0.04)
  scene.environment = sky.texture
  scene.environmentIntensity = 0.91
  env.dispose()
  pmrem.dispose()
  const key = new T.DirectionalLight('#fff8eb', 2.45)
  key.position.set(-5, 9, 3)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  Object.assign(key.shadow.camera, { left: -5, right: 5, bottom: -5, top: 5, near: 1, far: 22 })
  key.shadow.normalBias = 0.008
  key.shadow.bias = -0.00015
  key.shadow.radius = 3
  key.shadow.camera.updateProjectionMatrix()
  const rim = new T.DirectionalLight('#d3e2ff', 2.3)
  rim.position.set(1, 4, -4)
  scene.add(key, rim, new T.HemisphereLight('#f1f7ff', '#b3c2d7', 0.73))
  const { root, position, parts } = pump()
  root.traverse((o) => {
    if (o instanceof T.Mesh) {
      o.castShadow = true
      o.receiveShadow = true
    }
  })
  scene.add(root)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enablePan = false
  controls.enableZoom = false
  controls.rotateSpeed = 0.55
  const lines = host.querySelectorAll<SVGPathElement>('path.leader')
  const dots = host.querySelectorAll<SVGCircleElement>('.pin')
  const tags = host.querySelectorAll<HTMLButtonElement>('.tag')
  let w = 0,
    h = 0,
    expanded = 1,
    frame = 0
  function render() {
    renderer.render(scene, camera)
    pins.slice(0, 4).forEach(({ idx, p, x, y }, i) => {
      const v = parts[idx].g.localToWorld(new T.Vector3(...p)).project(camera)
      const u = ((v.x + 1) * w) / 2,
        t = ((1 - v.y) * h) / 2
      const endX = (x * w) / 100,
        endY = (y * h) / 100
      const bend = endY + (t - endY) * 0.38
      lines[i].setAttribute('d', `M${u},${t} L${endX},${bend} V${endY}`)
      dots[i].setAttribute('cx', String(u))
      dots[i].setAttribute('cy', String(t))
      tags[i].style.left = x + '%'
      tags[i].style.top = y + '%'
    })
  }
  function home() {
    camera.position.set(-8, 5.3, 12.6)
    camera.zoom = 1
    controls.target.set(-0.14, 0, 0)
    controls.update()
    camera.updateProjectionMatrix()
    render()
  }
  function zoom(amt: number) {
    camera.zoom = T.MathUtils.clamp(camera.zoom * amt, 0.55, 2.4)
    camera.updateProjectionMatrix()
    render()
  }
  function explode(target: number) {
    cancelAnimationFrame(frame)
    const start = performance.now(),
      from = expanded
    function step(time: number) {
      const t = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : Math.min((time - start) / 550, 1)
      expanded = from + (target - from) * (1 - (1 - t) ** 3)
      position(expanded)
      render()
      if (t < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
  }
  const resize = () => {
    w = host.clientWidth
    h = host.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h)
    const span = Math.max(10.65, (5.68 * w) / h)
    camera.left = -span / 2
    camera.right = span / 2
    camera.top = (span * h) / w / 2
    camera.bottom = -camera.top
    camera.updateProjectionMatrix()
    render()
  }
  position(1)
  resize()
  home()
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  controls.addEventListener('change', render)
  const caster = new T.Raycaster(),
    down = new T.Vector2()
  const canvas = renderer.domElement
  canvas.onpointerdown = (e) => {
    down.set(e.clientX, e.clientY)
  }
  canvas.onpointerup = (e) => {
    if (down.distanceTo(new T.Vector2(e.clientX, e.clientY)) > 5) return
    const rect = canvas.getBoundingClientRect()
    caster.setFromCamera(
      new T.Vector2(
        (2 * (e.clientX - rect.left)) / rect.width - 1,
        1 - (2 * (e.clientY - rect.top)) / rect.height,
      ),
      camera,
    )
    const hit = caster.intersectObject(root, true)[0]
    if (hit?.object.parent) onPick(hit.object.parent.name)
  }
  return {
    home,
    zoom,
    explode,
    dispose() {
      cancelAnimationFrame(frame)
      observer.disconnect()
      controls.dispose()
      root.traverse((obj) => {
        if (obj instanceof T.Mesh) {
          obj.geometry.dispose()
          obj.material.dispose()
        }
      })
      key.shadow.dispose()
      sky.dispose()
      renderer.dispose()
      canvas.remove()
    },
  }
}

export default function Model({
  parts,
  select,
  fallback,
}: {
  parts: AssemblyPart[]
  select: (p: AssemblyPart) => void
  fallback: () => void
}) {
  const host = useRef<HTMLDivElement>(null),
    view = useRef<ReturnType<typeof scene> | null>(null)
  const [expanded, setExpanded] = useState(true),
    [labels, setLabels] = useState(true)
  function pick(key: string) {
    const ref = pins.find((v) => v.key === key)
    const part = parts.find((p) => ref?.match.test(p.name))
    if (part) select(part)
  }
  const pickRef = useRef(pick)
  pickRef.current = pick
  useEffect(() => {
    try {
      view.current = scene(host.current!, (key) => pickRef.current(key))
    } catch (error) {
      console.warn('Assembly WebGL unavailable', error)
      fallback()
    }
    return () => view.current?.dispose()
  }, [])
  return (
    <>
      <div className="viewer" ref={host}>
        <div className={'annotations ' + (labels && expanded ? '' : 'off')}>
          <svg width="100%" height="100%">
            {pins.slice(0, 4).map((pin) => (
              <g key={pin.key} visibility={parts.some((p) => pin.match.test(p.name)) ? 'visible' : 'hidden'}>
                <path className="leader" />
                <circle className="pin" r="4.3" />
              </g>
            ))}
          </svg>
          {pins.slice(0, 4).map((pin) => (
            <button
              type="button"
              className="tag"
              key={pin.key}
              hidden={!parts.some((p) => pin.match.test(p.name))}
              onClick={() => pick(pin.key)}
            >
              {pin.title}
            </button>
          ))}
        </div>
      </div>
      <div className="viewTools">
        <button
          className="explode"
          aria-pressed={expanded}
          onClick={() => {
            view.current?.explode(expanded ? 0 : 1)
            setExpanded(!expanded)
          }}
        >
          <Layers size={15} />
          Exploded view <i className="toggle" />
        </button>
        <span className="dragHint">
          <Rotate3D size={15} />
          Drag to rotate
        </span>
        <div className="zoom">
          <button title="Part labels" aria-pressed={labels} onClick={() => setLabels(!labels)}>
            <Tags size={16} />
          </button>
          <button title="Reset view" onClick={() => view.current?.home()}>
            <Focus size={17} />
          </button>
          <button title="Zoom out" onClick={() => view.current?.zoom(0.84)}>
            <Minus size={16} />
          </button>
          <button title="Zoom in" onClick={() => view.current?.zoom(1.19)}>
            <Plus size={16} />
          </button>
        </div>
      </div>
    </>
  )
}
