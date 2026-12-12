import { lazy, Suspense, useState } from 'react'
import { ArrowRight, Copy, FileDown, FileText, LockKeyhole, RotateCcw, ShieldAlert } from 'lucide-react'
import { day, num, type Atlas } from '../data'
import {
  type Case,
  type Evidence,
  type Inputs,
  allocate,
  days,
  drafts,
  money,
  partName,
  readReply,
  timeline,
} from './strategy'
import { Routes } from './Routes'
const PumpStage = lazy(() => import('./PumpStage'))

export interface SceneProps {
  c: Case
  e: Evidence
  i: Inputs
  step: number
  beat: number
  update: (next: Partial<Inputs>) => void
  edits: Record<string, string>
  edit: (draft: string, body: string) => void
  jump: (n: number) => void
  proof: () => void
  pause: () => void
  playing: boolean
  data: Atlas
}
export function phrases({ c, e, i, step }: SceneProps) {
  const { valid, pct } = allocate(c, i)
  const clock = timeline(c, i)
  return [
    [
      'Can we say no?',
      e.primary +
        ' wants ' +
        c.increase +
        '% more for ' +
        c.components.length +
        ' parts. Our buyer has until ' +
        day(c.respond) +
        ' to reply.',
    ],
    [
      'Can we move every part?',
      'Simulate losing ' + e.primary + '. Check which parts still have a source for the next order.',
    ],
    [
      e.shared ? 'Two suppliers. One port.' : 'Does our backup have its own route?',
      'Trace the open shipments for ' +
        partName(e.focus.name).toLowerCase() +
        's from both suppliers to the plant.',
    ],
    [
      valid ? 'One plan. No overlap.' : 'What if both say yes?',
      'These are independent negotiation scenarios. Together they would allocate ' +
        pct +
        '% of the annual plan.',
    ],
    [
      'Ask one better question.',
      'Try a supplier reply. Walter checks what it actually covers before the buyer relies on it.',
    ],
    [
      'What does waiting cost?',
      'These pumps need control boards, too. See what happens if the team waits for the impeller quote.',
    ],
    [
      valid ? 'Keep the orders protected.' : 'Resolve the volume conflict.',
      valid
        ? 'Walter has prepared a review for ' +
          e.head +
          '. ' +
          (clock.left < 0
            ? 'The scenario assumes the response window passed.'
            : 'No award or supplier message has been sent.')
        : 'The drafts remain exploratory until both proposed shares fit the same plan.',
    ],
  ][step]
}
export const vague = 'We’ll try to meet that volume. We should be able to ship on time.'
export function sample(c: Case, n: number) {
  return (
    'We can supply ' +
    num(n) +
    ' units annually in ' +
    c.year +
    (c.change ? ' to revision ' + c.change.revision : '') +
    '.'
  )
}

