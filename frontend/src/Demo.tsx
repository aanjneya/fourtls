import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight, Download, Pause, Play, RotateCcw, X } from 'lucide-react'
import type { Handoff } from '../../API_CONTRACT'
import { active, api, day, num, type Atlas, type OpenItem } from './data'
import { Envelope } from './cinema/Envelope'
import { Guide, press, see, type Walk } from './Guide'
import { Mark, exportPacket } from './Handoff'
import { Ink, Scratch, type SymbolName } from './cinema/Ink'
import type { Shot } from './cinema/studio'
import './film.css'
const Cinema = lazy(() => import('./cinema/Cinema').then((m) => ({ default: m.Cinema })))
type Exit = (item?: OpenItem) => void
type Beat = {
  layer: string
  title: string
  seconds: number
  shot?: Shot
  walk?: Walk
  art?: (t: number) => ReactNode
  change?: [number, string]
  icon?: SymbolName
  simulation?: boolean
}
const pad = (n: number) => String(n).padStart(2, '0')
const clock = (s: number) => Math.floor(s / 60) + ':' + pad(Math.floor(s % 60))
const fraction = (t: number, a: number, b: number) => Math.min(1, Math.max(0, (t - a) / (b - a)))
const count = (n: number, t: number) => num(Math.round(n * (1 - (1 - t) ** 3)))

function DateTile({ date }: { date: string }) {
  const [d, m] = day(date).split(' ')
  return (
    <div className="dateTile">
      <span>{m}</span>
      <b>{d}</b>
    </div>
  )
}

