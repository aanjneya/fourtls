import React, { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { imp, partName } from './logic.mjs'
function makeComponent(mid) {
  const root = new THREE.Group()
  const mat = (color, metalness = 0.7, roughness = 0.29) =>
    new THREE.MeshStandardMaterial({ color, metalness, roughness })
  const silver = mat('#b4c3df', 0.72, 0.31),
    titanium = mat('#657a9d'),
    black = mat('#25365a', 0.6, 0.24),
    cobalt = mat('#395af8', 0.36, 0.18),
    gold = mat('#f9b250', 0.88, 0.32)
  function add(geo, m, x = 0, y = 0, z = 0) {
    const piece = new THREE.Mesh(geo, m)
    piece.position.set(x, y, z)
    root.add(piece)
    return piece
  }
  function ring(r, t, y, m) {
    add(new THREE.TorusGeometry(r, t, 12, 100), m, 0, y, 0).rotation.x = Math.PI / 2
  }
  function drum(rad, h, y, m) {
    add(new THREE.CylinderGeometry(rad, rad, h, 96), m, 0, y, 0)
  }
  if (mid === imp || mid.endsWith('007')) {
    drum(1.34, 0.1, -0.28, black)
    drum(1.39, 0.12, -0.17, titanium)
    drum(1.35, 0.04, -0.093, silver)
    ring(1.36, 0.028, -0.08, silver)
    ring(1.34, 0.026, -0.26, cobalt)
    ring(1.12, 0.025, -0.345, titanium)
    for (let i = 0; i < 11; i++) {
      let obj = new THREE.Shape()
      obj.moveTo(0.27, -0.06)
      obj.bezierCurveTo(0.8, 0.22, 1.1, 0.08, 1.325, -0.34)
      obj.lineTo(1.265, -0.376)
      obj.bezierCurveTo(0.89, -0.04, 0.81, -0.02, 0.31, -0.18)
      obj.closePath()
      const blade = new THREE.ExtrudeGeometry(obj, {
        depth: 0.47,
        steps: 2,
        bevelSegments: 4,
        bevelSize: 0.022,
        bevelThickness: 0.025,
        curveSegments: 26,
      })
      const attr = blade.attributes.position
      for (let n = 0; n < attr.count; n++) {
        const radius = Math.hypot(attr.getX(n), attr.getY(n))
        attr.setZ(n, attr.getZ(n) * (0.57 + Math.pow(1.37 - radius, 2) * 0.7))
      }
      blade.rotateX(-Math.PI / 2)
      blade.computeVertexNormals()
      const m = add(blade, mid === imp ? silver : titanium, 0, -0.077)
      m.rotation.y = (i * Math.PI * 2) / 11
    }
    add(new THREE.CylinderGeometry(0.31, 0.53, 0.52, 96), silver, 0, 0.19)
    drum(0.324, 0.11, 0.47, titanium)
    ring(0.316, 0.023, 0.523, silver)
    drum(0.23, 0.045, 0.53, black)
    ring(0.213, 0.022, 0.56, cobalt)
    drum(0.135, 0.02, 0.568, titanium)
    add(new THREE.CylinderGeometry(0.077, 0.077, 0.025, 6), black, 0, 0.58)
  } else {
    add(new RoundedBoxGeometry(2.35, 0.16, 1.8, 3, 0.065), black)
    add(new RoundedBoxGeometry(2.27, 0.1, 1.73, 3, 0.038), cobalt, 0, 0.095)
    for (let i = 0; i < 19; i++) {
      for (let side of [-1, 1])
        add(new THREE.BoxGeometry(0.061, 0.035, 0.18), gold, (i - 9) * 0.113, 0.145, 0.765 * side)
    }
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 4; i++) {
        const m = add(
          new RoundedBoxGeometry(0.45, 0.11, 0.32, 2, 0.02),
          j === 1 ? titanium : black,
          (i - 1.5) * 0.51,
          0.19,
          (j - 1) * 0.43,
        )
      }
    add(new RoundedBoxGeometry(0.8, 0.15, 0.8, 4, 0.07), silver, 0, 0.29)
    add(new RoundedBoxGeometry(0.69, 0.06, 0.69, 4, 0.055), titanium, 0, 0.37)
  }
  return root
}
export default function Part({ mid }) {
  const host = useRef()
  useEffect(() => {
    let div = host.current,
      r
    try {
      r = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' })
    } catch {
      return
    }
    const scene = new THREE.Scene(),
      camera = new THREE.PerspectiveCamera(29, 1, 0.1, 100)
    camera.position.set(1.6, 3.8, 5.25)
    camera.lookAt(0, 0, 0)
    const pmrem = new THREE.PMREMGenerator(r),
      room = new RoomEnvironment()
    const environment = pmrem.fromScene(room, 0.05)
    scene.environment = environment.texture
    scene.environmentIntensity = 0.94
    const comp = makeComponent(mid)
    comp.rotation.x = 0.22
    comp.rotation.z = -0.29
    scene.add(comp)
    for (let [x, y, z, lum, col] of [
      [4, 6, 3, 2.4, 0xffffff],
      [-3, 1, -2, 4.7, 0x829aff],
      [0, 2, 6, 1.5, 0xd4e7ff],
    ]) {
      const l = new THREE.DirectionalLight(col, lum)
      l.position.set(x, y, z)
      scene.add(l)
    }
    r.toneMapping = THREE.ACESFilmicToneMapping
    r.toneMappingExposure = 0.89
    r.setPixelRatio(Math.min(2, devicePixelRatio))
    div.appendChild(r.domElement)
    div.classList.add('ready')
    const resize = () => {
      let w = div.clientWidth,
        h = div.clientHeight
      r.setSize(w, h)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    const obs = new ResizeObserver(resize)
    obs.observe(div)
    resize()
    let id,
      prev = 0,
      grab = false,
      startX = 0,
      turn = 0
    const move = (e) => {
      if (grab) {
        comp.rotation.y = turn + (e.clientX - startX) * 0.013
      }
    }
    div.onpointerdown = (e) => {
      grab = true
      startX = e.clientX
      turn = comp.rotation.y
      div.setPointerCapture(e.pointerId)
    }
    div.onpointerup = div.onpointercancel = () => (grab = false)
    div.onpointermove = move
    const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches
    const animate = (t) => {
      id = requestAnimationFrame(animate)
      if (t - prev < 29 || document.hidden) return
      if (!grab && !quiet) {
        comp.rotation.y += Math.min(50, t - prev) * 0.00026
        comp.rotation.x = 0.2 + 0.09 * Math.sin(t * 0.00065)
      }
      prev = t
      r.render(scene, camera)
    }
    id = requestAnimationFrame(animate)
    return () => {
      cancelAnimationFrame(id)
      obs.disconnect()
      comp.traverse((m) => {
        m.geometry?.dispose()
        m.material?.dispose()
      })
      room.dispose()
      pmrem.dispose()
      environment.dispose()
      r.dispose()
      r.domElement.remove()
      div.classList.remove('ready')
    }
  }, [mid])
  return (
    <div className="partObj" ref={host} title="Illustrative geometry · drag to turn">
      <svg width="155" height="155" viewBox="-80 -80 160 160" fill="none" stroke="#cfddff" strokeWidth="1.5">
        <circle r="69" />
        <circle r="65" />
        <circle r="18" />
        <circle r="9" />
        {Array.from({ length: 11 }, (_, i) => (
          <path key={i} d="M17 0Q41 -3 56 33Q31 10 14 10Z" transform={'rotate(' + (i * 360) / 11 + ')'} />
        ))}
      </svg>
    </div>
  )
}
