import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  MousePointer2,
  Download,
  Pause,
  Play,
  RotateCcw,
  X,
} from 'lucide-react'
import { Mark } from '../Handoff'
import { api, current, day, filename, num, type Atlas } from '../data'
import { context, initial, allocate, money, days, type Inputs, type Case } from './strategy'
import { Stage, Analysis, phrases, sample, vague, type SceneProps } from './Scenes'
import './negotiation.css'

const steps = ['Letter', 'Supplier', 'Route', 'Volume', 'Reply', 'Timing', 'Decision']
const lengths = [12, 8, 9, 10, 12, 12, 15]
// Each beat points at the live control or record. Time in seconds, element, horizontal anchor.
const cuesByStep: [number, string, number][][] = [
  [
    [0.5, '.wn-pin.a1', 0.88],
    [3.3, '.wn-figure', 0.88],
    [6.5, '.wn-statement mark', 0.75],
    [10.5, '.wn-action', 0.82],
  ],
  [
    [0.4, '.wn-pin.a0', 0.85],
    [2.5, '.wn-pin.a2', 0.85],
    [4.9, '.wn-pin.a1', 0.8],
    [6.8, '.wn-action', 0.8],
  ],
  [
    [0.2, '.wn-stop.first', 0.94],
    [1.5, '.wn-stop.second', 0.94],
    [2.8, '.wn-stop.port', 0.75],
    [5.3, '.wn-figure', 0.6],
    [7.8, '.wn-action', 0.83],
  ],
  [
    [0.4, '.wn-rail', 0.52],
    [2.7, '.wn-figure', 0.64],
    [4.65, '.wn-action', 0.83],
    [6.2, '.wn-share input', 0.34],
    [8.65, '.wn-action', 0.83],
  ],
  [
    [0.1, '.wn-examples button', 0.9],
    [2.2, '.wn-reveal blockquote', 0.88],
    [5.6, '.wn-examples button+button', 0.9],
    [7.7, '.wn-summary div:last-child', 0.9],
    [9.1, '.wn-reveal blockquote', 0.89],
    [11, '.wn-action', 0.85],
  ],
  [
    [0.2, '.wn-dates button:nth-child(2)', 0.68],
    [2.8, '.wn-inside input', 0.25],
    [5.5, '.wn-inside input', 0.98],
    [7, '.wn-item', 0.9],
    [8.3, '.wn-item:last-of-type', 0.88],
    [9.8, '.wn-examples button', 0.84],
    [11, '.wn-action', 0.8],
  ],
  [
    [0.2, '.wn-sheets button', 0.84],
    [3.3, '.wn-sheets button:nth-child(2)', 0.85],
    [6.35, '.wn-sheets button:nth-child(3)', 0.86],
    [8.4, '.wn-footnote', 0.89],
  ],
]
function Proof({ data, c, e, back }: SceneProps & { back: () => void }) {
  const versions = current(data)
  const originals = [
    c.letter,
    c.agreement,
    c.memo,
    c.change?.source,
    c.renewal?.source,
    ...new Set(c.routes.flatMap((s) => s.sources)),
    ...c.prior.map((x) => x.source),
    ...new Set(c.exposure.map((s) => s.source)),
  ]
  const files = originals.flatMap((s) => versions.find((v) => v.path === s) ?? [])
  function pdf(path: string | null) {
    const file = versions.find((v) => v.path === path)
    return file ? (
      <a href={'/api/atlas/sources/' + file.id} download={filename(file.path)}>
        {filename(file.path)} <Download size={12} />
      </a>
    ) : (
      'Review'
    )
  }
  return (
    <div className="wn-evidence">
      <button className="wn-link" autoFocus onClick={back}>
        <ArrowLeft size={16} />
        Back to the case
      </button>
      <h1>Trace the decision</h1>
      <p>
        {new Set(c.exposure.map((v) => v.order)).size} orders · {e.matched.length} exact confirmations ·{' '}
        {c.currency} {money(e.delta)} potential increase on matched lines. Including unverified orders gives{' '}
        {money(e.total)}. No savings booked.
      </p>
      <div className="wn-docs">
        {files.map((f) => (
          <div key={f.id}>
            {pdf(f.path)}
            <small>
              {f.state === 'review' ? 'Review scan' : 'Original'} · {f.sha256.slice(0, 8)}
            </small>
          </div>
        ))}
      </div>
      <h2>Which order lines match?</h2>
      <p>
        Walter checks the supplier, order, item, part, quantity, unit price, currency and date. Amounts use
        the proposed prices on outstanding quantities.
      </p>
      <div className="wn-table">
        <table>
          <thead>
            <tr>
              {[
                'Order / line',
                'Material',
                'Promised',
                'Units',
                'Change · ' + c.currency,
                'Confirmation',
              ].map((s) => (
                <th key={s}>{s}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {c.exposure.map((row) => (
              <tr key={row.order + '/' + row.line}>
                <td>
                  {row.order} / {row.line}
                </td>
                <td>{row.part}</td>
                <td>{row.date}</td>
                <td>{num(row.quantity)}</td>
                <td>{money(row.difference)}</td>
                <td>{pdf(row.confirmation)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
function Playbook({ data, c, auto, exit }: { data: Atlas; c: Case; auto: boolean; exit: () => void }) {
  const e = useMemo(() => context(c, data), [c, data])
  const [step, setStep] = useState(0),
    [i, set] = useState<Inputs>(() => initial(e)),
    [showProof, inspect] = useState(false)
  const [playing, play] = useState(auto),
    [started, start] = useState(auto),
    [done, finish] = useState(false)
  const [edits, setEdits] = useState<Record<string, string>>({})
  const edit = (key: string, body: string) => setEdits((before) => ({ ...before, [key]: body }))
  const cursor = useRef<HTMLSpanElement>(null)
  const [beat, beatAt] = useState(0)
  const elapsed = useRef(0),
    bar = useRef<HTMLSpanElement>(null),
    box = useRef<HTMLDivElement>(null)
  const pause = () => play(false)
  function scrollTop() {
    box.current?.closest('dialog')?.scrollTo({ top: 0 })
  }
  function jump(n: number) {
    pause()
    start(false)
    finish(false)
    elapsed.current = 0
    setStep(Math.min(steps.length - 1, Math.max(0, n)))
    scrollTop()
  }
  function update(value: Partial<Inputs>) {
    pause()
    start(false)
    finish(false)
    elapsed.current = 0
    set((v) => ({ ...v, ...value }))
  }
  function toggle() {
    if (playing) return pause()
    if (!started || done) {
      elapsed.current = 0
      beatAt(0)
      setStep(0)
      set(initial(e))
      start(true)
      finish(false)
      scrollTop()
    }
    play(true)
  }
  function proof() {
    pause()
    inspect(true)
    scrollTop()
  }
  useEffect(() => {
    if (!playing) return
    // Advance the same controls as the buyer. Never send, download or change customer records.
    const cues: [number, Partial<Inputs>][] =
      step === 2 && e.shared
        ? [[3.6, { closed: true }]]
        : step === 3
          ? [[5.4, { primary: 100 - e.target }]]
          : step === 4
            ? [
                [0.4, { reply: vague, sample: true }],
                [6.3, { reply: sample(c, allocate(c, i).quantity), sample: true }],
              ]
            : step === 5
              ? [
                  [3.1, { offset: c.renewal ? days(c.issued, c.renewal.deadline) + 1 : e.reviewDays }],
                  [6.1, { offset: e.lastDay }],
                  [10.5, { offset: 0 }],
                ]
              : []
    const pulse = step === 0 ? [5] : step === 6 ? [3.9, 6.95, 10.4] : []
    let prev = performance.now(),
      frame = 0
    let previousTarget: Element | null = null
    function tick(t: number) {
      const from = elapsed.current
      if (!document.hidden) elapsed.current += Math.max(0, Math.min(250, t - prev)) / 1000
      prev = t
      for (const [at, value] of cues) if (from < at && elapsed.current >= at) set((v) => ({ ...v, ...value }))
      for (let n = 0; n < pulse.length; n++) if (from < pulse[n] && elapsed.current >= pulse[n]) beatAt(n + 1)
      if (cursor.current && box.current) {
        const cue = cuesByStep[step].filter((x) => x[0] <= elapsed.current).at(-1)
        const target = cue && box.current.querySelector(cue[1])
        if (cue && target && target !== previousTarget) {
          previousTarget = target
          const rect = target.getBoundingClientRect()
          cursor.current.style.transform =
            'translate3d(' + (rect.x + rect.width * cue[2]) + 'px,' + (rect.y + rect.height * 0.74) + 'px,0)'
          cursor.current.style.opacity = '1'
          cursor.current.firstElementChild?.getAnimations().forEach((x) => {
            x.cancel()
            x.play()
          })
        }
      }
      if (bar.current)
        bar.current.style.transform = 'scaleX(' + Math.min(1, elapsed.current / lengths[step]) + ')'
      if (
        from < lengths[step] * 0.56 &&
        elapsed.current >= lengths[step] * 0.56 &&
        matchMedia('(max-width: 800px)').matches
      ) {
        box.current
          ?.querySelector('.wn-analysis')
          ?.scrollIntoView({
            block: 'end',
            behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
          })
      }
      if (elapsed.current >= lengths[step]) {
        elapsed.current = 0
        if (step === steps.length - 1) {
          play(false)
          finish(true)
        } else {
          beatAt(0)
          setStep(step + 1)
          scrollTop()
        }
      } else frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing, step, c])
  useEffect(() => {
    const key = (ev: KeyboardEvent) => {
      if (ev.target instanceof HTMLTextAreaElement || ev.target instanceof HTMLInputElement) return
      if (showProof) return
      if (ev.code === 'Space' && !(ev.target instanceof HTMLButtonElement)) {
        ev.preventDefault()
        toggle()
      }
      if (ev.code === 'ArrowRight') jump(step + 1)
      if (ev.code === 'ArrowLeft') jump(step - 1)
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  })
  useEffect(() => {
    const target = box.current?.querySelector<HTMLElement>('.wn-tabs button[aria-current]')
    if (target?.parentElement) {
      const row = target.parentElement
      row.scrollLeft +=
        target.getBoundingClientRect().left -
        row.getBoundingClientRect().left -
        (row.clientWidth - target.clientWidth) / 2
    }
  }, [step, showProof])
  const props = {
    data,
    c,
    e,
    i,
    step,
    update,
    jump,
    proof,
    pause,
    playing,
    beat: started && !done ? beat : -1,
    edit,
    edits: playing ? {} : edits,
  }
  const [headline, body] = phrases(props)
  return (
    <div className="wn-wrap" ref={box} data-playing={playing}>
      <div className="wn-bar">
        <button className="wn-logo" onClick={exit}>
          <Mark />
          Walter
        </button>
        <div className="wn-breadcrumb">
          <ChevronRight size={14} /> Negotiation <ChevronRight size={14} /> {e.primary}
        </div>
        {!showProof && (
          <button className="wn-play" onClick={toggle}>
            {playing ? (
              <Pause size={15} fill="currentColor" />
            ) : done ? (
              <RotateCcw size={15} />
            ) : (
              <Play size={14} fill="currentColor" />
            )}
            {playing ? 'Pause' : done ? 'Replay' : started ? 'Resume' : 'Play demo'}
          </button>
        )}
        <button aria-label="Close negotiation" className="wn-exit" onClick={exit}>
          <X size={20} />
        </button>
      </div>
      {showProof ? (
        <Proof
          {...props}
          back={() => {
            inspect(false)
            scrollTop()
          }}
        />
      ) : (
        <>
          <div className="wn-title" key={'title' + step}>
            <div>
              <small>{(step + 1).toString().padStart(2, '0')} / 07　·　The walk-away test</small>
              <h1>{headline}</h1>
            </div>
            <p>{body}</p>
          </div>
          <div className="wn-tabs" aria-label="Negotiation steps">
            {steps.map((s, n) => (
              <button
                key={s}
                onClick={() => jump(n)}
                aria-current={step === n ? 'step' : undefined}
                className={n < step ? 'past' : ''}
              >
                <span>{n + 1}</span>
                {s}
                {step === n && started && (
                  <i>
                    <span key={n} ref={bar} />
                  </i>
                )}
              </button>
            ))}
          </div>
          <div className="wn-layout" data-step={step}>
            <Stage {...props} />
            <Analysis {...props} key={step} />
          </div>
          {playing && (
            <span ref={cursor} aria-hidden="true" className="wn-cursor">
              <i />
              <MousePointer2 size={26} fill="#172c25" color="white" />
            </span>
          )}
          {started && !done && step === 6 && beat === 3 && (
            <div className="wn-end">
              <div>
                <Mark />
                Walter
              </div>
              <h1>
                Test the promise
                <br />
                before you make it.
              </h1>
              <p>Procurement for manufacturers · One subscription per plant</p>
            </div>
          )}
          <div className="wn-bottom">
            <span>
              <i />{' '}
              {step === 6
                ? 'Walter · Manufacturing procurement · Per plant'
                : data.customer.split(' ')[0] +
                  ' · ' +
                  day(c.issued) +
                  ' ' +
                  c.issued.slice(0, 4) +
                  ' · Read-only evidence'}
            </span>
            <button onClick={() => jump(step - 1)} aria-label="Previous step" disabled={step === 0}>
              <ChevronLeft size={18} />
            </button>
            <button onClick={() => jump(step + 1)} aria-label="Next step" disabled={step === 6}>
              <ChevronRight size={18} />
            </button>
          </div>
        </>
      )}
    </div>
  )
}
export default function CaseRoom({ data, auto, exit }: { data: Atlas; auto: boolean; exit: () => void }) {
  const dlg = useRef<HTMLDialogElement>(null)
  const [state, setState] = useState<{ c?: Case | null; error?: string }>({})
  const [retry, again] = useState(0)
  const sourceKey = data.sources[0]?.id
  useEffect(() => {
    const d = dlg.current!
    d.showModal()
    return () => d.close()
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    setState({})
    api<Case | null>('atlas/negotiation', { signal: controller.signal })
      .then((c) => {
        if (!controller.signal.aborted) setState({ c })
      })
      .catch((err) => {
        if (!controller.signal.aborted) setState({ error: err.message })
      })
    return () => controller.abort()
  }, [sourceKey, retry])
  return createPortal(
    <dialog className="wn-room" aria-label="Walter negotiation" ref={dlg} onCancel={exit}>
      {state.c ? (
        <Playbook data={data} c={state.c} auto={auto} exit={exit} />
      ) : (
        <div className="wn-empty">
          <h2>
            {state.error ||
              (state.c === null
                ? 'A price letter, volume plan and qualified second source are needed.'
                : 'Checking orders and supplier evidence…')}
          </h2>
          {state.error && <button onClick={() => again((v) => v + 1)}>Retry</button>}
          <button onClick={exit}>Back to Walter</button>
        </div>
      )}
    </dialog>,
    document.body,
  )
}
