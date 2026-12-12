import { useCallback, useMemo, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Download,
  FileSpreadsheet,
  Files,
  FileText,
  PackageCheck,
  Pause,
  Play,
  Radar,
  RotateCcw,
  ScanLine,
  Truck,
  X,
} from 'lucide-react'
import type { DockPass, Handoff } from '../../API_CONTRACT'
import { active, api, clean, day, filename, num, type Atlas, type OpenItem } from './data'
import { Container } from './Container'
import { Guide, press, see, type Walk } from './Guide'
import { Mark, exportPacket } from './Handoff'
import './film.css'

type Exit = (item?: OpenItem) => void
type Beat = {
  layer: string
  title: string
  copy: ReactNode
  walk?: Walk
  visual?: ReactNode
  seconds: number
  badge?: ReactNode
}
const labels: Record<string, string> = { arrived_port: 'At port', in_transit: 'In transit' }
const status = (s: string) => labels[s] || clean(s)
const short = (p: DockPass) => p.name.split(' with ')[0].split(' (')[0]
const form = (n: number) => String(n).padStart(2, '0')
const clock = (s: number) => Math.floor(s / 60) + ':' + form(Math.floor(s % 60))

function Conflict({ f }: { f: DockPass }) {
  return (
    <div className="visualBlock">
      <div className="figLabel">
        <ScanLine size={17} />
        {f.reference}
      </div>
      {f.observations
        .slice(0, 2)
        .reverse()
        .map((o) => (
          <div className="manifest appear" key={o.source}>
            <div className="manifestTop">
              <FileSpreadsheet size={22} />
              {/xlsx/i.test(o.source) ? 'Logistics tracker' : 'ERP shipment export'}
            </div>
            <b>{status(o.status)}</b>
            <small>{filename(o.source)}</small>
          </div>
        ))}
      {f.slot && (
        <div className="footFact">
          <Truck size={18} />
          Pickup slot · {day(f.slot)} at {f.slot.slice(-5)}
        </div>
      )}
    </div>
  )
}
function Join({ f }: { f: DockPass }) {
  const chain = [
    ['Shipment export', f.reference],
    ['Purchase order', f.order + ' / ' + f.line],
    ['Supplier PDF', f.alias || f.confirmation],
    ['Acme material', f.part],
  ]
  return (
    <div className="visualBlock chain">
      {chain.map(([k, v], i) => (
        <div className="appear" key={k}>
          <i>{i === 2 ? <FileText /> : i === 3 ? <PackageCheck /> : <FileSpreadsheet />}</i>
          <div>
            <small>{k}</small>
            <b>{v}</b>
          </div>
          {i === 3 ? <CircleCheck /> : <ArrowDown />}
        </div>
      ))}
    </div>
  )
}
function Dispatch({ p, late }: { p: DockPass; late: string | null }) {
  return (
    <div className="visualBlock">
      <div className="figLabel">
        <Truck size={18} /> {p.shipment}
      </div>
      <div className="manifest appear">
        <div className="manifestTop">
          {p.supplier} · ETA {day(p.eta)}
        </div>
        <b>{num(p.confirmed)} confirmed</b>
        <small>
          PO {p.order} / {p.line} · {p.confirmation}
        </small>
      </div>
      <div className="manifest appear dim">
        <div className="manifestTop">Receiving ledger</div>
        <b>{p.posted ? num(p.posted) + ' posted' : 'No receipt yet'}</b>
        <small>
          {p.missing_tracker ? 'Shipment absent from tracker' : 'Check physical count and quality'}
        </small>
      </div>
      {late && (
        <div className="footFact">
          Another order is due {day(late)}, after the {day(p.due)} gap.
        </div>
      )}
    </div>
  )
}