function Allocation({ c, e, i, update }: SceneProps) {
  const a = allocate(c, i)
  return (
    <div className="wn-inside">
      <div className="wn-total">
        <b>
          {a.pct}
          <span>%</span>
        </b>
        <small>
          {num(c.volume)} units
          <br />
          {c.year} demand
        </small>
      </div>
      <div className="wn-rail" aria-hidden="true">
        <i style={{ width: i.primary + '%' }} />
        <i style={{ width: i.alternate + '%' }} />
        {a.pct > 100 && (
          <i className="excess" style={{ left: 100 - i.alternate + '%', width: a.pct - 100 + '%' }} />
        )}
      </div>
      <div className="wn-railHint">
        {a.valid
          ? 'Every unit is counted once.'
          : num(Math.abs(a.gap)) + (a.gap > 0 ? ' units counted twice' : ' units unallocated')}
      </div>
      {(['primary', 'alternate'] as const).map((field, j) => (
        <label className="wn-share" key={field}>
          <span>
            {j ? e.other : e.primary}
            <small>
              {j ? e.otherOwner : e.owner} · {num(j ? a.quantity : a.first)} units
            </small>
          </span>
          <strong>{i[field]}%</strong>
          <input
            aria-label={(j ? e.other : e.primary) + ' share'}
            type="range"
            min={c.floor}
            max={100 - c.floor}
            step={1}
            value={i[field]}
            onChange={(ev) => update({ [field]: Number(ev.currentTarget.value) })}
          />
        </label>
      ))}
      <div className="wn-hint">
        Try each supplier’s share independently. Each must keep at least {c.floor}%.
      </div>
    </div>
  )
}
function Reply({ c, e, i, update, pause }: SceneProps) {
  const { quantity } = allocate(c, i)
  const { tests, soft } = readReply(c, e, i)
  return (
    <div className="wn-inside">
      <div className="wn-replyHead">
        <label htmlFor="wn-text">{e.other} · Reply check</label>
        <small>{i.sample ? 'Simulated reply' : 'Local only'}</small>
      </div>
      <textarea
        id="wn-text"
        maxLength={2400}
        onFocus={pause}
        value={i.reply}
        placeholder="Paste an excerpt from the impeller conversation…"
        onChange={(ev) => update({ reply: ev.target.value, sample: false })}
      />
      <div className="wn-examples">
        <button onClick={() => update({ reply: vague, sample: true })}>Try a vague reply</button>
        <button onClick={() => update({ reply: sample(c, quantity), sample: true })}>
          Try a volume commitment
        </button>
      </div>
      <div className="wn-summary">
        {tests.map((t) => (
          <div key={t.label}>
            <small>{t.label}</small>
            <b className={t.ok ? 'wn-match' : 'wn-unknown'}>{t.detail}</b>
          </div>
        ))}
      </div>
      <div className="wn-hint">
        {soft
          ? 'Tentative wording. No firm commitment extracted.'
          : 'These are text matches for review. Only verified documents can support an award.'}
      </div>
    </div>
  )
}
function Clock({ c, e, i, update }: SceneProps) {
  const t = timeline(c, i),
    r = c.renewal
  const events = [
    ...(c.change ? [{ title: 'New orders need revision ' + c.change.revision, at: c.change.from }] : []),
    ...(r ? [{ title: e.short(r.supplier) + ' · Signed renewal due', at: r.deadline }] : []),
    { title: e.primary + ' · Response due', at: c.respond },
    ...(r ? [{ title: e.short(r.supplier) + ' · Agreement ends', at: r.expires }] : []),
    { title: e.primary + ' · Requested price date', at: c.effective },
  ].sort((a, b) => a.at.localeCompare(b.at))
  return (
    <div className="wn-inside">
      <div className="wn-total">
        <b>{day(t.date)}</b>
        <small>
          {t.date.slice(0, 4)}
          <br />
          Scenario date
        </small>
      </div>
      <input
        type="range"
        aria-label="Days after notice"
        aria-valuetext={t.date}
        min="0"
        max={e.lastDay}
        value={i.offset}
        onChange={(ev) => update({ offset: Number(ev.target.value) })}
      />
      <div className="wn-dates">
        {events.map((row) => (
          <button
            key={row.title}
            className={row.at < t.date ? 'passed' : row.at === t.date ? 'today' : ''}
            onClick={() => update({ offset: Math.max(0, Math.min(e.lastDay, days(c.issued, row.at))) })}
          >
            <span>{day(row.at)}</span>
            <i />
            {row.title}
          </button>
        ))}
      </div>
      <div className="wn-examples">
        <button onClick={() => update({ offset: 0 })}>
          <RotateCcw size={14} /> Reset
        </button>
        <button onClick={() => update({ offset: e.lastDay })}>
          Move past expiry <ArrowRight size={14} />
        </button>
      </div>
    </div>
  )
}

