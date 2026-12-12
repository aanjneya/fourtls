import { useState } from 'react'
import { Building2, ChevronRight, MapPin, Search, Users, ArrowRight, Network } from 'lucide-react'
import type { Employee, SupplierProfile } from '../../API_CONTRACT'
import {
  active,
  clean,
  day,
  label,
  match,
  num,
  partView,
  type Atlas,
  type AssemblyPart,
  type Open,
} from './data'
import { Evidence, Finding } from './Workspace'
import { SupplierRouteMap } from './SupplierRouteMap'
import './network.css'

type Props = { data: Atlas; open: Open }
const initials = (s: string) =>
  s
    .replace(/^Dr\. /, '')
    .split(' ')
    .map((t) => t[0])
    .slice(0, 2)
    .join('')
const person = (name: string) => ({ kind: 'person' as const, id: name })
const vendor = (id: string) => ({ kind: 'vendor' as const, id })
const ordersFor = (data: Atlas) => data.parts.flatMap((p) => p.orders)
function EmployeeLink({ employee: e, open }: { employee: Employee; open: Open }) {
  return (
    <button className="listing" onClick={() => open(person(e.name))}>
      <span className="monogram">{initials(e.name)}</span>
      <span className="grow">
        <b>{e.name}</b>
        <small>{e.role}</small>
      </span>
      <ChevronRight size={15} />
    </button>
  )
}
function VendorLink({ v, open }: { v: SupplierProfile; open: Open }) {
  return (
    <button className="listing" onClick={() => open(vendor(v.id))}>
      <span className="monogram company">{v.country}</span>
      <span className="grow">
        <b>{v.name}</b>
        <small>
          {v.contact} · {v.city}
        </small>
      </span>
      <ChevronRight size={15} />
    </button>
  )
}
export function Directory({ data, open }: Props) {
  const [q, setQ] = useState('')
  const people = data.employees.filter((e) => match(q, e.name, e.department, e.role, e.site, e.email))
  const vendors = data.vendors.filter((v) => match(q, v.id, v.name, v.contact, v.city, v.email))
  return (
    <>
      <label className="search directorySearch">
        <Search size={16} />
        <input
          autoFocus
          type="search"
          aria-label="Find a person or supplier"
          placeholder="Search name, location or role"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </label>
      <h3>Employees · {people.length}</h3>
      {people.map((e) => (
        <EmployeeLink key={e.name} employee={e} open={open} />
      ))}
      <h3>Suppliers · {vendors.length}</h3>
      {vendors.map((v) => (
        <VendorLink key={v.id} v={v} open={open} />
      ))}
    </>
  )
}

export function Profile({ data, open, id, company }: Props & { id: string; company: boolean }) {
  const v = company ? data.vendors.find((s) => s.id === id) : undefined
  const e = company ? null : data.employees.find((s) => s.name === id)
  const [all, setAll] = useState(false)
  if (!v && !e) return <p>Profile unavailable in the current directory.</p>
  const orders = ordersFor(data)
    .filter((o) => (v ? o.supplier_id === v.id : o.buyer === e?.name))
    .sort((a, b) => String(b.order_date).localeCompare(String(a.order_date)))
  const parts = data.parts.filter((p) =>
    v ? p.suppliers.some((s) => s.id === v.id) : p.orders.some((o) => o.buyer === e?.name),
  )
  const buyers = data.employees.filter((b) => orders.some((o) => o.buyer === b.name))
  const suppliers = data.vendors.filter((s) => orders.some((o) => o.supplier_id === s.id))
  const issues = active(data)
    .filter((i) => (v ? i.supplier_id === v.id : orders.some((o) => o.number === i.po_number)))
    .sort(
      (a, b) => Number(b.type === 'po_confirmation_mismatch') - Number(a.type === 'po_confirmation_mismatch'),
    )
  const requester = data.handoff?.intake.author === e?.name && !!e
  const name = v?.name || e!.name
  const location = v ? v.city + ', ' + v.country : e!.site
  return (
    <>
      <div className="profileHero">
        <div className="monogram">{v ? <Building2 size={26} /> : initials(name)}</div>
        <div>
          <h2>{name}</h2>
          <p>{v?.category || e?.role}</p>
        </div>
      </div>
      <div className="profileLocation">
        <MapPin size={14} />
        {location} · {v ? v.id : e?.department}
      </div>
      {v && (
        <>
          <h3>Supplier contact</h3>
          <b>{v.contact || 'Contact unavailable'}</b>
        </>
      )}
      <div className="profileEmail">{v?.email || e?.email}</div>
      {e?.quote && (
        <div className="profileQuote">
          <q>{e.quote}</q>
          <small>Acme interview · 11 Dec 2026</small>
        </div>
      )}
      {requester && (
        <button className="primary wide" onClick={() => open({ kind: 'handoff' })}>
          View receiving handoff <ArrowRight size={16} />
        </button>
      )}
      {v && (
        <div className="miniStats">
          {[
            ['Qualification', clean(v.qualification)],
            ['Terms', v.terms],
            ['Incoterm', v.incoterm],
          ].map(([k, x]) => (
            <div key={k}>
              <small>{k}</small>
              <b>{x || '—'}</b>
            </div>
          ))}
        </div>
      )}
      {!!issues.length && (
        <>
          <h3>Linked cases · {issues.length}</h3>
          {issues.slice(0, all ? undefined : 2).map((i) => (
            <Finding key={i.id} issue={i} open={open} />
          ))}
          {issues.length > 2 && (
            <button className="more" onClick={() => setAll(!all)}>
              {all ? 'Show fewer' : 'All linked cases'}
            </button>
          )}
        </>
      )}
      {v && buyers.length > 0 && (
        <>
          <h3>Acme buyers</h3>
          {buyers.map((b) => (
            <EmployeeLink key={b.name} employee={b} open={open} />
          ))}
        </>
      )}
      {e && suppliers.length > 0 && (
        <>
          <h3>Suppliers on purchase orders</h3>
          {suppliers.map((s) => (
            <VendorLink key={s.id} v={s} open={open} />
          ))}
        </>
      )}
      {!!parts.length && (
        <>
          <h3>Parts · {parts.length}</h3>
          {parts.map((p) => {
            const mapping = p.suppliers.find((s) => s.id === v?.id)
            return (
              <button key={p.id} className="listing" onClick={() => open(partView(p))}>
                <span className="grow">
                  {label(p)}
                  <small>{p.id}</small>
                </span>
                {mapping?.days && <span>{mapping.days} days</span>}
                <ChevronRight size={15} />
              </button>
            )
          })}
        </>
      )}
      {orders.length > 0 && (
        <>
          <h3>Recent orders · {num(orders.length)} lines in history</h3>
          {orders.slice(0, 4).map((o) => (
            <button
              key={o.number + '/' + o.line}
              className="listing"
              onClick={() => open({ kind: 'order', id: o.number + '/' + o.line })}
            >
              <span className="grow">
                PO {o.number} / {o.line}
                <small>
                  {day(o.order_date)} · {v ? o.buyer : o.supplier}
                </small>
              </span>
              {num(o.quantity)}
              <ChevronRight size={15} />
            </button>
          ))}
        </>
      )}
      <h3>Profile source</h3>
      <Evidence data={data} open={open} path={v?.source || e!.source} />
    </>
  )
}

