import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  ChevronLeft,
  Clock3,
  MoveUpRight,
  Factory,
  Box,
  Route,
  ShieldCheck,
  ArrowDownRight,
  CircleCheck,
  ExternalLink,
  Check,
  ChevronDown,
  Download,
  FileText,
  Info,
  Eye,
  X,
  TriangleAlert,
  MapPin,
  CalendarClock,
  Anchor,
  ArrowLeftRight,
  RotateCcw,
  Globe2,
  Activity,
  History,
  Layers,
  BookOpen,
} from 'lucide-react'
import { fmt, pct, fmtDate, fmtTime, short, contest, partName, names, dong, imp, twin, pr } from './logic.mjs'
import { SupplyMap } from './SupplyMap'
import { ConnectedNetwork } from './ConnectedNetwork'

export const colors = {
  'SUP-0010': ['#eeeffe', '#4a55c9'],
  'SUP-0011': ['#e2f3ef', '#137666'],
  'SUP-0018': ['#f5eafa', '#894ab6'],
  'SUP-0019': ['#ffede3', '#e8632f'],
  'SUP-0028': ['#f7f0dc', '#a16e11'],
  'SUP-0029': ['#e1efff', '#226ac4'],
  ACME: ['#1b2438', '#f3f6ff'],
}
export function Mark({ id = 'ACME', size = 42 }) {
  const [bg, ink] = colors[id] || colors.ACME
  const icons = {
    'SUP-0019': (
      <>
        <path d="M3 25 14 5h6L9 25zm9 0 8.8-16L30 25h-6l-3.1-5.8-3.1 5.8Z" />
      </>
    ),
    'SUP-0010': (
      <>
        <path d="M3 11 15 4l13 7-5 3-8-4-7 4Zm0 10 5-3 7 4 8-4 5 3-13 7Z" />
        <path d="m3 16 6-3 6 3-6 3zm13 0 6-3 6 3-6 3z" />
      </>
    ),
    'SUP-0011': (
      <path
        fillRule="evenodd"
        d="M4 5h14c9 0 11 7 6 11 7 4 3 12-5 12H4l4-6h10c4 0 4-4 0-4H9l3-5h6c3 0 3-3 0-3H4Z"
      />
    ),
    'SUP-0018': <path d="M16 3 4 10v12l5 3V13l7-4 7 4v7l-4 2v-8l-3-2-4 2v13l4 2 12-7V10Z" />,
    'SUP-0028': <path d="M3 4h6v24H3zm9 11L22 4h7L18 16l11 12h-8L12 18Zm1 7 6 6h-6Z" />,
    'SUP-0029': (
      <>
        {[0, 90, 180, 270].map((x) => (
          <path key={x} transform={'rotate(' + x + ' 16 16)'} d="M15 15C9 10 13 3 24 3c-6 3-3 12-9 12" />
        ))}
      </>
    ),
    ACME: <path d="M2 26 13 5h6l11 21h-6L16 11 8 26zm10 0 4-8 4 8z" />,
  }
  return (
    <span
      className="mark"
      style={{ width: size, height: size, background: bg, color: ink, borderRadius: size * 0.256 }}
    >
      <svg viewBox="0 0 32 32" width={size * 0.71} height={size * 0.71} fill="currentColor">
        {icons[id] || icons.ACME}
      </svg>
    </span>
  )
}
export function Sign() {
  return (
    <svg width="37" height="32" viewBox="0 0 40 32" fill="#354ed9">
      <path d="M1 4h8l5 15 5-15h7l-8 24h-8zm20 17 4-11 3 9 5-15h7l-8 24h-8Z" />
    </svg>
  )
}
export const Badge = ({ children, tone = '' }) => <span className={'badge ' + tone}>{children}</span>
export const Country = ({ s }) => (
  <span>
    {s.city}, {{ KR: 'South Korea', US: 'United States', CN: 'China', IN: 'India', PL: 'Poland' }[s.country]}
  </span>
)
export function Source({ data, match, title }) {
  const path = Object.keys(data.index).find((p) => p.includes(match))
  if (!path) return <span className="muted">Source unavailable</span>
  return (
    <button className="source" title={path} onClick={() => data.showSource(path)}>
      <FileText size={14} />
      <span>{title || path.split('/').pop()}</span>
      <ArrowUpRight size={14} />
    </button>
  )
}
export function Modal({ close, children, wide = false }) {
  const el = useRef()
  useEffect(() => {
    const d = el.current
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={el}
      className={wide ? 'wide' : ''}
      onCancel={close}
      onClick={(e) => {
        if (e.target === el.current) close()
      }}
    >
      <div className="dialogBody">
        <button className="iconbtn close" aria-label="Close dialog" onClick={close}>
          <X size={18} />
        </button>
        {children}
      </div>
    </dialog>
  )
}
export function Spark({ s, small = false }) {
  const list = s.trail.slice(small ? -32 : -48)
  const [hover, setHover] = useState(null)
  return (
    <div className={'stripes ' + (small ? 'mini' : '')} onMouseLeave={() => setHover(null)}>
      {list.map((r, i) => (
        <span
          key={i}
          style={{ '--n': i, background: r.delay > 0 ? '#eb8e54' : '#3e5fe0' }}
          onMouseEnter={() => setHover(i)}
        />
      ))}
      {!small && hover != null && list[hover] && (
        <aside style={{ left: Math.max(14, Math.min(86, (100 * hover) / list.length)) + '%' }}>
          PO {list[hover].po} · {list[hover].delay > 0 ? list[hover].delay + 'd late' : 'On time'}
        </aside>
      )}
    </div>
  )
}
export function Title({ children, eyebrow, side, sub }) {
  return (
    <div className="heading">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{children}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {side}
    </div>
  )
}
export function Tile({ label, value, hint }) {
  return (
    <div className="tile">
      <span>{label}</span>
      <strong>{value}</strong>
      {hint && <small>{hint}</small>}
    </div>
  )
}
export function Performance({ s }) {
  return (
    <div className="performance">
      <div className="between">
        <div>
          <div className="small">On-time delivery</div>
          <div className="numeral">{s.stats.n < 5 ? 'Unrated' : pct(s.stats.rate)}</div>
        </div>
        <div className="historyLabels">
          <span>
            <i />
            {s.stats.on} on time
          </span>
          <span>
            <i />
            {s.stats.n - s.stats.on} late
          </span>
        </div>
      </div>
      <Spark s={s} />
      <div className="axis">
        <span>{s.stats.n < 5 ? 'Insufficient history' : 'Last ' + Math.min(s.stats.n, 48) + ' deliveries'}</span>
        <span>{fmtDate(s.trail.at(-1)?.date)}</span>
      </div>
    </div>
  )
}
function Summary({ data, s, go, choose, drawer }) {
  const op = s.parts.find((p) => p.annual)
  const c = op && contest(data, s.id, op.mid)
  const rev = s.revisions
  const notices = {
    'SUP-0010': ['Renewal under review', 'A draft preserves prices but would waive earlier delivery claims.'],
    'SUP-0011': ['Capacity needs review', '390k units advertised. Only 234k are marked free for Acme.'],
    'SUP-0018': ['Conditional release', 'One completed delivery. Request written qualification before scaling.'],
    'SUP-0028': ['Maintenance window', 'Carton production and backup printing have different limits.'],
    'SUP-0029': ['Longer rotor lead time', 'New rotor orders move to 77 days. Impellers are unaffected.'],
  }
  return (
    <div key={s.id} className="summary fade" data-tour="score">
      <div className="between">
        <div className="eyebrow">Supplier profile</div>
        <button className="textbtn" onClick={() => go('profiles')}>
          Full profile <ArrowUpRight size={15} />
        </button>
      </div>
      <div className="identity">
        <Mark id={s.id} size={49} />
        <div>
          <h2>{s.name}</h2>
          <p>
            <Country s={s} /> <i>·</i> {s.id}
          </p>
        </div>
      </div>
      <Performance s={s} />
      <div className="numbers">
        <Tile label="Open lines" value={s.openCount} />
        <Tile label="Shipments" value={s.shipments} />
        <Tile label="Parts" value={s.parts.length} />
      </div>
      <button
        className="alert"
        onClick={() => (rev.length ? drawer('revisions') : go('profiles', 'terms'))}
        data-tour="revision"
      >
        <CalendarClock size={19} />
        <span>
          <b>{rev.length ? `${rev.length} delivery dates moved` : notices[s.id]?.[0] || 'Review commitments'}</b>
          <small>
            {rev.length
              ? `${fmt(rev.reduce((n, x) => n + x.qty, 0))} units · up to ${Math.max(...rev.map((r) => r.days))} days later`
              : notices[s.id]?.[1]}
          </small>
        </span>
        <ChevronRight size={17} />
      </button>
      {c && !c.blocked ? (
        <button className="primary full" onClick={() => choose(s.id, op.mid)}>
          <span>
            Explore {c.p.currency} {short(c.potential)} opportunity
          </span>
          <ArrowRight size={17} />
        </button>
      ) : (
        <button className="primary full" onClick={() => go('desk')}>
          <span>Open shared workspace</span>
          <ArrowRight size={17} />
        </button>
      )}
    </div>
  )
}
function Stress({ data, s, stress, days, setDays, setStress, go }) {
  const risk = twin(data, stress, days)
  return (
    <div className="summary fade stress" data-tour="outage">
      <div className="between">
        <span className="eyebrow">Continuity test</span>
        <button className="textbtn" onClick={() => setStress('normal')}>
          <RotateCcw size={14} /> Reset
        </button>
      </div>
      <h2>{stress === 'yantian' ? 'Yantian port outage' : names[s.id] + ' unavailable'}</h2>
      <p>
        {stress === 'yantian'
          ? 'Dongguan and ProRotor share one port.'
          : 'Model a pause in this supplier’s deliveries.'}{' '}
        Assume zero arrivals from affected sources.
      </p>
      <div className="between">
        <b className="small">Production days</b>
        <div className="seg">
          {[7, 14, 21].map((x) => (
            <button key={x} className={days === x ? 'active' : ''} onClick={() => setDays(x)}>
              {x}d
            </button>
          ))}
        </div>
      </div>
      <div className="impact">
        <strong>
          {risk.shortages}
          <span> / {risk.parts.length}</span>
        </strong>
        <div>
          <b>Parts run short</b>
          <small>Based on book inventory</small>
        </div>
      </div>
      <div className="losses">
        {risk.parts.map((p) => (
          <div key={p.mid}>
            <span>{partName(p.mid)}</span>
            <div>
              <i style={{ width: Math.min(100, (p.days / days) * 100) + '%' }} />
            </div>
            <b className={p.shortage ? 'warningText' : ''}>{p.shortage ? '−' + fmt(p.shortage) : 'Covered'}</b>
          </div>
        ))}
      </div>
      <small>Other sources keep their planned shares. Each gap is in parts. Gaps overlap across pumps.</small>
      <button className="primary full" onClick={() => go('desk', 'route')}>
        Plan an alternate route
        <ArrowRight size={17} />
      </button>
    </div>
  )
}
export function Network(props) {
  if (!props.demo && !props.data.offline) return <ConnectedNetwork {...props} />
  return <SnapshotNetwork {...props} />
}
function SnapshotNetwork(props) {
  const { data, s, select, go, stress, setStress } = props
  return (
    <>
      <Title
        side={
          <div className="titleActions buttons">
            {!props.demo && (
              <button className="primary" onClick={() => go('orders')}>
                New order
              </button>
            )}
            {!props.demo && (
              <button className="secondary" onClick={() => go('home')}>
                By part
              </button>
            )}
            <button className="secondary" onClick={() => go('profiles', 'buyer')}>
              <Mark size={23} />
              Acme Corporation <ChevronRight size={15} />
            </button>
          </div>
        }
        sub={
          <>
            {data.suppliers.length} suppliers <i>·</i> {data.stats.countries} countries <i>·</i>{' '}
            {data.stats.shipments} active shipments
          </>
        }
      >
        Supply network
      </Title>
      <div className="networkLayout">
        <SupplyMap {...props} />
        <div className="panel detailPanel">
          {stress === 'normal' ? <Summary {...props} /> : <Stress {...props} />}
        </div>
      </div>
      <div className="between suphead">
        <h3>
          Connected suppliers <span>{data.suppliers.length}</span>
        </h3>
        <button className="textbtn" onClick={() => go('profiles')}>
          Compare profiles <ArrowRight size={15} />
        </button>
      </div>
      <div className="roster">
        {[...data.suppliers]
          .sort(
            (a, b) =>
              ['SUP-0019', 'SUP-0029', 'SUP-0010', 'SUP-0011', 'SUP-0028', 'SUP-0018'].indexOf(a.id) -
              ['SUP-0019', 'SUP-0029', 'SUP-0010', 'SUP-0011', 'SUP-0028', 'SUP-0018'].indexOf(b.id),
          )
          .map((x) => (
            <button
              key={x.id}
              onClick={() => {
                select(x.id)
                setStress('normal')
              }}
              className={'rosterCard ' + (s.id === x.id ? 'chosenCard' : '')}
            >
              <div>
                <Mark id={x.id} size={31} />
                <span>{names[x.id]}</span>
              </div>
              <div>
                <span className="percent">{x.stats.n < 5 ? 'Unrated' : pct(x.stats.rate)}</span>
                {x.stats.n >= 5 ? <Spark s={x} small /> : <span className="muted small">1 line</span>}
              </div>
            </button>
          ))}
      </div>
    </>
  )
}
export function Revisions({ s, data, close, go }) {
  return (
    <Modal close={close} wide>
      <div className="eyebrow">{s.name} / Promise history</div>
      <h2>{s.revisions.length} lines moved later</h2>
      <p>
        First date in the archive compared with the current open PO. Revised promises are kept separate from late
        deliveries.
      </p>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {['PO · Line', 'Component', 'Units', 'First', 'Latest', 'Change'].map((l) => (
                <th key={l}>{l}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {s.revisions.map((r) => (
              <tr key={r.po + r.line}>
                <td className="mono">
                  {r.po} · {r.line}
                </td>
                <td>{partName(r.mid)}</td>
                <td>{fmt(r.qty)}</td>
                <td>{fmtDate(r.old)}</td>
                <td>{fmtDate(r.new)}</td>
                <td className="warningText">+{r.days}d</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="between wrap">
        <Source data={data} match="revised_schedule" title="Revised schedule" />
        <button
          className="primary"
          onClick={() => {
            close()
            go('desk', 'dates')
          }}
        >
          Review the change <ArrowRight size={15} />
        </button>
      </div>
    </Modal>
  )
}
