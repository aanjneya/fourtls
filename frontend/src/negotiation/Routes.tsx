import { Anchor, Factory, Building2, Ban } from 'lucide-react'
import type { Case, Evidence } from './strategy'

export function Routes({
  c,
  e,
  closed,
  toggle,
}: {
  c: Case
  e: Evidence
  closed: boolean
  toggle: () => void
}) {
  const a = c.routes.filter((r) => r.supplier === c.supplier).length
  const state = closed && e.shared
  return (
    <div className={'wn-paths ' + (state ? 'cut' : '')}>
      <svg viewBox="0 0 640 290" preserveAspectRatio="none" aria-hidden="true">
        {['M113 61 C250 61 197 145 320 145', 'M113 229 C250 229 197 145 320 145', 'M320 145 H536'].map(
          (d, j) => (
            <g key={j}>
              <path d={d} />
              <path className="wn-flow" d={d} />
            </g>
          ),
        )}
      </svg>
      <div className="wn-stop first">
        <Building2 />
        {e.primary}
        <small>{a} shipments</small>
      </div>
      <div className="wn-stop second">
        <Building2 />
        {e.other}
        <small>{c.routes.length - a} shipments</small>
      </div>
      <button
        className="wn-stop port"
        disabled={!e.shared}
        aria-pressed={!!state}
        onClick={toggle}
        aria-label="Toggle port outage"
      >
        {state ? <Ban /> : <Anchor />}
        <b>{e.port || 'Check origins'}</b>
        <small>{state ? 'Restore port' : e.shared ? 'Test closure' : 'Mixed records'}</small>
      </button>
      <div className="wn-stop final">
        <Factory />
        Hamburg<small>{state ? 'No observed path' : 'Plant'}</small>
      </div>
    </div>
  )
}
