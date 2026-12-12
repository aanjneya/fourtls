import React, { useEffect, useRef, useState } from 'react'
import { feature, mesh } from 'topojson-client'
import atlas from 'world-atlas/countries-110m.json'
import { Minus, Plus, Expand, Shrink, LocateFixed, Radio, MapPin, RotateCcw, Globe2, Factory } from 'lucide-react'
import { names, dong, pr } from './logic.mjs'

const RAD = Math.PI / 180,
  T = Math.PI * 2
const sin = Math.sin,
  cos = Math.cos,
  clip = (v, a, b) => Math.max(a, Math.min(v, b))
const vec = (lo, la) => [cos(la * RAD) * sin(lo * RAD), sin(la * RAD), cos(la * RAD) * cos(lo * RAD)]
const obj = { id: 'HAM', city: 'Hamburg', lon: 9.994, lat: 53.55 }
let points, heroPoints, contours
function land() {
  if (points) return
  const c = document.createElement('canvas'),
    w = (c.width = 2160),
    h = (c.height = 1080),
    g = c.getContext('2d', { willReadFrequently: true })
  g.beginPath()
  const polys = feature(atlas, atlas.objects.land).features
  for (const x of polys) {
    const polygons = x.geometry.type === 'MultiPolygon' ? x.geometry.coordinates : [x.geometry.coordinates]
    for (const polygon of polygons) {
      // Unwrap across the date line so edges never cut across the entire land mask.
      const rings = polygon.map((ring) => {
        let previous = ring[0][0]
        return ring.map(([lon, lat]) => {
          previous = lon + 360 * Math.round((previous - lon) / 360)
          return [previous, lat]
        })
      })
      const outline = rings[0].map(([lon]) => lon)
      const west = Math.min(...outline), east = Math.max(...outline)
      for (const shift of [-360, 0, 360]) {
        if (east + shift < -180 || west + shift > 180) continue
        for (const ring of rings) {
          ring.forEach(([lon, lat], i) => g[i ? 'lineTo' : 'moveTo']((lon + shift + 180) * 6, (90 - lat) * 6))
          const [startLon, startLat] = ring[0], [endLon] = ring.at(-1)
          if (Math.abs(endLon - startLon) > 180) {
            const pole = startLat < 0 ? h : 0
            g.lineTo((endLon + shift + 180) * 6, pole)
            g.lineTo((startLon + shift + 180) * 6, pole)
          }
          g.closePath()
        }
      }
    }
  }
  g.fill('evenodd')
  const pixels = g.getImageData(0, 0, w, h).data
  const landPoint = (lon, lat, dots) => {
    const x = Math.floor((180 + lon) * 6),
      y = Math.floor((90 - lat) * 6),
      n = 4 * (y * w + x) + 3
    if (pixels[n] > 88) {
      const coast = !pixels[n + 12] || !pixels[n - 12] || !pixels[n + w * 12] || !pixels[n - w * 12]
      dots.push(...vec(lon, lat), coast ? 1 : 0)
    }
  }
  let pts = []
  for (let j = 0, lat = -74; lat < 86; lat += 0.565, j++) {
    const step = 0.57 / cos(lat * RAD)
    for (let lon = -179.9 + step * (j % 2) * 0.5; lon < 180; lon += step) landPoint(lon, lat, pts)
  }
  points = new Float32Array(pts)
  // Sample the landing globe with an even spherical distribution rather than latitude rows.
  const evenDots = []
  const sampleCount = 128000
  const goldenAngle = 180 * (3 - Math.sqrt(5))
  for (let i = 0; i < sampleCount; i++) {
    const lon = (i * goldenAngle) % 360 - 180
    const lat = Math.asin(1 - 2 * (i + 0.5) / sampleCount) / RAD
    landPoint(lon, lat, evenDots)
  }
  heroPoints = new Float32Array(evenDots)
  contours = mesh(atlas, atlas.objects.countries)
    .coordinates.filter((r) => r.length > 3)
    .map((r) => r.map(([a, b]) => vec(a, b)))
}
function arc(from, to, lift, offset) {
  const a = vec(from.lon, from.lat),
    b = vec(to.lon, to.lat)
  const theta = Math.acos(
    clip(
      a.reduce((sum, v, i) => sum + v * b[i], 0),
      -1,
      1,
    ),
  )
  const normal = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  return Array.from({ length: 101 }, (_, i) => {
    let f = i / 100,
      p = sin((1 - f) * theta) / sin(theta),
      q = sin(f * theta) / sin(theta),
      e = sin(f * Math.PI)
    return a.map((v, k) => (p * v + q * b[k]) * (1 + lift * e) + offset * normal[k] * e)
  })
}
function makeLayer() {
  return document.createElement('canvas')
}
function focus(lon) {
  if (lon < -70) return -49
  if (lon < 30) return 28
  if (lon < 85) return 51
  return 68
}
export default function World({ data, selected, onSelect, stress, setStress, big, setBig, hero = false }) {
  const ref = useRef(null),
    canvas = useRef(null),
    labels = useRef({}),
    v = useRef({})
  const ui = useRef()
  ui.current = { selected, stress }
  const [grab, setGrab] = useState(false)
  const bodies = [obj, ...data.suppliers]
  useEffect(() => {
    let c = v.current
    const dest = focus(selected.lon)
    if (c.lon != null && c.focused !== selected.id) {
      c.target = c.lon + (((dest - c.lon + 540) % 360) - 180)
      c.tlat = 35
      c.focused = selected.id
    }
  }, [selected.id])
  useEffect(() => {
    land()
    const landDots = hero ? heroPoints : points
    const box = ref.current,
      el = canvas.current,
      ctx = el.getContext('2d'),
      earth = makeLayer(),
      g = earth.getContext('2d')
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    let c = v.current,
      dpr = 1,
      w,
      h,
      cache = '',
      raf = 0,
      alive = true,
      prev = 0
    Object.assign(c, {
      lon: focus(selected.lon) + (reduced ? 0 : 24),
      lat: hero ? 24 : reduced ? 35 : 26,
      target: focus(selected.lon),
      tlat: hero ? 24 : 35,
      z: reduced ? 1 : 0.86,
      tz: 1,
      focused: selected.id,
    })
    const lines = data.suppliers.map((s, i) => ({
      s,
      ...{
        path: arc(s, obj, [0.21, 0.23, 0.22, 0.33, 0.06, 0.17][i], [0.05, -0.13, 0.14, -0.11, 0.03, 0.105][i]),
      },
    }))
    const stars = Array.from({ length: 260 }, (_, i) => [
      Math.abs(sin(i * 3444.13)),
      Math.abs(sin(i * 10313.23)),
      (i % 8) * 0.04 + 0.04,
    ])
    function resize() {
      w = box.clientWidth
      h = box.clientHeight
      dpr = Math.max(1, Math.min(devicePixelRatio, 1.75))
      for (const a of [el, earth]) {
        a.width = w * dpr
        a.height = h * dpr
      }
      for (const a of [ctx, g]) a.setTransform(dpr, 0, 0, dpr, 0, 0)
      cache = ''
    }
    const obs = new ResizeObserver(resize)
    obs.observe(box)
    resize()
    function frame(t) {
      if (!alive) return
      raf = requestAnimationFrame(frame)
      if (t - prev < 24 || w < 10 || h < 10 || document.hidden) return
      const dt = Math.min(60, t - prev || 16)
      prev = t
      for (const [key, dest] of [
        ['lon', 'target'],
        ['lat', 'tlat'],
        ['z', 'tz'],
      ]) {
        c[key] += (c[dest] - c[key]) * (c.down || reduced ? 1 : 1 - Math.exp(-dt / 240))
        if (Math.abs(c[key] - c[dest]) < 0.001) c[key] = c[dest]
      }
      const x0 = w * (hero ? 0.52 : 0.494),
        y0 = h * (hero ? 0.51 : w < 550 ? 0.542 : 0.585),
        r = Math.min(w * (hero ? 0.46 : 0.502), h * (hero ? 0.46 : 0.663)) * c.z
      const a = c.lon * RAD,
        l = c.lat * RAD,
        sa = sin(a),
        ca = cos(a),
        sl = sin(l),
        cl = cos(l)
      const proj = ([x, y, z]) => {
        let k = sa * x + ca * z
        return [x0 + r * (ca * x - sa * z), y0 - r * (cl * y - sl * k), sl * y + cl * k]
      }
      const key = [w, h, c.lon.toFixed(2), c.lat.toFixed(2), r.toFixed(1)].join()
      const circle = (a, x, y, r, color) => {
        a.fillStyle = color
        a.beginPath()
        a.arc(x, y, r, 0, T)
        a.fill()
      }
      if (key !== cache) {
        cache = key
        g.fillStyle = '#070f21'
        g.fillRect(0, 0, w, h)
        let fog = g.createRadialGradient(x0, y0, r * 0.5, x0, y0, r * 1.52)
        fog.addColorStop(0, '#1c478b')
        fog.addColorStop(0.58, '#112b52')
        fog.addColorStop(1, '#070d1d')
        g.fillStyle = fog
        g.fillRect(0, 0, w, h)
        for (const [x, y, i] of stars) {
          g.globalAlpha = i
          g.fillStyle = '#91aff0'
          g.fillRect(x * w, y * h, 1, 1)
        }
        g.globalAlpha = 1
        g.strokeStyle = '#749dff25'
        g.lineWidth = 0.6
        for (let i = 1; i <= 5; i++) {
          g.beginPath()
          g.arc(x0, y0, r * (1 + 0.083 * i), 0, T)
          g.stroke()
        }
        g.setLineDash([1, 9])
        g.lineWidth = 2
        g.strokeStyle = '#9fb5fa37'
        g.beginPath()
        g.arc(x0, y0, r * 1.045, 0, T)
        g.stroke()
        g.setLineDash([])
        const atm = g.createRadialGradient(x0, y0, r * 0.93, x0, y0, r * 1.11)
        atm.addColorStop(0, '#386ced00')
        atm.addColorStop(0.3, '#4078fa69')
        atm.addColorStop(0.39, '#71c6ff8c')
        atm.addColorStop(0.5, '#476fff25')
        atm.addColorStop(1, '#2766dc00')
        circle(g, x0, y0, r * 1.11, atm)
        let ocean = g.createRadialGradient(x0 - r * 0.28, y0 - r * 0.38, 0, x0, y0, r)
        ocean.addColorStop(0, '#244783')
        ocean.addColorStop(0.48, '#182f61')
        ocean.addColorStop(0.93, '#0e2144')
        ocean.addColorStop(1, '#244780')
        circle(g, x0, y0, r, ocean)
        g.lineWidth = 0.6
        g.strokeStyle = '#8cc6ffba'
        g.stroke()
        function stroke(nodes) {
          let vis = false
          for (const pt of nodes) {
            let [x, y, z] = proj(pt)
            if (z <= 0) {
              vis = false
              continue
            }
            g[vis ? 'lineTo' : 'moveTo'](x, y)
            vis = true
          }
        }
        if (!hero) {
          g.strokeStyle = '#a1ccff25'
          g.lineWidth = 0.58
          g.beginPath()
          for (let lon = -180; lon < 180; lon += 15)
            stroke(Array.from({ length: 121 }, (_, i) => vec(lon, -90 + 1.5 * i)))
          for (let lat = -75; lat <= 75; lat += 15) stroke(Array.from({ length: 241 }, (_, i) => vec(i * 1.5, lat)))
          g.stroke()
          g.strokeStyle = '#82b1fd4f'
          g.lineWidth = 0.57
          g.beginPath()
          for (const segment of contours) stroke(segment)
          g.stroke()
        }
        const size = clip(r * (hero ? 0.0045 : 0.0056), 1.1, 3.8)
        g.fillStyle = '#92beff'
        for (let i = 0; i < landDots.length; i += 4) {
          let X = landDots[i],
            Y = landDots[i + 1],
            Z = landDots[i + 2],
            z0 = sa * X + ca * Z,
            z = sl * Y + cl * z0
          if (z <= 0.008) continue
          let x = ca * X - sa * Z,
            y = cl * Y - sl * z0,
            s = size * (0.6 + 0.4 * z)
          g.globalAlpha = clip(0.27 + z * 0.48 + y * 0.28 - x * 0.1 + landDots[i + 3] * 0.26, 0.09, 1)
          g.fillRect(x0 + r * x - s * 0.5, y0 - r * y - s * 0.5, s, s)
        }
        g.globalAlpha = 1
        const shade = g.createLinearGradient(0, 0, 0, h)
        shade.addColorStop(0, '#010a1b29')
        shade.addColorStop(0.44, '#03112200')
        shade.addColorStop(1, '#010617a1')
        g.fillStyle = shade
        g.fillRect(0, 0, w, h)
      }
      if (hero) ctx.filter = 'grayscale(1)'
      ctx.drawImage(earth, 0, 0, w, h)
      if (hero) ctx.filter = 'none'
      const { selected: sel, stress: mode } = ui.current
      const hot = (s) =>
        mode === 'yantian' ? s.ports?.CNYTN : mode !== 'normal' ? s.id === mode : s.id === sel.id
      const orange = mode === 'normal' ? '#ffb170' : '#ff845f'
      for (let j = 0; j < lines.length; j++) {
        const { s, path } = lines[j],
          p = path.map(proj),
          isHot = hot(s)
        const col = isHot ? orange : hero ? '#c8c8c8' : '#94e2ff'
        ctx.lineWidth = isHot ? 2.05 : 1.04
        ctx.strokeStyle = isHot ? col : hero ? '#c8c8c8bc' : '#9bd8ffbc'
        ctx.beginPath()
        let drawing = false
        for (let i = 0; i < p.length; i++) {
          let [x, y, z] = p[i],
            show = z > 0 || Math.hypot(x - x0, y - y0) > r
          if (show) ctx[drawing ? 'lineTo' : 'moveTo'](x, y)
          drawing = show
        }
        ctx.shadowColor = col
        ctx.shadowBlur = isHot ? 11 : 5
        if (isHot && mode !== 'normal') ctx.setLineDash([5, 6])
        ctx.stroke()
        ctx.shadowBlur = 0
        ctx.setLineDash([])
        if (isHot && mode !== 'normal') continue
        for (let n = 0; n < 2; n++) {
          let f = (((reduced ? 0 : t / 4700) + n * 0.5 + j * 0.17) % 1) * 99
          for (let k = 0; k < 11; k++) {
            let i = f - k * 0.6
            if (i < 0) break
            const m = Math.floor(i),
              lo = p[m],
              hi = p[m + 1],
              a = i - m
            const x = lo[0] + a * (hi[0] - lo[0]),
              y = lo[1] + a * (hi[1] - lo[1])
            if (lo[2] < 0 && Math.hypot(x - x0, y - y0) < r) continue
            if (k === 0) {
              ctx.shadowColor = col
              ctx.shadowBlur = 10
            }
            ctx.globalAlpha = 1 - k / 11
            circle(ctx, x, y, k === 0 ? (isHot ? 2.8 : 1.85) : 1.1, k === 0 ? '#fff' : col)
            ctx.shadowBlur = 0
          }
          ctx.globalAlpha = 1
        }
      }
      const deltaLabel = {
        HAM: [-78, 40],
        'SUP-0028': [50, -30],
        'SUP-0010': [6, -38],
        'SUP-0011': [0, 30],
        'SUP-0018': [16, 39],
        'SUP-0019': [54, 26],
        'SUP-0029': [-60, 49],
      }
      let entries = []
      for (const s of bodies) {
        const tag = labels.current[s.id]
        if (!tag) continue
        const [x, y, z] = proj(vec(s.lon, s.lat)),
          isHot = hot(s),
          host = s.id === 'HAM'
        const show = z > -0.04 && x > -3 && x < w + 3 && y > 5 && y < h - 15
        if (!show) {
          tag.style.visibility = 'hidden'
          tag.easeOffset = null
          continue
        }
        const color = hero ? (host ? '#f5f5f5' : '#bdbdbd') : host ? '#efffff' : isHot ? orange : '#91e7ff'
        let [dx, dy] = deltaLabel[s.id] || [0, 26]
        const W = tag.offsetWidth,
          H = tag.offsetHeight
        if (w < 540) {
          dx *= 0.63
          dy *= 0.82
        }
        let destX = clip(x + dx - W / 2, 10, w - W - 10),
          destY = clip(y + dy - H / 2, 14, h - H - 67)
        if (destX + W > w - 69 && destY < 148) destX = w - W - 69
        if (destX < 151 && destY < 62) destY = 65
        entries.push({ tag, W, H, x, y, l: destX, t: destY, baseY: destY, color, isHot, host })
      }
      entries.sort((a, b) => Number(!!b.host || !!b.isHot) - Number(!!a.host || !!a.isHot))
      let placed = []
      for (const e of entries) {
        let { tag, W, H, x, y, color, isHot, host } = e
        let possibilities = [0, -32, 32, 64, -64, 96, -96]
        for (const off of possibilities) {
          let t = e.t + off
          if (
            t >= 5 &&
            t + H < h - 54 &&
            !placed.some((q) => e.l < q.l + q.W + 5 && e.l + W > q.l - 5 && t < q.t + q.H + 4 && t + H > q.t - 4)
          ) {
            e.t = t
            break
          }
        }
        placed.push({ ...e })
        // Ease only the collision offset. The geographic anchor stays on the projected point.
        const previous = tag.easeOffset ?? e.t - e.baseY
        const target = e.t - e.baseY
        tag.easeOffset = previous + (target - previous) * (reduced ? 1 : 1 - Math.exp(-dt / 92))
        e.t = e.baseY + tag.easeOffset
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(clip(x, e.l + 6, e.l + W - 6), e.t + H / 2)
        ctx.strokeStyle = color + 'ad'
        ctx.lineWidth = 1
        ctx.stroke()
        const pulse = ((reduced ? 650 : t) % 2100) / 2100
        ctx.strokeStyle = color
        ctx.globalAlpha = (1 - pulse) * 0.55
        ctx.beginPath()
        ctx.arc(x, y, 6 + pulse * (isHot ? 21 : 10), 0, T)
        ctx.stroke()
        ctx.globalAlpha = 1
        ctx.shadowColor = color
        ctx.shadowBlur = 12
        circle(ctx, x, y, host || isHot ? 6.6 : 4, color)
        ctx.shadowBlur = 0
        circle(ctx, x, y, host || isHot ? 3.5 : 2, hero ? '#1b1b1b' : '#0e1a31')
        circle(ctx, x, y, host || isHot ? 2 : 1.3, '#fff')
        tag.style.transform = 'translate3d(' + e.l.toFixed(1) + 'px,' + e.t.toFixed(1) + 'px,0)'
        tag.style.visibility = 'visible'
      }
    }
    raf = requestAnimationFrame(frame)
    return () => {
      alive = false
      cancelAnimationFrame(raf)
      obs.disconnect()
    }
  }, [data.id, hero])
  function reset() {
    const c = v.current
    c.target = focus(selected.lon)
    c.tlat = 35
    c.tz = 1
  }
  function zoom(dir) {
    const c = v.current
    c.tz = clip(c.tz + 0.16 * dir, 0.58, 1.65)
  }
  return (
    <div
      ref={ref}
      className={'globe ' + (big ? 'worldBig' : '')}
      aria-label="Interactive map of supplier locations"
    >
      <canvas
        ref={canvas}
        style={{ cursor: grab ? 'grabbing' : 'grab' }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          Object.assign(v.current, {
            down: true,
            x: e.clientX,
            y: e.clientY,
            start: v.current.lon,
            startLat: v.current.lat,
          })
          setGrab(true)
        }}
        onPointerMove={(e) => {
          const c = v.current
          if (!c.down) return
          c.target = c.start - (e.clientX - c.x) * 0.24
          c.tlat = clip(c.startLat + (e.clientY - c.y) * 0.18, -35, 78)
        }}
        onPointerUp={() => {
          v.current.down = false
          setGrab(false)
        }}
        onPointerCancel={() => {
          v.current.down = false
          setGrab(false)
        }}
      />
      {bodies.map((s) =>
        s.id === 'HAM' ? (
          <span key="HAM" className="tag hub" ref={(el) => (labels.current.HAM = el)}>
            <Factory size={13} /> Hamburg
          </span>
        ) : (
          <button
            key={s.id}
            className={
              'tag ' +
              ((stress === 'yantian' && s.ports.CNYTN) || stress === s.id
                ? 'critical'
                : s.id === selected.id
                  ? 'chosen'
                  : '')
            }
            ref={(el) => (labels.current[s.id] = el)}
            onClick={() => onSelect(s.id)}
          >
            {names[s.id]}
            {s.id === selected.id && stress === 'normal' && s.revisions.length > 0 ? (
              <b>+{Math.max(...s.revisions.map((r) => r.days))}d</b>
            ) : null}
          </button>
        ),
      )}
      <div className="mapLabel">
        <i />
        <span>{stress === 'normal' ? 'Supply twin' : 'Stress test'}</span>
      </div>
      <div className="mapbuttons">
        <button title={big ? 'Collapse globe' : 'Expand globe'} onClick={() => setBig(!big)}>
          {big ? <Shrink /> : <Expand />}
        </button>
        <span />
        <button title="Zoom in" onClick={() => zoom(1)}>
          <Plus />
        </button>
        <button title="Zoom out" onClick={() => zoom(-1)}>
          <Minus />
        </button>
        <button title="Recenter" onClick={reset}>
          <LocateFixed />
        </button>
      </div>
      <div className="mapFoot">
        <div className="stressButtons">
          <button onClick={() => setStress('normal')} className={stress === 'normal' ? 'active' : ''}>
            <Globe2 size={15} />
            Network
          </button>
          <button
            className={stress === 'yantian' ? 'active' : ''}
            onClick={() => setStress(stress === 'yantian' ? 'normal' : 'yantian')}
            data-tour="stress"
          >
            <Radio size={15} />
            Yantian outage
          </button>
        </div>
        <div className="mono drag">
          <span className="routeKey" />
          {stress === 'normal' ? 'Schematic routes' : 'Scenario'}
        </div>
      </div>
    </div>
  )
}