function storyline(h: Handoff, data: Atlas) {
  const { focus: f, priority: p, intake: a } = h
  const home = '[data-page="0"]',
    network = '[data-tour="network"]',
    model = '[data-tour="assembly"]'
  const who = (name: string) => '[data-person="' + CSS.escape(name) + '"]'
  const orderIssue = active(data).find(
    (i) =>
      i.type === 'po_confirmation_mismatch' &&
      i.po_number &&
      data.parts.some((p) => p.id === i.part_id && /board/i.test(p.name)),
  )
  const part = data.parts.find((part) => part.id === orderIssue?.part_id)
  const order = part?.orders.find(
    (o) =>
      o.number === orderIssue?.po_number &&
      o.supplier_id === orderIssue?.supplier_id &&
      o.confirmations.length === 1,
  )
  const buyer = data.employees.find((e) => e.name === order?.buyer)
  const supplier = data.vendors.find((v) => v.id === order?.supplier_id)
  const person = a.author.split(' ')[0]
  const beats: Beat[] = [
    {
      layer: 'Logistics',
      title: 'What’s in the truck?',
      seconds: 5.7,
      shot: 'dock',
      art: (t) => (
        <>
          {t < 0.62 && (
            <div className="serialQuestion">
              <Ink name="question" />
              <Scratch type="pointer" />
            </div>
          )}
          {t >= 0.6 && f.slot && (
            <div className="portTag">
              <Ink name="clock" />
              <b>{f.slot.slice(-5)}</b> pickup
            </div>
          )}
        </>
      ),
    },
    {
      layer: 'Logistics',
      title: person + ' needs the part number.',
      seconds: 5.7,
      icon: 'crane',
      walk: {
        start: [home, model],
        steps: [
          press(0, network),
          see(1.13, '.mapArea'),
          press(2.46, who(a.author)),
          see(3.63, '.profileQuote'),
        ],
      },
    },
  ]
  if (data.conflicts.some((c) => c.entity_id === f.shipment)) {
    beats.push({
      layer: 'Data',
      title: 'At port or in transit?',
      seconds: 5.25,
      icon: 'question',
      walk: {
        start: [home],
        steps: [
          press(0, '[data-page="2"]'),
          press(1.27, '.subnav button:nth-child(3)'),
          see(2.44, '[data-conflict="' + CSS.escape(f.shipment) + '"]'),
        ],
      },
    })
  }
  beats.push({
    layer: 'Data',
    title: 'Two IDs. One part.',
    seconds: 5.9,
    shot: 'rotor',
    change: [0.6, num(f.confirmed) + ' rotors confirmed.'],
    art: (t) => (
      <>
        <div className="filmCall leftCall">
          <Ink name="pdf" />
          <b>{f.alias || f.confirmation}</b>
          <Scratch type="pointer" />
        </div>
        {t > 0.19 && (
          <div className="filmCall rightCall">
            <Ink name="sheet" />
            <b>{f.part}</b>
            <Scratch type="pointer" />
          </div>
        )}
        {t > 0.54 && (
          <div className="foundMatch">
            <Ink name="check" />
            <span>
              PO {f.order} / {f.line}
            </span>
          </div>
        )}
      </>
    ),
  })
  if (p) {
    const product = [...data.products].sort((a, b) => (b.plan || 0) - (a.plan || 0))[0]
    const fullyCovered =
      product?.plan &&
      product.forecast?.details.parts.every(
        (row) => row.on_hand + (row.part === p.part ? p.gap : 0) >= row.daily_demand * 5,
      )
    const cartons = /carton/i.test(p.name)
    const unit = cartons ? 'cartons' : p.name.toLowerCase()
    const timeline = [
      {
        layer: 'Intelligence',
        title: f.stock >= f.need ? 'Enough rotors for the week.' : 'Rotor stock is running low.',
        seconds: 6.25,
        shot: 'short' as const,
        change: [0.46, cartons ? 'The missing part? The box.' : p.name + ' at risk.'] as [number, string],
        art: (t: number) =>
          t < 0.45 ? (
            <div className="stockTick">
              <Ink name="check" /> {num(f.stock)} in stock
            </div>
          ) : (
            <div className="filmCall riskCall">
              <Ink name="alert" />
              <strong>−{count(p.gap, fraction(t, 0.45, 0.72))}</strong>
              <b>
                {unit} · {day(p.due)}
              </b>
              <Scratch type="pointer" />
            </div>
          ),
      },
      {
        layer: 'Agents',
        title: p.missing_tracker ? 'Walter finds an untracked truck.' : 'Walter checks another delivery.',
        seconds: 5.85,
        shot: 'transit' as const,
        change: [0.51, num(p.confirmed) + ' ' + unit + ' confirmed.'] as [number, string],
        art: (t: number) => (
          <>
            {t < 0.5 ? (
              <div className="portTag">
                <Ink name="question" />
                {p.reference}
              </div>
            ) : (
              <div className="portTag">
                <Ink name="clock" />
                {p.posted ? num(p.posted) + ' posted' : 'Awaiting receipt'}
                <Scratch type="underline" />
              </div>
            )}
          </>
        ),
      },
      {
        layer: 'Intelligence',
        title: 'How much would close the gap?',
        seconds: 6.4,
        icon: 'parcel' as const,
        simulation: true,
        change: [0.64, 'Test ' + num(p.gap) + ' usable ' + unit + '.'] as [number, string],
        walk: {
          start: [home, model],
          steps: [
            press(0, '[data-tour="plan"]'),
            see(1.2, '.decision'),
            press(2.49, '[data-tour="simulate"]'),
            see(3.55, '.simMeter'),
            see(5.2, '.result'),
          ],
        },
      },
      {
        layer: 'Intelligence',
        title: 'If they pass inspection…',
        seconds: 5.05,
        shot: 'pack' as const,
        simulation: true,
        change: [
          0.63,
          fullyCovered ? num(product.plan) + ' pumps covered.' : 'The ' + unit + ' gap closes.',
        ] as [number, string],
        art: (t: number) => (
          <div className="filmCall goCall">
            {t > 0.6 && (
              <>
                <Ink name="check" />
                <strong>0</strong>
                <b>short</b>
                <Scratch type="burst" />
              </>
            )}
          </div>
        ),
      },
      {
        layer: 'Agents',
        title: 'One checklist for each truck.',
        seconds: 5.9,
        icon: 'check' as const,
        change: [0.56, 'Walter watches for receipts.'] as [number, string],
        walk: {
          start: [home, model],
          steps: [
            see(0, '.daily'),
            press(1.13, '.daily button'),
            see(2.27, '.receivingGraphic'),
            see(4.21, '.receivingGraphic .dockFlow:last-child'),
          ],
        },
      },
    ]
    beats.push(...timeline)
    const old = h.precedent
    if (old && old.steps.length === 2) {
      const first = old.steps[0]
      const firstCount = Math.round((36 * first.quantity) / old.quantity)
      beats.push({
        layer: 'Agents',
        title: 'An earlier split delivery.',
        seconds: 5.5,
        change: [0.55, 'Closed only after both receipts.'],
        art: (t) => (
          <div className="historyArt">
            <div className="historyHead">
              <b>Receipt replay</b> <span>PO {old.order}</span>
            </div>
            <div className="stackArt">
              {Array.from({ length: 36 }, (_, i) => {
                const isFirst = i < firstCount
                const start = isFirst
                  ? 0.06 + (i / firstCount) * 0.3
                  : 0.56 + ((i - firstCount) / (36 - firstCount)) * 0.24
                const k = fraction(t, start, start + 0.11)
                return (
                  <div
                    className={'inkParcel ' + (isFirst ? 'first' : 'second')}
                    key={i}
                    style={{
                      opacity: k || 0.12,
                      transform:
                        'translateY(' +
                        (k > 0 ? 1 - k : 0) * -55 +
                        'px) scale(' +
                        (k > 0 ? 0.76 + 0.24 * k : 1) +
                        ')',
                    }}
                  >
                    <Ink name="parcel" />
                  </div>
                )
              })}
            </div>
            <div className="sums">
              {old.steps.map((r, i) => (
                <div key={r.id} className={i === 1 && t < 0.55 ? 'missing' : ''}>
                  <small>{day(r.date)}</small>
                  <b>
                    {i === 1 ? '+ ' : ''}
                    {num(r.quantity)}
                  </b>
                </div>
              ))}
              <div className="net">
                <small>Open</small>
                <b>
                  {count(
                    old.quantity -
                      first.quantity * fraction(t, 0.08, 0.42) -
                      old.steps[1].quantity * fraction(t, 0.58, 0.86),
                    1,
                  )}
                </b>
                {t > 0.86 && <Scratch type="loop" />}
              </div>
            </div>
          </div>
        ),
      })
    }
  }
  let draftId: string | undefined
  if (
    orderIssue &&
    order &&
    buyer &&
    supplier &&
    order.date &&
    order.confirmations[0].date &&
    order.date !== order.confirmations[0].date
  ) {
    const id = String(orderIssue.id),
      issue = '[data-issue="' + id + '"]'
    const old = order.date,
      newDate = order.confirmations[0].date
    const diff = Math.round((Date.parse(newDate) - Date.parse(old)) / 86400000)
    const first = buyer.name.split(' ')[0]
    draftId = id
    beats.push(
      {
        layer: 'Buyer',
        shot: 'board',
        seconds: 5.3,
        title: first + ' checks a board order.',
        change: [0.5, 'Delivery moved ' + Math.abs(diff) + ' days ' + (diff > 0 ? 'later.' : 'earlier.')],
        art: (t) => (
          <>
            <div className="filmCall leftCall calendar">
              <DateTile date={old} />
              <b>Order</b>
              {t > 0.42 && <Scratch type="cross" />}
            </div>
            {t > 0.36 && (
              <div className="filmCall rightCall calendar">
                <DateTile date={newDate} />
                <b>Supplier</b>
                <Scratch type="loop" />
              </div>
            )}
          </>
        ),
      },
      {
        layer: 'Buyer',
        title: 'Walter flags the changed date.',
        seconds: 5.35,
        icon: 'clock',
        walk: {
          start: [home, network],
          steps: [
            press(0, who(buyer.name)),
            see(1.15, '.profileQuote'),
            press(2.41, issue),
            see(3.52, '.promiseReview .proof'),
          ],
        },
      },
      {
        layer: 'Buyer',
        title: 'Walter drafts a split delivery request.',
        seconds: 7.6,
        icon: 'mail',
        change: [0.56, first + ' decides whether to send.'],
        art: (t) =>
          t > 0.39 ? (
            <Envelope
              progress={fraction(t, 0.39, 1)}
              buyer={buyer.name}
              supplier={supplier.contact || supplier.name}
            />
          ) : null,
        walk: {
          start: [home, network, who(buyer.name), issue],
          steps: [see(0, '[data-tour="supplier"]'), see(1.3, '.draftStatus')],
        },
      },
    )
  }
  beats.push({ layer: 'Review', title: 'Ready for receiving.', seconds: 5.8, shot: 'complete' })
  return { beats, draftId }
}
function Finish({ h, draftId, exit }: { h: Handoff; draftId?: string; exit: Exit }) {
  return (
    <div className="outro">
      <div className="signature">
        <Mark />
        <Scratch type="burst" />
      </div>
      <h1>Walter</h1>
      <div className="handoffActions">
        <button onClick={() => exit({ kind: 'handoff' })}>
          <Ink name="parcel" />
          Receiving checks
          <ArrowRight size={16} />
        </button>
        {draftId && (
          <button onClick={() => exit({ kind: 'case', id: draftId })}>
            <Ink name="mail" />
            Buyer draft
            <ArrowRight size={16} />
          </button>
        )}
      </div>
      <button className="packet" onClick={() => exportPacket(h)}>
        <Download size={15} />
        Download handoff
      </button>
      <small>AI procurement for manufacturers · Per-plant subscription</small>
    </div>
  )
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
  const time = useRef(0)
  const [chapterRun, restart] = useState(0)
  const { beats, draftId } = useMemo(
    () => (snapshot ? storyline(snapshot.h, snapshot.data) : { beats: [], draftId: undefined }),
    [snapshot],
  )
  const now = beats[idx]
  const last = idx === beats.length - 1
  const go = useCallback((i: number) => {
    time.current = 0
    setElapsed(0)
    setIdx(i)
    restart((n) => n + 1)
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
    let previous = performance.now(),
      lastDraw = 0,
      frame = 0
    const step = (ms: number) => {
      const delta = Math.min(Math.max(0, ms - previous) / 1000, 0.22) * speed
      previous = ms
      if (!document.hidden) time.current = Math.min(1, time.current + delta / now.seconds)
      if (time.current >= 1) {
        if (last) {
          setRunning(false)
          setEnded(true)
          setElapsed(now.seconds)
        } else go(idx + 1)
        return
      }
      if (ms - lastDraw > 38) {
        setElapsed(time.current * now.seconds)
        lastDraw = ms
      }
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [idx, now, running, speed, last, go])
  const h = snapshot?.h
  const t = now ? elapsed / now.seconds : 0
  const caption = now?.change && t >= now.change[0] ? now.change[1] : now?.title
  return (
    <dialog
      ref={dialog}
      className={'film ' + (!running ? 'paused ' : '') + (now?.walk ? 'walking ' : '') + (now?.shot || '')}
      aria-label="Walter guided demo"
      onCancel={() => exit()}
      onKeyDown={(e) => {
        if (!now) return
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
        {now && (
          <span className="chapterName" key={now.layer}>
            {now.layer}
          </span>
        )}
        {now?.simulation && <b className="simPill">Simulation</b>}
        <button className="leave" onClick={() => exit()} aria-label="Exit demo">
          <X size={20} />
        </button>
      </div>
      {now && h ? (
        <>
          <Suspense fallback={null}>
            <Cinema shot={now.shot} h={h} time={time} />
          </Suspense>
          <Guide walk={now.walk} scene={chapterRun} time={elapsed} playing={running} />
          <div className="inking" key={chapterRun}>
            {last ? <Finish h={h} draftId={draftId} exit={exit} /> : now.art?.(t)}
          </div>
          {!last && (
            <div className="oneLine" key={caption} aria-live="polite">
              {now.icon && <Ink name={now.icon} />} <h1>{caption}</h1>
            </div>
          )}
          <div className="player">
            <div className="controls">
              <button onClick={() => go(Math.max(idx - 1, 0))} aria-label="Previous scene" disabled={!idx}>
                <ChevronLeft size={19} />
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
                <ChevronRight size={19} />
              </button>
            </div>
            <div className="chapters">
              {beats.map(({ title }, i) => (
                <button
                  key={i}
                  aria-label={'Scene ' + (i + 1) + ' · ' + title}
                  title={title}
                  aria-current={i === idx ? 'step' : undefined}
                  onClick={() => go(i)}
                >
                  <i style={{ transform: 'scaleX(' + (i === idx ? t : i < idx ? 1 : 0) + ')' }} />
                </button>
              ))}
            </div>
            <span className="clock">
              {clock(progress)} / {clock(total)}
            </span>
            <button
              className="speed"
              onClick={() => setSpeed(speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1)}
              aria-label="Playback speed"
            >
              {speed}×
            </button>
          </div>
        </>
      ) : (
        <div className="waiting">
          <Ink name="parcel" />
          {error || 'Matching records…'}
          {error && <button onClick={() => exit()}>Return to Walter</button>}
        </div>
      )}
    </dialog>
  )
}
