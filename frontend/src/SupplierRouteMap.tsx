import { useId, useState } from 'react'
import { Factory } from 'lucide-react'
import { feature } from 'topojson-client'
import type { Topology, GeometryCollection } from 'topojson-specification'
import land from 'world-atlas/land-110m.json'
import './supplier-map.css'

type MapLocation = { id: string; name: string; lon: number; lat: number }
type MapRoute = {
  v: { id: string; name: string; caption: string; urgent: boolean }
  origins: [MapLocation, ...MapLocation[]]
}

// Natural Earth land outlines. Both ends of every route are from customer reference records.
const topology = land as unknown as Topology<{ land: GeometryCollection }>
const geometry = feature(topology, topology.objects.land).features[0].geometry
const project = (lon: number, lat: number) => [(lon + 154) / 3.18, (92 - lat) / 1.27]
const point = (p: MapLocation) => project(p.lon, p.lat)
const continents =
  geometry.type === 'MultiPolygon'
    ? geometry.coordinates
        .flatMap((poly) =>
          poly.map(
            (ring) =>
              ring
                .map(
                  ([lon, lat], i) =>
                    (i ? 'L' : 'M') +
                    project(lon, lat)
                      .map((x) => x.toFixed(2))
                      .join(' '),
                )
                .join('') + 'Z',
          ),
        )
        .join('')
    : ''
export function SupplierRouteMap({
  site,
  routes,
  selected,
  onPlant,
  onSupplier,
}: {
  site: MapLocation
  routes: MapRoute[]
  selected?: string
  onPlant: () => void
  onSupplier: (id: string) => void
}) {
  const patternId = useId()
  const [focused, focus] = useState('')
  const [x, y] = point(site)
  return (
    <div className="mapArea">
      <svg className="cartography" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <pattern id={patternId} width=".6" height="1.56" patternUnits="userSpaceOnUse">
            <ellipse cx=".27" cy=".75" rx=".15" ry=".39" fill="#69968b" opacity=".62" />
          </pattern>
        </defs>
        <path d={continents} fill="#dfebe5" fillRule="evenodd" />
        <path d={continents} fill={`url(#${patternId})`} fillRule="evenodd" />
        {routes.flatMap(({ v, origins }, idx) =>
          origins.map((l) => {
            const [sx, sy] = point(l)
            const line =
              'M' +
              sx +
              ' ' +
              sy +
              ' Q' +
              (sx + x) / 2 +
              ' ' +
              Math.max(-10, Math.min(sy, y) - Math.abs(sx - x) * 0.67 - 6 + idx * 1.6) +
              ' ' +
              x +
              ' ' +
              y
            return (
              <g
                key={v.id + l.id}
                className={'flight ' + (v.urgent ? 'urgent' : '')}
                opacity={focused && focused !== v.id ? 0.12 : 1}
              >
                <path d={line} className="routeLine" />
                <path d={line} className="traveler" style={{ animationDelay: -idx * 1.1 + 's' }} />
                <ellipse cx={sx} cy={sy} rx=".61" ry="1.52" />
              </g>
            )
          }),
        )}
      </svg>
      <button
        className="plantPoint"
        style={{ left: x + '%', top: y + '%' }}
        onClick={() => onPlant()}
      >
        <Factory size={14} />
        <span>{site.name.replace('Acme Plant ', '')} · Acme</span>
      </button>
      {routes.map(({ v, origins: [origin] }, idx) => {
        const [sx, sy] = point(origin)
        const shared = routes.filter((r) => r.origins[0].id === origin.id)
        const lane = shared.findIndex((r) => r.v === v)
        const left = Math.max(
          12,
          Math.min(88, sx + (lane > 0 ? -7 : origin.lon > 120 ? -1 : origin.lon < 0 ? -2 : 3)),
        )
        const top =
          origin.lon < 0
            ? 61
            : origin.lat > 49
              ? 11
              : origin.lon > 120
                ? 26
                : lane > 0
                  ? 87
                  : origin.lon > 100
                    ? 64
                    : 74
        return (
          <div
            key={v.id}
            className={'mapNode ' + (v.urgent ? 'urgent' : '')}
            style={{ animationDelay: idx * 0.09 + 's', opacity: focused && focused !== v.id ? 0.65 : 1 }}
          >
            <svg width="100%" height="100%" aria-hidden="true">
              <line x1={sx + '%'} x2={left + '%'} y1={sy + '%'} y2={top + '%'} />
            </svg>
            <button
              style={{ left: left + '%', top: top + '%' }}
              aria-pressed={selected === undefined ? undefined : selected === v.id}
              onMouseEnter={() => focus(v.id)}
              onMouseLeave={() => focus('')}
              onFocus={() => focus(v.id)}
              onBlur={() => focus('')}
              onClick={() => onSupplier(v.id)}
            >
              <b>{v.name}</b>
              <small>
                {v.caption || origin.id}
              </small>
            </button>
          </div>
        )
      })}
    </div>
  )
}