function Plan(p: SceneProps) {
  const { c, e, i, playing, pause } = p
  const [at, select] = useState(0)
  const [copy, setCopy] = useState('')
  const list = drafts(c, e, i)
  const tab = playing ? Math.min(list.length - 1, Math.max(0, p.beat)) : at
  const selected = list[tab] || list[0]
  const { edits, edit } = p
  const body = edits[selected.body] ?? selected.body
  return (
    <div className="wn-inside wn-paper">
      <div className="wn-sheets">
        {list.map((v, k) => (
          <button
            key={v.title}
            aria-pressed={k === tab}
            onClick={() => {
              pause()
              select(k)
              setCopy('')
            }}
          >
            {v.title}
          </button>
        ))}
      </div>
      <div className="wn-note">
        <div>
          <small>For</small>
          <b>{selected.recipient}</b>
        </div>
        <div>
          <small>Owner</small>
          {selected.owner}
        </div>
        <textarea
          aria-label="Editable inquiry"
          value={body}
          onFocus={pause}
          onChange={(ev) => {
            edit(selected.body, ev.target.value)
            setCopy('')
          }}
        />
        <div>
          <small>Draft · Unsent</small>
          <button
            disabled={playing || !body.trim()}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(body)
                setCopy('Copied')
              } catch {
                setCopy('Select text to copy')
              }
            }}
          >
            <Copy size={14} />
            {copy || 'Copy draft'}
          </button>
        </div>
      </div>
    </div>
  )
}
export function Stage(p: SceneProps) {
  const { step, c, e, i, update } = p
  const stage = [
    'Materials · 3D schematic',
    'Supplier outage · Simulation',
    'Shared route · Simulation',
    'Proposed annual shares',
    'Last question',
    'Calendar · No renewal assumed',
    'Supplier inquiries',
  ]
  const tag = [
    'Drag to turn',
    'Drag to turn',
    i.closed ? 'Port closed' : 'Select the port',
    'What if',
    'Rehearsal',
    'What if',
    'For review',
  ]
  const focus = e.focus
  return (
    <div className="wn-stage">
      <div className="wn-kicker">
        <span>
          <i />
          {stage[step]}
        </span>
        <span>{tag[step]}</span>
      </div>
      {step < 2 ? (
        <>
          <Suspense fallback={<div className="wn-fallback">Preparing assembly…</div>}>
            <PumpStage
              out={step === 1}
              verifiedLabels={
                e.one.some((v) => /bracket/i.test(v.name)) && e.one.some((v) => /housing/i.test(v.name))
              }
            />
          </Suspense>
          <div key={step + '-' + p.beat} className="wn-statement">
            {step === 0 && p.beat === 0 && e.head === 'Dr. Maren Vogt' ? (
              <>
                <small>{e.head} · Procurement interview</small>“an overcharge is annoying, a stopped line is a
                board-room problem.”
              </>
            ) : step === 0 ? (
              <>
                <small>Buyer’s proposed reply</small>“We can move <mark>all {c.components.length} parts</mark>{' '}
                to other suppliers.”
              </>
            ) : (
              <>
                <small>Walter’s check · {e.one.length} parts have a single source</small>“We can move{' '}
                <s>all {c.components.length} parts</s>.”{' '}
                <b>Can we move the {partName(focus.name).toLowerCase()}?</b>
              </>
            )}
          </div>
        </>
      ) : step === 2 ? (
        <>
          <Routes c={c} e={e} closed={i.closed} toggle={() => update({ closed: !i.closed })} />
          <div className="wn-statement">
            <small>Observed routes · schematic</small>
            {!e.shared ? (
              'Check origin evidence before assuming a common route.'
            ) : i.closed ? (
              <>
                <s>Two independent routes.</s> Both paths depend on {e.port}.
              </>
            ) : (
              <>
                Both suppliers ship through <mark>{e.port}</mark>.
              </>
            )}
          </div>
        </>
      ) : step === 3 ? (
        <Allocation {...p} />
      ) : step === 4 ? (
        <Reply {...p} />
      ) : step === 5 ? (
        <Clock {...p} />
      ) : (
        <Plan {...p} />
      )}
    </div>
  )
}

