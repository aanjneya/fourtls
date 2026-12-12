import { lazy, Suspense, useState, useEffect } from 'react'
import {
  ArrowRight,
  Box,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  CircleHelp,
  CircuitBoard,
  Factory,
  Fan,
  FileText,
  Info,
  Layers3,
  Maximize,
  Minimize,
  Network,
  Package,
  Search,
  Settings2,
  TriangleAlert,
  Zap,
} from 'lucide-react'
import {
  active,
  caseView,
  code,
  day,
  getPart,
  label,
  match,
  num,
  partView,
  planParts,
  stats,
  type Assembly,
  type AssemblyPart,
  type Atlas,
  type Open,
} from './data'
import { RouteMap } from './Network'
import { NegotiationEntry } from './negotiation/Entry'
import { Brief } from './Handoff'
import { signal } from './signals'
const Model = lazy(() => import('./Model'))
export function PartIcon({ part }: { part: AssemblyPart }) {
  const Icon = /board/i.test(part.name)
    ? CircuitBoard
    : /impeller/i.test(part.name)
      ? Fan
      : /rotor/i.test(part.name)
        ? Zap
        : /carton/i.test(part.name)
          ? Package
          : /label|leaflet/i.test(part.name)
            ? FileText
            : /housing/i.test(part.name)
              ? Box
              : Settings2
  return (
    <span className="partIcon">
      <Icon size={18} />
    </span>
  )
}
function NetworkView({
  data,
  product,
  parts,
  open,
}: {
  data: Atlas
  product: Assembly
  parts: AssemblyPart[]
  open: Open
}) {
  const vendors = [...new Set(parts.flatMap((p) => p.suppliers.map((s) => s.name)))].sort()
  const [focus, setFocus] = useState('')
  const y = (i: number, n: number) => ((i + 0.5) * 100) / n
  return (
    <div className="network">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {parts.map((p, i) => (
          <g key={p.id} opacity={!focus || p.suppliers.some((s) => s.name === focus) ? 1 : 0.09}>
            {p.suppliers.map((s) => (
              <path
                key={s.id}
                d={`M21 ${y(vendors.indexOf(s.name), vendors.length)} C36 ${y(vendors.indexOf(s.name), vendors.length)} 30 ${y(i, parts.length)} 44 ${y(i, parts.length)}`}
              />
            ))}
            <path
              className={p.id === product.forecast?.limiting_part ? 'hot' : ''}
              d={`M58 ${y(i, parts.length)} C77 ${y(i, parts.length)} 69 50 88 50`}
            />
          </g>
        ))}
      </svg>
      <div>
        {vendors.map((v) => (
          <button
            key={v}
            title={v}
            className={focus === v ? 'chosen' : ''}
            onMouseEnter={() => setFocus(v)}
            onMouseLeave={() => setFocus('')}
            onClick={() => {
              const supplier = data.vendors.find((s) => s.name === v)
              if (supplier) open({ kind: 'vendor', id: supplier.id })
            }}
          >
            {v}
          </button>
        ))}
      </div>
      <div>
        {parts.map((p) => (
          <button
            key={p.id}
            onClick={() => open(partView(p))}
            className={p.id === product.forecast?.limiting_part ? 'hot' : ''}
            style={{ opacity: !focus || p.suppliers.some((s) => s.name === focus) ? 1 : 0.38 }}
          >
            {label(p)}
          </button>
        ))}
      </div>
      <div>
        <b>
          <Factory size={17} />
          {code(product)}
          <small>{data.site}</small>
        </b>
      </div>
    </div>
  )
}
function Viewport({
  data,
  product,
  parts,
  open,
}: {
  data: Atlas
  product: Assembly
  parts: AssemblyPart[]
  open: Open
}) {
  const supported = parts.some((p) => /pump housing/i.test(p.name))
  const [links, setLinks] = useState(false)
  const [network, setNetwork] = useState(false),
    [full, setFull] = useState(false),
    [failed, setFailed] = useState(false)
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) setFull(false)
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [])
  const graph = network || !supported || failed
  return (
    <div className={'viewport panel ' + (full ? 'full' : '')}>
      <div className="topTools">
        <div className="segment">
          {supported && !failed && (
            <button data-tour="assembly" aria-pressed={!graph} onClick={() => setNetwork(false)}>
              <Box size={15} />
              3D assembly
            </button>
          )}
          <button
            aria-pressed={graph}
            data-tour="network"
            onClick={() => {
              setLinks(false)
              setNetwork(true)
            }}
          >
            <Network size={15} />
            Supply network
          </button>
        </div>
        <button
          className="square"
          title={full ? 'Exit full screen' : 'Full screen'}
          onClick={() => setFull(!full)}
        >
          {full ? <Minimize size={16} /> : <Maximize size={16} />}
        </button>
      </div>
      {graph ? (
        links ? (
          <>
            <button className="backMap" onClick={() => setLinks(false)}>
              Map &amp; people
            </button>
            <NetworkView data={data} product={product} parts={parts} open={open} />
          </>
        ) : (
          <RouteMap data={data} parts={parts} open={open} toggle={() => setLinks(true)} />
        )
      ) : (
        <Suspense fallback={<div className="center">Loading assembly…</div>}>
          <Model
            data={data}
            productId={product.id}
            parts={parts}
            select={(p) => open(partView(p))}
            fallback={() => setFailed(true)}
          />
        </Suspense>
      )}
      {failed && <small className="fallback">WebGL unavailable · Showing linked records</small>}
    </div>
  )
}
function Outlook({ data, product, open }: { data: Atlas; product: Assembly; open: Open }) {
  const f = product.forecast,
    part = getPart(data, f?.limiting_part || '')
  const [info, setInfo] = useState(false)
  if (!f || !part || !product.plan)
    return (
      <section className="panel outlook">
        <h2>Weekly coverage</h2>
        <p>Waiting for a complete bill of materials, plan and stock snapshot.</p>
        <button className="primary" onClick={() => open({ kind: 'import' })}>
          Import data
        </button>
      </section>
    )
  const covered = f.projected_packed || 0,
    pct = (100 * covered) / product.plan
  const gap = f.shortfall || 0
  const issue = active(data).find((x) => x.type === 'forecast_exposure' && x.product_id === product.id)
  return (
    <section className="panel outlook">
      <div className="row">
        <h2>
          Weekly coverage{' '}
          <button
            className="icon info"
            aria-label="How coverage is calculated"
            onClick={() => setInfo(!info)}
          >
            <Info size={15} />
          </button>
        </h2>
        <span className={'badge ' + (gap ? 'amber' : 'green')}>
          {gap ? <TriangleAlert size={13} /> : <CircleCheck size={13} />}
          {gap ? 'At risk' : 'Covered'}
        </span>
      </div>
      {info && (
        <div className="explain" onClick={() => setInfo(false)}>
          Book stock as of {day(f.details.as_of)}, shared in proportion to planned demand across products for
          five working days. Excludes inbound deliveries. Quality and revision holds may reduce usable units.{' '}
          <b>Dismiss</b>
        </div>
      )}
      <div className="metric">
        <strong>{num(covered)}</strong>
        <span> / {num(product.plan)}</span>
      </div>
      <div className="muted small">Pumps covered by book stock</div>
      <div className="meter" aria-label={pct.toFixed(1) + '% covered'}>
        <div style={{ width: pct + '%' }} />
      </div>
      <div className="row legend">
        <span>
          <i />
          {pct.toFixed(1)}% covered
        </span>
        <span>
          <i />
          {num(gap)} at risk
        </span>
      </div>
      <div className="constraint">
        <div className="eyebrow">{gap ? 'Limiting part' : 'Lowest coverage'}</div>
        <button className="partLink" onClick={() => open(partView(part))}>
          <PartIcon part={part} />
          <span>
            <strong>{label(part)}</strong>
            <small>{part.suppliers.map((s) => s.name).join(' · ') || part.id}</small>
          </span>
          <ChevronRight size={17} />
        </button>
        <div className="row summary">
          <span>Stock cover</span>
          <b>{num(f.details.days_of_cover)} days</b>
        </div>
        <div className="row summary">
          <span>First shortage</span>
          <b>{gap ? day(f.details.first_shortage_date) : 'Beyond this week'}</b>
        </div>
      </div>
      <button
        data-tour="plan"
        className="primary wide"
        onClick={() => open(issue ? caseView(issue) : partView(part))}
      >
        {issue ? 'Review recovery plan' : 'Inspect part'}
        <ArrowRight size={16} />
      </button>
    </section>
  )
}
export function Overview({
  data,
  product,
  choose,
  open,
}: {
  data: Atlas
  product: Assembly
  choose: (s: string) => void
  open: Open
}) {
  const parts = planParts(data, product)
  const [filter, setFilter] = useState(''),
    [risks, setRisks] = useState(false)
  const list = parts
    .map((part) => ({
      part,
      stat: stats(product, part),
      issues: active(data).filter(
        (i) => i.part_id === part.id && (!i.product_id || i.product_id === product.id),
      ),
    }))
    .sort((a, b) => (a.stat?.days_of_cover ?? Infinity) - (b.stat?.days_of_cover ?? Infinity))
    .filter(
      ({ part, issues }) =>
        match(filter, part.id, part.name, ...part.suppliers.map((s) => s.name)) && (!risks || issues.length),
    )
  const name = product.name.replace(code(product), '').split(' (')[0].trim()
  return (
    <>
      <div className="pageHead">
        <div>
          <div className="crumb">
            <Factory size={14} />
            {data.customer.replace(' GmbH', '')} <ChevronRight size={13} />
            {data.site}
          </div>
          <div className="product">
            <h1>{name}</h1>
            <label className="picker">
              {code(product)}
              <ChevronDown size={15} />
              <select aria-label="Choose product" value={product.id} onChange={(e) => choose(e.target.value)}>
                {data.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {code(p)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
        <div className="wn-head">
          <NegotiationEntry data={data} />
          <span className="date">
            {product.forecast && (
              <>
                <CalendarDays size={15} />
                Stock as of {day(product.forecast.details.as_of)} {product.forecast.details.as_of.slice(0, 4)}
              </>
            )}
          </span>
        </div>
      </div>
      <div className="hero">
        <Viewport data={data} parts={parts} product={product} open={open} />
        <Outlook data={data} product={product} open={open} />
      </div>
      <Brief data={data} open={open} />
      <section className="panel components">
        <div className="tableHead">
          <h2>
            Bill of materials <span className="count">{parts.length}</span>
          </h2>
          <div className="actions">
            <label className="search">
              <Search size={15} />
              <input
                aria-label="Search parts"
                placeholder="Search parts"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
            </label>
            <button className="subtle" aria-pressed={risks} onClick={() => setRisks(!risks)}>
              <Layers3 size={15} />
              {risks ? 'With cases' : 'All parts'}
              <ChevronDown size={13} />
            </button>
          </div>
        </div>
        <div className="tableScroll">
          <table>
            <thead>
              <tr>
                {['Component', 'Supplier', 'On hand', 'Days of cover', 'Status', ''].map((s) => (
                  <th key={s}>{s}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map(({ part, stat, issues }) => {
                const warning = signal(data, part, product.id)
                const gap = (stat?.days_of_cover ?? 100) < 5,
                  review = issues.length > 0
                return (
                  <tr key={part.id} onClick={() => open(partView(part))}>
                    <td>
                      <button className="partLink">
                        <PartIcon part={part} />
                        <span>
                          <strong>{label(part)}</strong>
                          <small className="mono">{part.id}</small>
                        </span>
                      </button>
                    </td>
                    <td>
                      {part.suppliers[0]?.name || '—'}{' '}
                      {part.suppliers.length > 1 && (
                        <span className="count">+{part.suppliers.length - 1}</span>
                      )}
                    </td>
                    <td>{num(stat?.on_hand)}</td>
                    <td>
                      {stat ? (
                        <span className="range">
                          <i>
                            <b
                              style={{
                                width: Math.min(100, stat.days_of_cover * 10) + '%',
                                background: gap ? '#ed8938' : undefined,
                              }}
                            />
                          </i>
                          {num(stat.days_of_cover)} d
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      <span
                        className={
                          'badge ' +
                          (warning?.level || (gap ? 'amber' : review ? 'blue' : stat ? 'green' : ''))
                        }
                      >
                        {warning || gap ? (
                          <TriangleAlert size={13} />
                        ) : review ? (
                          <CircleHelp size={13} />
                        ) : stat ? (
                          <CircleCheck size={13} />
                        ) : null}
                        {warning
                          ? warning.short
                          : gap
                            ? 'At risk'
                            : review
                              ? 'Review'
                              : stat
                                ? 'Covered'
                                : part.suppliers.some((s) => s.note.includes('fitted'))
                                  ? 'Embedded'
                                  : 'Unverified'}
                      </span>
                    </td>
                    <td>
                      <ChevronRight size={15} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {!list.length && <p className="empty">No parts match this filter.</p>}
      </section>
    </>
  )
}
