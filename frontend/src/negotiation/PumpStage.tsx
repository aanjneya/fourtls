import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { pump } from '../pump'

const markers = [
  { mesh: 0, xyz: [-0.05, 0.81, 0.56], label: 'Housing', risk: 'Single source', x: 0.18, y: 0.16 },
  { mesh: 2, xyz: [-0.04, -0.55, 0.59], label: 'Impeller', risk: 'Route unverified', x: 0.36, y: 0.87 },
  { mesh: 7, xyz: [0, -1.16, 0.85], label: 'Bracket', risk: 'Single source', x: 0.81, y: 0.8 },
]
function mount(node: HTMLDivElement) {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' })
  node.prepend(renderer.domElement)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.09
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6))
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-6, 6, 3, -3, 0.05, 110)
  const pm = new T.PMREMGenerator(renderer),
    room = new RoomEnvironment()
  const sky = pm.fromScene(room, 0.05)
  scene.environment = sky.texture
  scene.environmentIntensity = 1
  room.dispose()
  pm.dispose()
  const { root, position, parts } = pump()
  const paint: { m: T.MeshStandardMaterial; key: string }[] = []
  parts.forEach(({ g, key }) =>
    g.traverse((o) => {
      if (o instanceof T.Mesh && o.material instanceof T.MeshStandardMaterial) {
        const m = o.material.clone()
        o.material.dispose()
        o.material = m
        paint.push({ m, key })
      }
    }),
  )
  const key = new T.DirectionalLight('#fff5db', 2.45),
    rim = new T.DirectionalLight('#c8e8fd', 3.3)
  key.position.set(-5, 9, 3)
  rim.position.set(1, 4, -4)
  scene.add(root, key, rim, new T.HemisphereLight('#f0f8ff', '#b3c2d7', 0.7))
  const paths = node.querySelectorAll('path'),
    pins = node.querySelectorAll('circle')
  const labels = node.querySelectorAll<HTMLElement>('.wn-pin')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  let w = 0,
    h = 0,
    frame = 0,
    risk = 0,
    target = 0,
    turn = 0,
    start = 0,
    prev = 0,
    yaw = 0
  let drag: { x: number; yaw: number } | null = null
  const projected = new T.Vector3()
  function paintScene(t: number) {
    frame = 0
    if (!w || !h) return
    if (!start) start = t
    const dt = Math.min(60, t - prev)
    prev = t
    const u = reduced ? 1 : 1 - Math.pow(1 - Math.min(1, (t - start) / 1750), 3)
    const ease = reduced ? 1 : 1 - Math.exp(-dt / 170)
    turn += (yaw - turn) * ease
    risk += (target - risk) * ease
    position(0.22 + u * 0.36 + risk * 0.42)
    root.rotation.y = (1 - u) * 0.7 + turn + 0.13 * risk
    root.rotation.z = -0.055
    for (const { m, key } of paint) {
      m.emissive.set(key === 'impeller' ? '#ff8b16' : '#ff2a19')
      m.emissiveIntensity =
        key === 'impeller' ? 0.42 : key === 'housing' || key === 'bracket' ? risk * 0.42 : 0
    }
    renderer.render(scene, camera)
    markers.forEach((m, j) => {
      const v = parts[m.mesh].g.localToWorld(projected.set(m.xyz[0], m.xyz[1], m.xyz[2])).project(camera)
      const x = ((v.x + 1) * w) / 2,
        y = ((1 - v.y) * h) / 2
      const endX = T.MathUtils.clamp(w * m.x + (x - w * m.x) * 0.18, 62, w - 62)
      const endY = h * m.y
      paths[j].setAttribute(
        'd',
        'M' + x + ',' + y + ' L' + endX + ',' + (y + (endY - y) * 0.57) + ' V' + endY,
      )
      pins[j].setAttribute('cx', String(x))
      pins[j].setAttribute('cy', String(y))
      labels[j].style.transform = 'translate3d(' + endX + 'px,' + endY + 'px,0) translate(-50%,-50%)'
    })
    if (u < 1 || Math.abs(target - risk) > 0.001 || Math.abs(turn - yaw) > 0.001) queue()
  }
  function queue() {
    if (!frame) frame = requestAnimationFrame(paintScene)
  }
  const canvas = renderer.domElement
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    drag = { x: e.clientX, yaw }
  }
  canvas.onpointermove = (e) => {
    if (drag) {
      yaw = drag.yaw + (e.clientX - drag.x) * 0.007
      queue()
    }
  }
  canvas.onpointerup = canvas.onlostpointercapture = () => {
    drag = null
  }
  const ro = new ResizeObserver(() => {
    w = node.clientWidth
    h = node.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h, false)
    const half = Math.max(2.98, (5.25 * h) / w)
    camera.left = (-half * w) / h
    camera.right = (half * w) / h
    camera.top = half
    camera.bottom = -half
    camera.position.set(-8, 5.3, 12.6)
    camera.lookAt(-0.15, 0, 0)
    camera.updateProjectionMatrix()
    queue()
  })
  ro.observe(node)
  return {
    set: (out: boolean) => {
      target = Number(out)
      yaw = 0
      queue()
    },
    dispose() {
      ro.disconnect()
      cancelAnimationFrame(frame)
      root.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose()
          o.material.dispose()
        }
      })
      sky.dispose()
      renderer.dispose()
      canvas.remove()
    },
  }
}

export default function PumpStage({ out, verifiedLabels }: { out: boolean; verifiedLabels: boolean }) {
  const ref = useRef<HTMLDivElement>(null),
    view = useRef<ReturnType<typeof mount> | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!ref.current) return
    try {
      view.current = mount(ref.current)
    } catch {
      setFailed(true)
    }
    return () => view.current?.dispose()
  }, [])
  useEffect(() => view.current?.set(out), [out])
  if (failed)
    return <div className="wn-fallback">3D unavailable · See the affected parts in the analysis.</div>
  return (
    <div
      ref={ref}
      className={'wn-pump ' + (out ? 'out' : '')}
      role="img"
      aria-label="Exploded pump schematic. Drag to turn it."
    >
      <svg>
        {markers.map((m, i) => (
          <g key={m.label} className={'wn-anchor a' + i}>
            <path />
            <circle r="4" />
          </g>
        ))}
      </svg>
      {markers.map((m, i) => (
        <div key={m.label} className={'wn-pin a' + i}>
          {m.label}
          <b>{out ? (verifiedLabels ? m.risk : 'Check supplier') : i === 1 ? 'PPS GF40' : 'Aluminium'}</b>
        </div>
      ))}
    </div>
  )
}