export function Analysis(p: SceneProps) {
  const { c, e, i, step, jump, update, proof, playing } = p
  const { gap, quantity, extra, valid } = allocate(c, i)
  const { missed, expired, left, date } = timeline(c, i),
    r = c.renewal
  const answer = readReply(c, e, i)
  const [download, setDownload] = useState(false)
  const rebalance = () => update({ primary: 100 - i.alternate })
  function save() {
    if (!valid || playing) return
    const body = [
      'Walter   /   ' + e.head + '   /   Internal scenario for ' + date,
      'No purchase, price agreement or award. Supplier verification and internal sign-off remain open.',
      e.matched.length +
        ' matched order lines · ' +
        c.currency +
        ' ' +
        money(e.delta) +
        ' proposed increase.',
      e.primary + ' ' + i.primary + '% and ' + e.other + ' ' + i.alternate + '% · Quote comparison only.',
      'Annual demand ' +
        num(c.volume) +
        ' · ' +
        num(quantity) +
        ' units with ' +
        e.other +
        ' including existing POs.',
      e.shared ? 'Check independent transport. Both sources use ' + e.port + '.' : 'Check origin evidence.',
      'Next question for ' + e.other + ' · ' + answer.next,
      'Verify release, freight, duty, lead time and written capacity before any award.',
      ...(r
        ? [
            'Electronics · ' +
              e.short(r.supplier) +
              ' · renewal due ' +
              r.deadline +
              '. Check signed amendments.',
          ]
        : []),
      'INQUIRIES FOR REVIEW · UNSENT',
      ...drafts(c, e, i).flatMap((d) => ['', d.owner + ' → ' + d.recipient, p.edits[d.body] ?? d.body]),
      'Sources',
      c.letter,
      c.memo,
      c.change?.source,
      r?.source,
      c.agreement,
      'Affected orders · amount in ' + c.currency + ' · proposed change · supplier evidence',
      ...c.exposure.map((x) =>
        [x.order + '/' + x.line, x.part, money(x.difference), x.confirmation || 'Review'].join('  '),
      ),
    ]
      .filter(Boolean)
      .join('\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([body], { type: 'text/plain;charset=utf-8' }))
    a.download = 'Walter-review-' + date + '.txt'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    setDownload(true)
  }
  const extraLabel =
    extra === 0
      ? 'Same volume as today'
      : num(Math.abs(extra)) + (extra > 0 ? ' additional units' : ' fewer units')
  const pages = [
    <>
      <h2>{e.mismatch ? 'Aluminium costs on a plastic part?' : 'Check the requested prices'}</h2>
      <p>
        The supplier cites {c.drivers}.{' '}
        {e.mismatch
          ? 'The impeller is reinforced plastic. Walter will ask for the energy cost separately.'
          : 'Check each part against its order and confirmation.'}
      </p>
      <div className="wn-figure">
        <small>{c.currency}</small> {money(e.delta)}
      </div>
      <p>
        Proposed increase on {e.matched.length} of {c.exposure.length} lines confirmed at the earlier prices.
      </p>
      <div className="wn-footnote">
        {c.noticeDays
          ? days(c.issued, c.effective) +
            ' days’ notice vs. ' +
            c.noticeDays +
            ' in the agreement scan. Verify amendments.'
          : 'Check the original agreement and any amendments before responding.'}
      </div>
    </>,
    <>
      <h2>Which parts could move?</h2>
      {c.components.map((row) => (
        <div className="wn-item" key={row.id}>
          <b>{partName(row.name)}</b>
          <span className={row.alternatives.length ? 'caution' : 'blocked'}>
            {!row.alternatives.length
              ? 'No backup'
              : row.alternatives.some((a) => a.status === 'qualified')
                ? 'Check capacity'
                : 'Check release'}
          </span>
        </div>
      ))}
      <p>
        {e.one.some((x) => /bracket/i.test(x.name) && x.products.length === c.products.length)
          ? 'All ' + c.products.length + ' pump models need that bracket. '
          : ''}
        {e.conditional.length
          ? e.short(e.conditional[0].alternatives[0].id) + ' needs release evidence. '
          : ''}
        Test {e.other} for the {partName(e.focus.name).toLowerCase()}.
      </p>
    </>,
    <>
      <h2>{i.closed ? 'Both paths go dark.' : 'Check the backup route'}</h2>
      <div className="wn-figure">
        {c.routes.length} <small>shipments</small>
      </div>
      <p>
        {e.shared
          ? 'Every open shipment for this part from either source lists ' +
            e.port +
            '. Changing vendors alone leaves the port risk in place.'
          : 'No single origin is proven for every shipment. Verify missing or conflicting records.'}
      </p>
      <div className="wn-footnote">
        {i.closed
          ? 'A simulated outage tests future sourcing. Actual shipments are unchanged.'
          : 'Walter counts each shipment once, even when two systems track it.'}
      </div>
    </>,
    <>
      <h2>
        {valid
          ? 'Ready to request quotes'
          : gap > 0
            ? 'Both offers claim the same units'
            : 'Uncovered demand'}
      </h2>
      <div className="wn-figure">{num(valid ? quantity : Math.abs(gap))}</div>
      <p>
        {valid
          ? e.other +
            ' units at ' +
            i.alternate +
            '%. ' +
            extraLabel +
            ' versus the current split. Capacity still needs written proof.'
          : 'units ' +
            (gap > 0 ? 'above the plan if both offers became commitments.' : 'still need an allocation.') +
            ' Keep both quotes open. Walter blocks the review plan until they balance.'}
      </p>
      <div className="wn-footnote">
        {valid
          ? 'One shared volume limit covers both buyers. No orders placed.'
          : 'Proposed fix · keep ' +
            e.other +
            ' at ' +
            i.alternate +
            '% and set ' +
            e.primary +
            ' to ' +
            (100 - i.alternate) +
            '%.'}
      </div>
    </>,
    <>
      <h2>{answer.soft ? 'A promise without proof' : 'The next question'}</h2>
      <blockquote>{answer.next}</blockquote>
      <p>
        {e.usable
          ? num(e.usable) +
            ' units on earlier orders can still use revision ' +
            c.change?.previous +
            '. They do not prove capacity for future orders.'
          : 'Require current drawing and written capacity evidence.'}
      </p>
      <div className="wn-footnote">
        For {e.otherOwner} · {e.other}
      </div>
    </>,
    <>
      <h2>
        {expired
          ? 'Capacity protection lapses'
          : missed
            ? 'Renewal window missed'
            : 'Protect the earliest deadline'}
      </h2>
      {r && (
        <>
          <p>
            {e.short(r.supplier)} supplies control boards for the same pumps. A signed renewal is due by{' '}
            {day(r.deadline)}.
          </p>
          <div className="wn-item">
            <b>Payment</b>
            <span>{expired ? r.fallback : r.current}</span>
          </div>
          <div className="wn-item">
            <b>Price basis</b>
            <span>{expired ? 'List price' : 'Agreement'}</span>
          </div>
          <div className="wn-item">
            <b>Capacity</b>
            <span>{expired ? 'Unreserved' : 'Reserved'}</span>
          </div>
        </>
      )}
      <p>
        {e.primary} ·{' '}
        {left < 0
          ? 'Response window passed. Recheck slots.'
          : left === 0
            ? 'Reply due today.'
            : left + ' days left to reply.'}
      </p>
    </>,
    <>
      <h2>{valid ? 'One internal decision' : 'Conflicting allocations'}</h2>
      <p>
        {valid
          ? 'Review the proposed ' +
            i.primary +
            ' / ' +
            i.alternate +
            ' split as a basis for quotes. Keep current orders separate.'
          : 'Return to the allocation before exporting a plan.'}
      </p>
      <div className="wn-item">
        <b>{e.primary}</b>
        <span>{i.primary}%</span>
      </div>
      <div className="wn-item">
        <b>{e.other}</b>
        <span>{i.alternate}%</span>
      </div>
      <div className="wn-footnote">
        {valid ? <LockKeyhole size={17} /> : <ShieldAlert size={17} />}Award locked. Verify release, route,
        landed cost and written capacity with {e.head}.
      </div>
      {r && (
        <p className="wn-first">
          {missed ? 'Check signed terms with ' : 'First call · '}
          {e.short(r.supplier)}{' '}
          {missed ? 'before relying on reserved capacity.' : 'by ' + day(r.deadline) + '.'}
        </p>
      )}
      <button className="wn-link" onClick={() => jump(0)}>
        <RotateCcw size={15} /> Return to the letter
      </button>
    </>,
  ]
  const closePort = step === 2 && !!e.shared && !i.closed
  const names = [
    'Remove ' + e.primary,
    'Check the route',
    closePort ? 'Simulate port closure' : 'Compare both offers',
    valid ? 'Test a supplier reply' : 'Balance the shares',
    'Advance the calendar',
    'Review the drafts',
    !valid ? 'Resolve the overlap' : download ? 'Download again' : 'Download internal plan',
  ]
  const onAction = () => {
    if (closePort) update({ closed: true })
    else if (step === 3 && !valid) rebalance()
    else if (step === 6) {
      if (valid) save()
      else jump(3)
    } else jump(step + 1)
  }
  return (
    <div className="wn-analysis">
      <div className="wn-sourceRow">
        <span>
          {
            [
              'Price review',
              'Assembly check',
              'Route check',
              'Volume check',
              'Reply check',
              'Deadline check',
              'Buyer review',
            ][step]
          }
        </span>
        <button onClick={proof}>
          <FileText size={14} />
          Evidence
        </button>
      </div>
      <div key={step} className="wn-reveal">
        {pages[step]}
      </div>
      <button
        className={'wn-action ' + (playing ? 'live' : '')}
        disabled={playing && step === 6}
        onClick={onAction}
      >
        {names[step]}
        {step === 6 && valid ? <FileDown size={17} /> : <ArrowRight size={18} />}
      </button>
    </div>
  )
}
