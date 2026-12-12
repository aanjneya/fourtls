import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Film,
  Play,
  RotateCw,
  X,
} from 'lucide-react'
import { API_ROUTES, type LaunchProof } from '../../../API_CONTRACT'
import { Mark } from '../Handoff'
import { day, num } from '../data'
import saved from './proof.json'
import intelligence from './intelligence.json'
import profiles from './profiles.json'
import './launch.css'

const snapshot: LaunchProof = { ...saved, mode: 'offline' }
const views = ['Notice', 'Agent run', 'Profiles', 'Signals', 'Compare', 'Decision'] as const
type View = (typeof views)[number]
const movie = '/launch/Walter.mp4'
const deliveries = profiles.impellers.flatMap(({ lines }) => lines)
const openingIndex = deliveries.findIndex((l) => l.po === '4500318907' && l.line === 1)

function DeliveryHistory() {
  const [basis, setBasis] = useState<'promised' | 'requested'>('promised')
  const [index, setIndex] = useState(openingIndex)
  const sample = deliveries[index]
  const active = useRef<HTMLButtonElement>(null)
  const offset = basis === 'promised' ? sample.daysVsPromise : sample.daysVsRequest
  const deadline = basis === 'promised' ? 'promise' : 'request'
  const step = (delta: number) => setIndex((i) => (i + delta + deliveries.length) % deliveries.length)
  return (
    <div className="wl-signals wl-history">
      <h1>On time for whom?</h1>
      <div className="wl-presets" role="group" aria-label="Delivery deadline">
        {(['promised', 'requested'] as const).map((field) => (
          <button key={field} aria-pressed={field === basis} onClick={() => setBasis(field)}>
            {field === 'promised' ? 'Supplier promise' : 'Acme request'}
          </button>
        ))}
      </div>
      <div>
        {profiles.impellers.map(({ id, city, lines }) => (
          <div className="wl-series" key={id}>
            <div className="wl-rule" aria-live="polite">
              <span>{city}</span>
              <strong>
                {lines.filter((l) => l.actual <= l[basis]).length} of {lines.length} on time
              </strong>
            </div>
            <div className="wl-receipts" role="group" aria-label={city + ' deliveries'}>
              {lines.map((l) => (
                <button
                  key={l.po + '/' + l.line}
                  ref={l === sample ? active : undefined}
                  tabIndex={l === sample ? 0 : -1}
                  aria-label={'PO ' + l.po + ' line ' + l.line}
                  aria-pressed={l === sample}
                  onClick={() => setIndex(deliveries.indexOf(l))}
                  onKeyDown={(e) => {
                    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
                    e.preventDefault()
                    step(e.key === 'ArrowRight' ? 1 : -1)
                    requestAnimationFrame(() => active.current?.focus())
                  }}
                >
                  <i data-late={l.actual > l[basis]} />
                </button>
              ))}
            </div>
          </div>
        ))}
        <div className="wl-key">
          <span>On time</span>
          <span>Past deadline</span>
        </div>
        <div className="wl-log wl-detail">
          <div aria-live="polite" aria-atomic="true">
            <b>
              PO {sample.po} / {sample.line} · {num(sample.received)} impellers
            </b>
            Received {day(sample.actual)} {sample.actual.slice(0, 4)}.{' '}
            {offset === 0
              ? basis === 'promised'
                ? 'Exactly as promised.'
                : 'Exactly as requested.'
              : `${Math.abs(offset)} day${Math.abs(offset) === 1 ? '' : 's'} ${offset > 0 ? 'after' : 'before'} the ${day(sample[basis])} ${deadline}.`}
            {sample.received < sample.qty && <span> {num(sample.qty - sample.received)} short.</span>}
          </div>
          <div className="wl-steps">
            <button aria-label="Previous delivery" onClick={() => step(-1)}>
              <ChevronLeft />
            </button>
            <button aria-label="Next delivery" onClick={() => step(1)}>
              <ChevronRight />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function PredictionStudy() {
  const [partOnly, setPartOnly] = useState(false)
  const { predictions, train } = profiles.study
  const rows = partOnly ? predictions.filter((p) => p.part === snapshot.part.id) : predictions
  // Both forecasts are scored against the same observed outcome on each later order line.
  const error = (key: 'withSupplier' | 'withoutSupplier') =>
    rows.reduce((sum, p) => sum + (p[key] - p.late) ** 2, 0) / rows.length
  const before = error('withoutSupplier')
  const after = error('withSupplier')
  const change = (after / before - 1) * 100
  return (
    <div className="wl-stock wl-study">
      <div className="wl-over">
        Delay forecast <span>Local test</span>
      </div>
      <h2>Does supplier history help?</h2>
      <p>We trained on {train} earlier lines to predict which deliveries would miss the promised date.</p>
      <div className="wl-presets" role="group" aria-label="Prediction sample">
        <button aria-pressed={!partOnly} onClick={() => setPartOnly(false)}>
          All parts
        </button>
        <button aria-pressed={partOnly} onClick={() => setPartOnly(true)}>
          Impellers only
        </button>
      </div>
      <div className="wl-rule">
        <span>Without supplier ID</span>
        <strong>{before.toFixed(4)}</strong>
      </div>
      <div className="wl-rule">
        <span>With supplier ID</span>
        <strong className={change > 0 ? 'wl-short' : ''}>{after.toFixed(4)}</strong>
      </div>
      <div className="wl-log">
        <b>
          {Math.abs(change).toFixed(1)}% {change < 0 ? 'less' : 'more'} error on {rows.length} later lines
        </b>
        Brier score measures probability error. Lower is better.
      </div>
    </div>
  )
}

function SupplierSignals() {
  const [includeMarkets, setIncludeMarkets] = useState(true)
  const { supplier, markets } = intelligence
  const score = includeMarkets ? supplier.total : supplier.withoutMarkets
  const outside = Number((score - supplier.internal).toFixed(1))
  return (
    <div className="wl-signals">
      <h1>How exposed is ProRotor?</h1>
      <div className="wl-switch-row">
        <button
          role="switch"
          aria-checked={includeMarkets}
          aria-label="Include simulated Polymarket odds"
          onClick={() => setIncludeMarkets(!includeMarkets)}
        >
          <i /> Polymarket · simulated
        </button>
        <strong aria-live="polite">{score} / 100 risk points</strong>
      </div>
      <div className="wl-score" aria-hidden="true">
        <i style={{ width: supplier.internal + '%' }} />
        <i style={{ width: outside + '%' }} />
      </div>
      <div className="wl-key">
        <span>{supplier.internal} internal</span>
        <span>
          {outside} external · cap {supplier.external_cap}
        </span>
      </div>
      <p>
        Both runs use shipment updates and simulated weather and trade rules.{' '}
        {includeMarkets ? 'This run includes' : 'This run excludes'} odds on export controls ({markets[0].yes}
        %) and rerouting ({markets[1].yes}%).
      </p>
      <div className="wl-log">
        <b>Clearance check · unsent</b>A licensing alert prompted Walter to draft a customs question for
        Guangzhou ProRotor about {num(intelligence.rotor.confirmed)} rotors.
      </div>
    </div>
  )
}

function StockScenario() {
  const { on_hand, daily_demand, days_of_cover, closure } = intelligence.impeller
  const [period, setPeriod] = useState(closure[1])
  // One fixed scale makes the stock crossing comparable across all three horizons.
  const horizon = closure[closure.length - 1].days
  const x = (days: number) => (400 * days) / horizon
  const y = (days: number) => (112 * days) / horizon
  const zero = on_hand / daily_demand
  return (
    <div className="wl-stock">
      <div className="wl-over">
        Yantian closure <span>Scenario</span>
      </div>
      <h2>When does stock run out?</h2>
      <p>
        Assume no arrivals from either supplier and {num(daily_demand)} impellers used per production day.
      </p>
      <div className="wl-presets" role="group" aria-label="Port closure">
        {closure.map((c) => (
          <button key={c.days} aria-pressed={period.days === c.days} onClick={() => setPeriod(c)}>
            {c.days} days
          </button>
        ))}
      </div>
      <svg className="wl-plot" viewBox="-8 -8 416 128" aria-hidden="true">
        <path d={`M0 ${y(zero)}H400 M0 0L400 112`} stroke="#fff5" strokeDasharray="4 5" />
        <path d={`M0 0L${x(zero)} ${y(zero)}H0Z`} fill="#8bf3db17" />
        <path d={`M${x(zero)} ${y(zero)}L400 112V${y(zero)}Z`} fill="#ffb77813" />
        <text x="0" y={y(zero) + 22} fill="#c3ced7" fontSize="16">
          Zero stock
        </text>
        <text x="400" y="23" textAnchor="end" fill="#c3ced7" fontSize="16">
          Day {horizon}
        </text>
        <path
          d="M0 0L400 112"
          pathLength="1"
          strokeDasharray="1"
          strokeDashoffset={1 - period.days / horizon}
          strokeWidth="3"
          stroke={period.shortage ? '#ffcb90' : 'var(--foam)'}
        />
        <circle cx={x(period.days)} cy={y(period.days)} r="6" fill="white" />
      </svg>
      <div className="wl-stock-note">
        {num(on_hand)} on hand · {days_of_cover} days of cover
      </div>
      <div className="wl-rule" aria-live="polite">
        <span>Day {period.days}</span>
        <strong className={period.shortage ? 'wl-short' : ''}>
          {period.shortage ? num(period.shortage) + ' short' : num(period.balance) + ' left'}
        </strong>
      </div>
      <div className="wl-log">
        {period.shortage
          ? 'Ask for a backup route, carrier booking and confirmed arrival in Hamburg.'
          : 'Book stock covers this period. Check usable stock before relying on it.'}
      </div>
    </div>
  )
}

export default function Launch() {
  const [view, setView] = useState<View>('Notice')
  const [fresh, setFresh] = useState<LaunchProof>()
  const [running, setRunning] = useState(false)
  const [issue, setIssue] = useState('')
  const [playing, setPlaying] = useState(false)
  const [inspect, setInspect] = useState(false)
  const [priority, setPriority] = useState<'Time' | 'Cost' | 'Supplier'>('Time')
  const video = useRef<HTMLVideoElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const launchButton = useRef<HTMLElement | null>(null)
  const data = fresh ?? snapshot
  const { baseline, letter, part, order, suppliers, change, portal } = data
  const portName = data.sharedPort === 'CNYTN' ? 'Yantian (CNYTN)' : data.sharedPort
  const delta = Math.round((letter.requested - order.before) * order.quantity)
  const needsRevision = portal && portal.quoted !== change.required
  const price = (amount: number) => order.currency + ' ' + amount.toFixed(2)

  function switchView(v: View) {
    setView(v)
    setInspect(false)
  }

  function exit(ended = false) {
    video.current?.pause()
    if (video.current && document.fullscreenElement === video.current) {
      void document.exitFullscreen().catch(() => {})
    }
    setPlaying(false)
    if (ended) switchView('Decision')
    requestAnimationFrame(() =>
      (ended
        ? document.querySelector<HTMLElement>('.wl-tabs [aria-pressed=true]')
        : launchButton.current
      )?.focus(),
    )
  }
  async function play(at: number) {
    const player = video.current!
    launchButton.current = document.activeElement as HTMLElement
    setIssue('')
    setPlaying(true)
    try {
      player.currentTime = at
      await player.play()
      closeButton.current?.focus()
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
      exit()
      setIssue('Film unavailable. The agent run and purchasing decision are still accessible.')
    }
  }

  useEffect(() => {
    if (!playing) return
    const keys = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.fullscreenElement) exit()
      const v = video.current!
      if (event.target === v || event.altKey || event.metaKey || event.ctrlKey) return
      if (event.code === 'Space') {
        event.preventDefault()
        if (v.paused) void v.play()
        else v.pause()
      } else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        event.preventDefault()
        v.currentTime += event.key === 'ArrowRight' ? 5 : -5
      }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [playing])

  async function run() {
    setRunning(true)
    setIssue('')
    setFresh(undefined)
    switchView('Agent run')
    try {
      const response = await fetch(API_ROUTES.LAUNCH_PROOF, {
        method: 'POST',
        signal: AbortSignal.timeout(95000),
      })
      const body = await response.json()
      if (!response.ok || !body.ok || !body.data) throw new Error()
      setFresh(body.data)
    } catch {
      setIssue(
        'Could not repeat the run. Showing saved evidence. Start the local Walter studio in offline mode to run it again.',
      )
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="wl">
      <div className="wl-stage" inert={playing}>
        <div className="wl-head">
          <a href="./" className="wl-logo">
            <Mark />
            Walter
          </a>
          <div className="wl-tabs">
            {views.map((v) => (
              <button aria-pressed={view === v} key={v} onClick={() => switchView(v)}>
                {v}
              </button>
            ))}
          </div>
          <a href="./" className="wl-back">
            <ArrowLeft />
            Workspace
          </a>
        </div>
        <div className="wl-body">
          <div className="wl-lead">
            <div className="wl-kicker">
              <i />
              Acme &nbsp; / &nbsp;{' '}
              {view === 'Signals'
                ? 'Saved risk analysis'
                : view === 'Profiles'
                  ? 'Impeller deliveries'
                  : part.id}
            </div>
            {view === 'Notice' ? (
              <>
                <h1>
                  Should we
                  <br />
                  switch suppliers?
                </h1>
                <p>
                  {suppliers[0].name} wants {letter.increase}% more for the impeller in {part.products.length}{' '}
                  pump models.
                </p>
                <button className="wl-action" onClick={() => void play(0)}>
                  <Play fill="currentColor" />
                  Trace the decision
                </button>
              </>
            ) : view === 'Agent run' ? (
              <>
                <h1>
                  {running ? (
                    <>
                      Checking the
                      <br />
                      source files.
                    </>
                  ) : (
                    <>
                      One letter.
                      <br />
                      What changed?
                    </>
                  )}
                </h1>
                <p>
                  {baseline.files} files in the original run. Walter checks the new evidence in a separate
                  workspace with external services off.
                </p>
                <button className="wl-action" disabled={running} onClick={() => void run()}>
                  <RotateCw className={running ? 'spin' : ''} />
                  {running ? 'Running agents…' : 'Run agents again'}
                </button>
              </>
            ) : view === 'Profiles' ? (
              <DeliveryHistory />
            ) : view === 'Signals' ? (
              <SupplierSignals />
            ) : view === 'Compare' ? (
              <>
                <h1>
                  Same part.
                  <br />
                  Different priorities.
                </h1>
                <p>
                  Explore two buyer scenarios and the information a supplier could use. These are illustrative
                  questions for review.
                </p>
                <div className="wl-presets" role="group" aria-label="Perspective">
                  {(['Time', 'Cost', 'Supplier'] as const).map((item) => (
                    <button key={item} aria-pressed={priority === item} onClick={() => setPriority(item)}>
                      {item}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <>
                <h1>
                  {needsRevision ? (
                    <>
                      Get matching
                      <br />
                      quotes first.
                    </>
                  ) : (
                    <>
                      Verify the
                      <br />
                      increase first.
                    </>
                  )}
                </h1>
                <p>
                  {needsRevision
                    ? 'Ask both suppliers for revision ' +
                      change.required +
                      ' terms, delivered cost and capacity. Confirm release before switching.'
                    : 'Request a signed basis for the change. The later portal quote is unavailable in this run.'}
                </p>
                <button className="wl-action" onClick={() => setInspect(!inspect)}>
                  {inspect ? 'View decision' : 'Review draft'} <ArrowUpRight />
                </button>
              </>
            )}
          </div>
          <div className="wl-sheet" aria-live="polite">
            {view === 'Notice' ? (
              <>
                <div className="wl-over">
                  Supplier notice <span>{day(letter.issued)} 2026</span>
                </div>
                <div className="wl-price">+{letter.increase}%</div>
                <div className="wl-caption">
                  {part.name} · from {day(letter.effective)} 2027
                </div>
                <div className="wl-rule">
                  <span>Order price</span>
                  <strong>{price(order.before)}</strong>
                </div>
                <div className="wl-rule">
                  <span>Requested</span>
                  <strong>{price(letter.requested)}</strong>
                </div>
                <button className="wl-more" onClick={() => switchView('Agent run')}>
                  Inspect agent run <ChevronRight />
                </button>
              </>
            ) : view === 'Agent run' ? (
              <>
                <div className="wl-over">
                  Acme records <span>{running ? 'Processing' : fresh ? 'Run complete' : 'Saved run'}</span>
                </div>
                {running ? (
                  <div className="wl-process">
                    <RotateCw className="spin" />
                    Reading Acme documents and comparing purchase orders…
                  </div>
                ) : (
                  <>
                    <h2>{num(baseline.orders)} order lines</h2>
                    <p>{baseline.notice ? 'Notice in baseline' : 'No letter in the initial brief'}</p>
                    <div className="wl-log">
                      <b>+ {letter.file}</b>
                      {letter.handlers} handler calls · {letter.increase}% proposed
                      <br />
                      PO {order.number} / {order.line} unchanged
                    </div>
                    <div className="wl-log">
                      {portal ? (
                        <>
                          <b>+ {portal.file}</b>
                          {portal.handlers} handler calls · later portal file
                          <br />
                          Withdrawn advice · {portal.withdrawn.join(' and ')}
                        </>
                      ) : (
                        'Later portal file absent. Only the original data was checked.'
                      )}
                    </div>
                    <button className="wl-more" onClick={() => switchView('Decision')}>
                      See decision <ChevronRight />
                    </button>
                  </>
                )}
              </>
            ) : view === 'Profiles' ? (
              <PredictionStudy />
            ) : view === 'Signals' ? (
              <StockScenario />
            ) : view === 'Compare' ? (
              <>
                {priority === 'Supplier' ? (
                  <>
                    <div className="wl-over">
                      Supplier example <span>Unsent</span>
                    </div>
                    <h2>
                      {needsRevision
                        ? 'Can you quote revision ' + change.required + '?'
                        : 'What changed the cost?'}
                    </h2>
                    <p>
                      {needsRevision
                        ? 'Your quotation covers revision ' +
                          portal.quoted +
                          '. Please confirm the new drawing, tooling costs and timing before we compare offers.'
                        : data.draft}
                    </p>
                    <div className="wl-log">
                      Peer benchmark withheld. One other supplier provides too little anonymity.
                    </div>
                  </>
                ) : (
                  <>
                    <div className="wl-over">
                      Buyer scenario <span>Internal only</span>
                    </div>
                    <h2>{priority === 'Time' ? 'Limited stock cover' : 'Enough stock to negotiate'}</h2>
                    <p>
                      {priority === 'Time'
                        ? 'Check completed quantities against written confirmations. Verify a backup route. Both sources use ' +
                          portName +
                          '.'
                        : 'Request a cost breakdown and comparable delivered prices before changing allocation.'}
                    </p>
                    {priority === 'Time' ? (
                      suppliers.map((s) => (
                        <div key={s.id} className="wl-log">
                          <b>
                            {s.name.split(' ')[0]} · {s.leadDays} days on file
                          </b>
                          <div className="wl-track">
                            <div style={{ width: s.onTime + '%' }} />
                          </div>
                          {Math.round((s.matched * s.onTime) / 100)} of {s.matched} matched lines on time and in full
                        </div>
                      ))
                    ) : (
                      <>
                        <div className="wl-rule">
                          <span>Existing order</span>
                          <strong>{price(order.after)}</strong>
                        </div>
                        <div className="wl-rule">
                          <span>Increase if accepted</span>
                          <strong>
                            {order.currency} {num(delta)}
                          </strong>
                        </div>
                      </>
                    )}
                  </>
                )}
                <button className="wl-more" onClick={() => switchView('Decision')}>
                  Review decision <ChevronRight />
                </button>
              </>
            ) : inspect ? (
              <>
                <div className="wl-over">
                  Buyer review <span>Unsent</span>
                </div>
                <h2>To {suppliers[0].name.split(' ')[0]}</h2>
                <p>{data.draft}</p>
                <div className="wl-log">
                  PO {order.number} / {order.line} · respond by {day(letter.respond)}
                  <br />
                  Any contact requires buyer approval.
                </div>
                <a className="wl-more" href="?negotiation=1">
                  Open negotiation workspace <ArrowUpRight />
                </a>
              </>
            ) : (
              <>
                <div className="wl-over">
                  Buyer review <span>Nothing sent</span>
                </div>
                <h2>{needsRevision ? 'Revision mismatch' : 'Price under review'}</h2>
                <p>
                  {needsRevision
                    ? suppliers.find((s) => s.id === portal.supplier)?.name +
                      ' quoted ' +
                      portal.quoted +
                      '. ' +
                      change.id +
                      ' requires ' +
                      change.required +
                      ' on new orders from ' +
                      day(change.from) +
                      '.'
                    : 'A notice alone cannot change an order.'}
                </p>
                <div className="wl-rule">
                  <span>{num(order.quantity)} units</span>
                  <strong>{price(order.after)} each</strong>
                </div>
                <div className="wl-rule">
                  <span>If fully applied</span>
                  <strong>
                    +{order.currency} {num(delta)}
                  </strong>
                </div>
                <div className="wl-more">
                  <Check /> Existing order unchanged
                </div>
              </>
            )}
          </div>
        </div>
        {issue && (
          <div role="alert" className="wl-alert">
            {issue}
          </div>
        )}
        <div className="wl-foot">
          <span>
            {fresh && view !== 'Signals' && view !== 'Profiles' ? 'Local run' : 'Saved run'} &nbsp; / &nbsp;
            External services off
          </span>
          <button onClick={() => void play(0)}>
            <Film />
            Play full film &nbsp; 2:54
          </button>
        </div>
      </div>
      <div
        className="wl-player"
        hidden={!playing}
        role="dialog"
        aria-modal="true"
        aria-label="Walter launch film"
      >
        <video
          playsInline
          controls
          ref={video}
          preload="metadata"
          src={movie}
          onEnded={() => exit(true)}
          onError={() => {
            if (playing) {
              exit()
              setIssue('Film unavailable. You can still inspect the agent run.')
            }
          }}
        >
          <track kind="captions" src="/launch/Walter.vtt" srcLang="en" label="English" />
        </video>
        <button ref={closeButton} onClick={() => exit()} aria-label="Close film">
          <X />
        </button>
      </div>
    </div>
  )
}