function Ledger({ example }: { example: NonNullable<Handoff['precedent']> }) {
  return (
    <div className="visualBlock ledger">
      <div className="figLabel">
        Historical · PO {example.order} / {example.line}
      </div>
      {example.steps.map((r, i) => (
        <div className="manifest appear" key={r.id}>
          <div className="manifestTop">
            {day(r.date)} · {num(r.quantity)} received
          </div>
          <b>
            {r.remaining ? (
              num(r.remaining) + ' still open'
            ) : (
              <>
                <Check /> Order complete
              </>
            )}
          </b>
          <small>
            Receipt {r.id} · Batch {i + 1}
          </small>
        </div>
      ))}
    </div>
  )
}
function Tickets({ h }: { h: Handoff }) {
  const list = h.priority ? [h.priority, h.focus] : [h.focus]
  return (
    <div className="visualBlock tickets">
      {list.map((p, i) => (
        <div className="ticket appear" key={p.shipment}>
          <div className="ticketTop">
            <span>
              {form(i + 1)} &nbsp; / &nbsp; {p.reference}
            </span>
            <b>{p.slot ? 'Pickup ' + p.slot.slice(-5) : 'ETA ' + day(p.eta)}</b>
          </div>
          <h3>{short(p)}</h3>
          <div className="ticketId">
            {p.part} · PO {p.order} / {p.line}
          </div>
          <p>{p.action}</p>
        </div>
      ))}
      <div className="footFact">
        <Radar size={17} /> Monitoring new receipts
      </div>
    </div>
  )
}
function storyboard(h: Handoff, data: Atlas): Beat[] {
  const { focus: f, priority: p, intake: a, precedent } = h
  const quote =
    a.text.split(/(?<=[.!?])\s+/).find((s) => s.includes('handoff breaks')) || a.text.split('.')[0] + '.'
  const conflict = new Set(f.observations.map((o) => o.status)).size > 1
  const home = '[data-page="0"]',
    network = '[data-tour="network"]',
    model = '[data-tour="assembly"]'
  const who = (name: string) => '[data-person="' + CSS.escape(name) + '"]'
  const orderIssue = active(data).find((i) => i.type === 'po_confirmation_mismatch' && i.po_number)
  const order = data.parts
    .find((part) => part.id === orderIssue?.part_id)
    ?.orders.find(
      (o) =>
        o.number === orderIssue?.po_number &&
        o.supplier_id === orderIssue?.supplier_id &&
        o.confirmations.length === 1,
    )
  const buyer = data.employees.find((e) => e.name === order?.buyer)
  const supplier = data.vendors.find((v) => v.id === order?.supplier_id)
  const beats: Beat[] = [
    {
      layer: 'The problem',
      title: 'What’s in the truck?',
      copy: (
        <>
          <q>{quote}</q>
          <span className="author">
            {a.author} · {a.role}
          </span>
        </>
      ),
      visual: <Container serial={f.reference} />,
      seconds: 9,
    },
    {
      layer: 'The problem',
      title: 'Follow the shipment with ' + a.author + '.',
      copy: (
        <>
          Walter connects incoming deliveries to the people handling them. The logistics planner needs a part
          number and an order line for receiving.
        </>
      ),
      seconds: 8,
      walk: {
        start: [home, model],
        steps: [
          press(0, network),
          see(1.65, '.mapArea'),
          press(3.8, who(a.author)),
          see(5.5, '.profileQuote'),
        ],
      },
    },
  ]
  if (conflict && data.conflicts.some((c) => c.entity_id === f.shipment)) {
    beats.push({
      layer: 'Data',
      title: 'One container. Two stories.',
      copy: (
        <>
          {a.engine === 'Local rules' ? 'Local matching' : 'On-device AI'} extracts <em>{f.reference}</em> and{' '}
          {a.checks.length} checks. Walter keeps the conflicting records visible so logistics can verify
          release.
        </>
      ),
      seconds: 8,
      walk: {
        start: [home],
        steps: [
          press(0, '[data-page="2"]'),
          press(1.9, '.subnav button:nth-child(3)'),
          see(3.6, '[data-conflict="' + CSS.escape(f.shipment) + '"]'),
        ],
      },
    })
  } else
    beats.push({
      layer: 'Data',
      title: 'A container, traced.',
      copy: (
        <>
          Walter finds <em>{f.reference}</em> and extracts {a.checks.length} receiving checks.
        </>
      ),
      visual: <Conflict f={f} />,
      seconds: 7,
    })
  beats.push({
    layer: 'Data',
    title: num(f.confirmed) + ' ' + (/rotor/i.test(f.name) ? 'rotors.' : 'units.'),
    copy: (
      <>
        Walter links the container to one order line, then checks the supplier’s PDF.{' '}
        {f.alias && (
          <>
            The supplier calls it <em>{f.alias}</em>.{' '}
          </>
        )}
        Acme calls it <em>{f.part}</em>.
      </>
    ),
    badge: (
      <>
        <Files size={16} /> {num(data.counts.orders)} order lines checked
      </>
    ),
    visual: <Join f={f} />,
    seconds: 8,
  })
  if (p) {
    beats.push(
      {
        layer: 'Intelligence',
        title: /carton/i.test(p.name) ? 'The box could stop packing.' : short(p) + ' is at risk.',
        copy: (
          <>
            {num(f.stock)} {/rotor/i.test(f.name) ? 'rotors' : short(f).toLowerCase() + ' units'} cover a plan
            of {num(f.need)}. Across {h.products} products, Walter finds a <em>{num(p.gap)}-unit gap</em> in{' '}
            {short(p).toLowerCase()} stock by {day(p.due)}.
          </>
        ),
        seconds: 9,
        walk: {
          start: [home, model],
          steps: [
            see(0.38, '.viewport'),
            see(2.85, '[data-part="rotor"]'),
            see(5.35, '.packing'),
            see(7.4, '.constraint'),
          ],
        },
      },
      {
        layer: 'Intelligence',
        title: 'How much would close the gap?',
        copy: (
          <>
            Walter tests a partial delivery of <em>{num(p.gap)} usable units</em>. The projection changes
            immediately. Actual inventory stays untouched.
          </>
        ),
        seconds: 8,
        walk: {
          start: [home, model],
          steps: [
            press(0.08, '[data-tour="plan"]'),
            see(1.9, '.decision'),
            press(3.7, '[data-tour="simulate"]'),
            see(5.4, '.result'),
          ],
        },
      },
      {
        layer: 'Agents',
        title: 'Check before buying.',
        copy: (
          <>
            Walter finds {p.missing_tracker ? 'a shipment missing from the tracker' : 'an incoming shipment'}.{' '}
            <em>{p.supplier}</em> confirmed an order. Receiving needs to verify what arrives.
          </>
        ),
        badge: (
          <>
            <Truck size={16} /> {p.reference} · {p.mode} shipment
          </>
        ),
        visual: <Dispatch p={p} late={h.late} />,
        seconds: 7,
      },
      {
        layer: 'Agents',
        title: 'A handoff for both deliveries.',
        copy: (
          <>
            Walter prepares a checklist for {a.author.split(' ')[0]} and buyer {p.owner}. Each item links to
            the order and supplier. New receipts trigger a recheck.
          </>
        ),
        seconds: 9,
        walk: {
          start: [home, model],
          steps: [
            see(0, '.daily'),
            press(2, '.daily button'),
            see(3.9, '.dockReview'),
            see(6.6, '.dockReview + .dockReview'),
          ],
        },
      },
    )
    if (precedent)
      beats.push({
        layer: 'Agents',
        title: 'A real split delivery.',
        copy: (
          <>
            Walter replays an earlier <em>{num(precedent.quantity)}-unit</em> order from {p.supplier}. The
            first receipt left a balance. The last receipt cleared it.
          </>
        ),
        badge: <>Past order · separate from today’s shipment</>,
        visual: <Ledger example={precedent} />,
        seconds: 7,
      })
  }
  if (
    orderIssue &&
    buyer &&
    order &&
    supplier &&
    order.confirmations[0].date &&
    order.date &&
    order.confirmations[0].date !== order.date
  ) {
    const issue = '[data-issue="' + orderIssue.id + '"]'
    const proof = order.confirmations[0]
    const path = [home, network, who(buyer.name), issue]
    beats.push(
      {
        layer: 'Buyer',
        title: buyer.name + ' has a different problem.',
        copy: (
          <>
            {buyer.quote && <q>{buyer.quote}</q>} Walter has already matched the changed promise to{' '}
            {buyer.name.split(' ')[0]}’s order.
          </>
        ),
        seconds: 8,
        walk: {
          start: [home, network],
          steps: [press(0.3, who(buyer.name)), see(2.1, '.profileQuote'), see(4.6, issue)],
        },
      },
      {
        layer: 'Buyer',
        title: 'A changed date, caught automatically.',
        copy: (
          <>
            {supplier.name} confirmed <em>{day(proof.date)}</em> against <em>{day(order.date)}</em> on PO{' '}
            {order.number}. Walter drafts a request for a partial delivery. {buyer.name.split(' ')[0]}{' '}
            controls what gets sent.
          </>
        ),
        seconds: 10,
        walk: {
          start: path.slice(0, -1),
          steps: [press(0.25, issue), see(2, '.promiseReview .proof'), see(5, '[aria-label="Buyer draft"]')],
        },
      },
      {
        layer: 'Buyer',
        title: 'Who can confirm the new date?',
        copy: (
          <>
            {supplier.contact} is the contact at {supplier.name}. Walter links the supplier profile, terms and
            open cases to the buyer responsible.
          </>
        ),
        seconds: 7,
        walk: {
          start: path,
          steps: [
            press(0, '[data-tour="supplier"]'),
            see(1.95, '.profileHero'),
            see(3.9, '.profileEmail'),
            see(5.35, '.miniStats'),
          ],
        },
      },
    )
  }
  beats.push({
    layer: 'Handoff',
    title: 'Ready for receiving.',
    copy: (
      <>
        Walter watches the receipts. Buyers decide when to spend. <em>Manufacturers subscribe per plant</em>{' '}
        to catch shortages early and avoid duplicate rush orders.
      </>
    ),
    badge: <>Proposed business model · No orders placed or messages sent</>,
    visual: <Tickets h={h} />,
    seconds: 8,
  })
  return beats
}
export function Demo({ data, exit }: { data: Atlas; exit: Exit }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [snapshot, setSnapshot] = useState<{ data: Atlas; h: Handoff }>()
  const [error, setError] = useState('')
  const [idx, setIdx] = useState(0),
    [running, setRunning] = useState(true),
    [speed, setSpeed] = useState(1),
    [ended, setEnded] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const beats = useMemo(() => (snapshot ? storyboard(snapshot.h, snapshot.data) : []), [snapshot])
  const now = beats[idx]
  const last = idx === beats.length - 1
  const go = useCallback((i: number) => {
    setElapsed(0)
    setIdx(i)
    setEnded(false)
  }, [])
  const toggle = () => {
    if (ended) go(0)
    setRunning(!running)
  }
  const total = beats.reduce((s, b) => s + b.seconds, 0)
  const progress = beats.slice(0, idx).reduce((s, b) => s + b.seconds, 0) + elapsed
  useEffect(() => {
    const d = dialog.current!
    d.showModal()
    const abort = new AbortController()
    api<Handoff>('atlas/handoff', { method: 'POST', signal: abort.signal })
      .then((h) => setSnapshot({ data, h }))
      .catch((e) => {
        if (!abort.signal.aborted) setError(e.message)
      })
    return () => {
      abort.abort()
      d.close()
    }
  }, [])
  useEffect(() => {
    if (!running || !now) return
    let time = performance.now()
    const timer = setInterval(() => {
      const stamp = performance.now()
      const delta = Math.min((stamp - time) / 1000, 0.4) * speed
      time = stamp
      if (!document.hidden) setElapsed((v) => Math.min(now.seconds, v + delta))
    }, 60)
    return () => clearInterval(timer)
  }, [idx, now?.seconds, running, speed])
  useEffect(() => {
    if (now && elapsed >= now.seconds && running) {
      if (last) {
        setRunning(false)
        setEnded(true)
      } else go(idx + 1)
    }
  }, [elapsed, idx, now?.seconds, running, last, go])
  const h = snapshot?.h
  return (
    <dialog
      ref={dialog}
      className={'film ' + (now?.walk ? 'walking ' : '') + (!running ? 'paused' : '')}
      aria-label="Walter guided demo"
      onCancel={() => exit()}
      onKeyDown={(e) => {
        if (!now || e.target instanceof HTMLInputElement) return
        if (e.key === 'ArrowRight' && !last) {
          e.preventDefault()
          go(idx + 1)
        }
        if (e.key === 'ArrowLeft') {
          e.preventDefault()
          go(Math.max(idx - 1, 0))
        }
        if (e.code === 'Space') {
          e.preventDefault()
          toggle()
        }
      }}
    >
      <div className="filmBar">
        <div className="filmLogo">
          <Mark />
          Walter
        </div>
        <span>
          {data.customer.replace(' GmbH', '')} &nbsp; / &nbsp; {data.site}
        </span>
        <button onClick={() => exit()} aria-label="Exit demo">
          <X size={20} />
        </button>
      </div>
      {now && h ? (
        <>
          <Guide walk={now.walk} scene={idx} time={elapsed} playing={running} />
          {now.walk ? (
            <div className="guideNote" key={idx} aria-live="polite">
              <div className="chapter">
                <span>{form(idx + 1)}</span> {now.layer}
              </div>
              <div>
                <h2>{now.title}</h2>
                <p>{now.copy}</p>
              </div>
            </div>
          ) : (
            <div className="filmBody" key={idx}>
              <div className="filmText" aria-live="polite">
                <div className="chapter">
                  <span>{form(idx + 1)}</span> {now.layer}
                </div>
                <h1>{now.title}</h1>
                <div className="narrative">{now.copy}</div>
                {now.badge && <div className="filmBadge">{now.badge}</div>}
                {last && (
                  <div className="endActions">
                    <button onClick={() => exit({ kind: 'handoff' })}>
                      Review handoff <ArrowUpRight size={17} />
                    </button>
                    <button onClick={() => exportPacket(h)}>
                      <Download size={16} /> Download
                    </button>
                  </div>
                )}
              </div>
              <div className="stage">{now.visual}</div>
            </div>
          )}
          <div className="player">
            <div className="chapters">
              {beats.map(({ layer, title }, i) => (
                <button
                  key={i}
                  aria-label={'Scene ' + (i + 1) + ' · ' + title}
                  title={title}
                  aria-current={i === idx ? 'step' : undefined}
                  onClick={() => go(i)}
                >
                  <span>{beats[i - 1]?.layer === layer ? '' : layer}</span>
                  <i
                    style={{ width: (i === idx ? (elapsed / now.seconds) * 100 : i < idx ? 100 : 0) + '%' }}
                  />
                </button>
              ))}
            </div>
            <div className="controls">
              <button onClick={() => go(Math.max(idx - 1, 0))} aria-label="Previous scene" disabled={!idx}>
                <ChevronLeft size={20} />
              </button>
              <button
                className="transport"
                onClick={toggle}
                aria-label={ended ? 'Replay' : running ? 'Pause' : 'Resume'}
              >
                {ended ? (
                  <RotateCcw />
                ) : running ? (
                  <Pause fill="currentColor" />
                ) : (
                  <Play fill="currentColor" />
                )}
              </button>
              <button onClick={() => go(idx + 1)} aria-label="Next scene" disabled={last}>
                <ChevronRight size={20} />
              </button>
              <span>
                {clock(progress)} / {clock(total)}
              </span>
              <button
                className="speed"
                onClick={() => setSpeed(speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1)}
                aria-label="Playback speed"
              >
                {speed}×
              </button>
              <button className="inspect" onClick={() => exit({ kind: 'handoff' })}>
                Open evidence <ArrowRight size={15} />
              </button>
            </div>
          </div>
        </>
      ) : (
        <div className="waiting">
          <Radar size={42} />
          {error || 'Matching the logistics request to order lines…'}
          {error && <button onClick={() => exit()}>Return to Walter</button>}
        </div>
      )}
    </dialog>
  )
}