export function RouteMap({
  data,
  parts,
  open,
  toggle,
}: Props & { parts: AssemblyPart[]; toggle: () => void }) {
  const site = data.locations.find((l) => l.id === data.site)
  const suppliers = data.vendors.filter((v) => parts.some((p) => p.suppliers.some((s) => s.id === v.id)))
  const legs = parts.flatMap((p) => p.inbound.filter((x) => x.origin))
  const routes = suppliers
    .flatMap((v) => {
      const ids = [...new Set(legs.filter((x) => x.supplier_id === v.id).map((x) => x.origin))]
      const origins = data.locations.filter((l) => ids.includes(l.id))
      return origins[0] ? [{ v, origins: [origins[0], ...origins.slice(1)] as const }] : []
    })
    .sort((a, b) => a.origins[0].lon - b.origins[0].lon)
  const team = data.employees.filter(
    (e) =>
      parts.some((p) => p.orders.some((o) => o.buyer === e.name)) || e.name === data.handoff?.intake.author,
  )
  const limiting = new Set(data.products.map((p) => p.forecast?.limiting_part))
  const atRisk = (id: string) =>
    parts.some(
      (p) =>
        limiting.has(p.id) &&
        p.suppliers.some((s) => s.id === id) &&
        active(data).some((i) => i.type === 'forecast_exposure' && i.part_id === p.id),
    )
  return (
    <div className="routeView">
      <div className="networkModes">
        <button onClick={toggle} title="Switch to part links">
          <Network size={14} />
          <span>Part links</span>
        </button>
        <button onClick={() => open({ kind: 'directory' })} title="People and suppliers">
          <Users size={15} />
          <span>Directory</span>
        </button>
      </div>
      {!routes.length || !site ? (
        <div className="center">
          No mapped routes. <button onClick={toggle}>See part links</button>
        </div>
      ) : (
        <SupplierRouteMap
          site={site}
          routes={routes.map(({ v, origins: [origin, ...others] }) => ({
            v: { id: v.id, name: v.name, caption: v.contact + ' · ' + origin.id, urgent: atRisk(v.id) },
            origins: [origin, ...others],
          }))}
          onPlant={() => open({ kind: 'directory' })}
          onSupplier={(id) => open(vendor(id))}
        />
      )}
      <div className="teamStrip">
        <span>Acme team</span>
        {team.map((e) => (
          <button
            key={e.name}
            data-person={e.name}
            title={e.name + ' · ' + e.role}
            onClick={() => open(person(e.name))}
          >
            <span className="monogram">{initials(e.name)}</span>
            <span>{e.name}</span>
          </button>
        ))}
        <button className="moreTeam" onClick={() => open({ kind: 'directory' })}>
          +{data.employees.length - team.length}
        </button>
      </div>
    </div>
  )
}
