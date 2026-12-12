import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { Focus, Layers, Minus, Plus, Rotate3D, Tags } from 'lucide-react'
import { pump } from './pump'
import { TriangleAlert } from 'lucide-react'
import { signal, type Signal } from './signals'
import { Carton } from './Carton'
import type { AssemblyPart, Atlas } from '../../API_CONTRACT'

const pins = [
  {
    key: 'housing',
    title: 'Pump housing',
    match: /pump housing/i,
    x: 17,
    y: 24,
    idx: 0,
    p: [-0.21, 0.73, 0.6],
  },
  { key: 'impeller', title: 'Impeller', match: /impeller/i, x: 30, y: 80, idx: 2, p: [-0.13, -0.65, 0.53] },
  {
    key: 'rotor',
    title: 'Rotor assembly',
    match: /rotor assembly/i,
    x: 50,
    y: 19,
    idx: 3,
    p: [0, 0.31, 0.26],
  },
  {
    key: 'board',
    title: 'Control board',
    match: /control board/i,
    x: 59,
    y: 79,
    idx: 5,
    p: [-0.04, -0.56, 0.66],
  },
  { key: 'bracket', title: 'Mounting bracket', match: /mounting bracket/i, x: 0, y: 0, idx: 7, p: [0, 0, 0] },
]
function scene(host: HTMLDivElement, onPick: (key: string) => void) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65))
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
  key.shadow.mapSize.set(1024, 1024)
  renderer.shadowMap.autoUpdate = false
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
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  controls.rotateSpeed = 0.48
  controls.enableDamping = !reduce
  controls.dampingFactor = 0.105
  const rings = host.querySelectorAll<SVGCircleElement>('.pinRing')
  const lines = host.querySelectorAll<SVGPathElement>('path.leader')
  const dots = host.querySelectorAll<SVGCircleElement>('.pin')
  const tags = host.querySelectorAll<HTMLButtonElement>('.tag.mechanical')
  let w = 0,
    h = 0,
    expanded = reduce ? 1 : 0,
    frame = 0
  let queued = 0,
    targetZoom = 1,
    intro = !reduce,
    previous = 0
  const screenPoint = new T.Vector3()
  function render() {
    if (!w || !h) return
    renderer.render(scene, camera)
    pins.slice(0, 4).forEach(({ idx, p, x, y }, i) => {
      const v = parts[idx].g.localToWorld(screenPoint.set(p[0], p[1], p[2])).project(camera)
      const u = ((v.x + 1) * w) / 2,
        t = ((1 - v.y) * h) / 2
      const compact = w < 550
      // Move the card and its leader in the same frame as the mesh. Keep labels in separate lanes.
      const offsetX = T.MathUtils.clamp((u / w - [0.26, 0.39, 0.49, 0.7][i]) * 0.28, -0.04, 0.04)
      const offsetY = T.MathUtils.clamp((t / h - [0.52, 0.68, 0.46, 0.54][i]) * 0.12, -0.025, 0.025)
      const endX =
          (compact
            ? [0.23, 0.17, 0.72, 0.49][i] + offsetX * 0.22
            : x / 100 + offsetX * (w < 730 ? 0.45 : 1)) * w,
        endY = ((compact ? (i % 2 === 0 ? 0.235 : 0.76) : y / 100) + offsetY) * h
      const bend = endY + (t - endY) * 0.41
      lines[i].setAttribute('d', `M${u},${t} L${endX},${bend} V${endY}`)
      dots[i].setAttribute('cx', String(u))
      dots[i].setAttribute('cy', String(t))
      rings[i].setAttribute('cx', String(u))
      rings[i].setAttribute('cy', String(t))
      // Retain subpixel motion during orbit. Settle on the device pixel grid at rest.
      const moving = frame !== 0 || queued !== 0
      const tx = moving ? endX : Math.round(endX)
      const ty = moving ? endY : Math.round(endY)
      tags[i].style.transform = `translate3d(${tx}px,${ty}px,0) translate(-50%,-50%)`
    })
  }
  function schedule() {
    if (!queued) queued = requestAnimationFrame(tick)
  }
  function tick(time: number) {
    const dt = Math.min(60, Math.max(1, time - previous))
    previous = time
    controls.dampingFactor = 1 - Math.exp(-dt / 115)
    const drifting = controls.update()
    const delta = targetZoom - camera.zoom
    if (delta) {
      camera.zoom =
        reduce || Math.abs(delta) < 0.0008 ? targetZoom : camera.zoom + delta * (1 - Math.exp(-dt / 85))
      camera.updateProjectionMatrix()
    }
    queued = 0
    if (drifting || camera.zoom !== targetZoom) schedule()
    if (!frame) render()
  }
  function home() {
    intro = false
    camera.position.set(-8, 5.3, 12.6)
    targetZoom = camera.zoom = 1
    controls.target.set(-0.14, 0, 0)
    controls.update()
    camera.updateProjectionMatrix()
    render()
  }
  function zoom(amt: number) {
    targetZoom = T.MathUtils.clamp(targetZoom * amt, 0.55, 2.4)
    schedule()
  }
  function explode(target: number, entry = false) {
    cancelAnimationFrame(frame)
    const start = performance.now(),
      from = expanded
    function step(time: number) {
      const t = reduce ? 1 : T.MathUtils.clamp((time - start) / (entry ? 1670 : 720), 0, 1)
      const u = t * t * t * (10 + t * (6 * t - 15))
      if (intro && entry) {
        const drift = (1 - t) ** 3
        camera.position.set(-8 - 6 * drift, 5.3 + 2.4 * drift, 12.6 - 5.8 * drift)
        controls.update()
      }
      expanded = from + (target - from) * u
      position(expanded)
      renderer.shadowMap.needsUpdate = true
      frame = t < 1 ? requestAnimationFrame(step) : 0
      render()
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
  position(expanded)
  resize()
  home()
  intro = !reduce
  explode(1, true)
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  controls.addEventListener('change', schedule)
  controls.addEventListener('start', () => {
    intro = false
    schedule()
  })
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
    let target = hit?.object.parent
    while (target && target.parent !== root) target = target.parent
    if (target) onPick(target.name)
  }
  return {
    home,
    zoom,
    explode,
    dispose() {
      cancelAnimationFrame(frame)
      cancelAnimationFrame(queued)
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

function Tag({ name, warning }: { name: string; warning?: Signal }) {
  return (
    <span className="tagText">
      <span>{name}</span>
      {warning && (
        <strong>
          <TriangleAlert size={12} />
          {warning.short}
        </strong>
      )}
    </span>
  )
}

export default function Model({
  data,
  productId,
  parts,
  select,
  fallback,
}: {
  data: Atlas
  productId: string
  parts: AssemblyPart[]
  select: (p: AssemblyPart) => void
  fallback: () => void
}) {
  const tags = pins.slice(0, 4).map((pin) => {
    const part = parts.find((p) => pin.match.test(p.name))
    return { pin, part, warning: part ? signal(data, part, productId) : undefined }
  })
  const box = parts.find((p) => /carton/i.test(p.name))
  const boxSignal = box && signal(data, box, productId)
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
            {tags.map(({ pin, part, warning }) => (
              <g
                className={'marker ' + (warning?.level || '')}
                key={pin.key}
                visibility={part ? 'visible' : 'hidden'}
              >
                <path className="leader" />
                <circle className="pinRing" r="10" />
                <circle className="pin" r="5" />
              </g>
            ))}
          </svg>
          {tags.map(({ pin, part, warning }) => (
            <button
              type="button"
              data-part={pin.key}
              className={'tag mechanical ' + (warning?.level || '')}
              key={pin.key}
              hidden={!part}
              title={warning?.why}
              onClick={() => pick(pin.key)}
            >
              <Tag name={pin.title} warning={warning} />
            </button>
          ))}
          {box && (
            <button
              className={'tag packing ' + (boxSignal?.level || '')}
              title={boxSignal?.why}
              onClick={() => select(box)}
            >
              <Carton />
              <Tag name="Shipping carton" warning={boxSignal} />
            </button>
          )}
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
