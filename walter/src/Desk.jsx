import React, { useState, useEffect } from 'react'
import {
  ArrowRight,
  ArrowDown,
  ArrowUpRight,
  Waypoints,
  PackageOpen,
  MessageSquare,
  StickyNote,
  ClipboardList,
  Factory,
  Check,
  LockKeyhole,
  Clock3,
  Ship,
  MessagesSquare,
  Send,
  ShieldCheck,
  ArrowLeftRight,
  FileCheck2,
  Download,
  FileText,
  Calendar,
  ChevronRight,
  Route,
  Paperclip,
  CalendarDays,
  HandCoins,
  History,
} from 'lucide-react'
import { Mark, Source, Badge, Title, Tile } from './UI'
import { fmt, fmtDate, fmtTime, pct, partName, names, dong, imp, short } from './logic.mjs'
import { feedback } from './answers'
import { priorityLines, requestPriority } from './bargaining.mjs'
import { watch } from './trial.mjs'
export function Sides({ actor, setActor, s }) {
  return (
    <div className="seg actor" aria-label="Perspective">
      {['Buyer', 'Supplier'].map((a) => (
        <button key={a} className={actor === a ? 'active' : ''} onClick={() => setActor(a)}>
          <Mark id={a === 'Buyer' ? 'ACME' : s.id} size={22} />
          {a === 'Buyer' ? 'Client · Acme' : 'Supplier · ' + names[s.id]}
        </button>
      ))}
    </div>
  )
}
export function Desk({ data, s, select, go, view, events, write, actor, setActor, choose, drawer, demo }) {
  const rev = s.revisions.find((x) => x.mid === imp) || s.revisions[0]
  const base = rev || s.open[0]
  const [which, setWhich] = useState(view.startsWith('order-') ? view.slice(6) : base?.po + '-' + base?.line)
  useEffect(() => setWhich(view.startsWith('order-') ? view.slice(6) : base?.po + '-' + base?.line), [s.id, view])
  const rec = [...s.revisions, ...s.open].find((r) => r.po + '-' + r.line === which) || base
  const [message, setMessage] = useState('')
  const quote = view.startsWith('quote-') ? view.slice(6) : null
  const isRoute = view === 'route',
    isTrial = view === 'trial',
    isPriority = view === 'priority' && s.id === dong
  const isBuyer = actor === 'Buyer',
    op = s.parts.find((p) => p.annual)
  const issue = quote ? view : isPriority ? 'priority' : isRoute ? 'route' : isTrial ? 'trial' : which
  const list = events.filter((e) => e.payload.supplier === s.id && e.payload.topic === issue)
  const ask = feedback[s.id]
  const plan = [...list].reverse().find((e) => e.payload.type === 'offer')?.payload?.plan
  const started = plan && list.find((e) => e.payload.type === 'trial' && e.payload.forPlan === plan.id)?.payload
  const observed = data.history[0].observed_at.slice(0, 10)
  const monitor = started && watch(s, plan, started.start, observed)
  const offerSet = [...list].reverse().find((e) => e.payload.options?.length)?.payload
  const startWatch = () =>
    write({
      actor: 'Buyer',
      type: 'trial',
      topic: 'trial',
      supplier: s.id,
      forPlan: plan.id,
      start: observed,
      text:
        'Local observation started on ' +
        observed +
        ' for ' +
        partName(plan.material) +
        '. No order or vendor status change.',
    })
  const [route, setRoute] = useState({}),
    [kind, setKind] = useState('change')
  const fields = ['Carrier & booking', 'Vessel or flight', 'Hamburg ETA', 'Truck slot', 'Customs & cutoff']
  const last = list.at(-1)?.payload
  const pending = last && last.actor !== actor
  const askDraft = quote
    ? 'Please include unit price, currency, shipping terms, available quantity and quote expiry for ' + quote + '.'
    : isTrial && s.id === 'SUP-0029'
      ? 'Could you confirm your spare impeller capacity per week, applicable revision, delivered quote, independent route and earliest available delivery in writing? Existing commitments stay unchanged. This is a feasibility question only.'
      : isPriority
        ? requestPriority(s)
        : isRoute
          ? 'Please provide a carrier booking, sailing or flight reference, Hamburg ETA, customs cutoff and a truck slot for the alternate route. We will reply within two working days.'
          : isTrial
            ? 'Acme proposes a rolling forecast and a two-working-day response window. Please confirm the delivery target, available capacity and the trial start date. All terms remain subject to review.'
            : rec
              ? `Please confirm PO ${rec.po}, line ${rec.line} (${fmt(rec.qty)} × ${partName(rec.mid)}). Our current date is ${rec.new || rec.date}. Please attach written allocation and the reason for any change. Acme will review the update within two working days.`
              : 'Please share the updated schedule and supporting evidence.'
  const [reference, setReference] = useState('')
  useEffect(() => {
    setMessage('')
    setReference('')
    setKind('change')
    setRoute({})
  }, [actor, which, s.id, view])
  const submit = async () => {
    if (!message.trim()) return
    const ok = await write({
      actor,
      type: isRoute ? 'route' : kind,
      topic: issue,
      supplier: s.id,
      po: rec && !quote && !isTrial && !isRoute && !isPriority ? rec.po : null,
      line: !quote && !isTrial && !isRoute && !isPriority ? rec?.line : null,
      text: message.trim(),
      reference,
      fields: isRoute ? route : null,
      ...(isRoute && last?.checkRef && !isBuyer ? { replyTo: last.checkRef, mid: last.mid } : {}),
    })
    if (ok) {
      setMessage('')
      setReference('')
      setActor(isBuyer ? 'Supplier' : 'Buyer')
    }
  }
  return (
    <>
      <Title sub="One record for dates, evidence and decisions." side={<Sides {...{ actor, setActor, s }} />}>
        Shared desk
      </Title>
      <div className="deskGrid">
        <aside className="panel deskList">
          <div className="sidepad">
            <div className="eyebrow">Relationship</div>
            <select
              aria-label="Partner"
              value={s.id}
              onChange={(e) => {
                select(e.target.value)
                setActor('Buyer')
                go('desk', 'dates')
              }}
            >
              {data.suppliers.map((x) => (
                <option key={x.id} value={x.id}>
                  {names[x.id]}
                </option>
              ))}
            </select>
          </div>
          {[
            [<CalendarDays />, 'dates', 'Delivery promises'],
            ...s.parts
              .filter((p) =>
                events.some((e) => e.payload.supplier === s.id && e.payload.topic === 'quote-' + p.mid),
              )
              .map((p) => [<HandCoins />, 'quote-' + p.mid, partName(p.mid) + ' quote']),
            ...(s.id === dong ? [[<ClipboardList />, 'priority', 'Priority review']] : []),
            [<Route />, 'route', 'Alternate route'],
            [<HandCoins />, 'trial', 'Volume trial'],
          ].map(([icon, k, title]) => (
            <button key={k} className={'lineLink ' + (view === k ? 'active' : '')} onClick={() => go('desk', k)}>
              {icon}
              {title}
              <ChevronRight size={15} />
            </button>
          ))}
          <div className="sidepad">
            <div className="eyebrow">What each side needs</div>
            <div className="requestLine">
              <Mark size={30} />
              <div>
                <b>Acme</b>
                <p>
                  {isRoute
                    ? 'A booked route through to the Hamburg dock.'
                    : 'Original dates and written evidence for every change.'}
                </p>
              </div>
            </div>
            <div className="requestLine">
              <Mark size={30} id={s.id} />
              <div>
                <b>{names[s.id]}</b>
                <p>{ask.ask}</p>
              </div>
            </div>
          </div>
        </aside>
        <div className="stack">
          <section className="panel section" data-tour="joint">
            <div className="between wrap">
              <div className="eyebrow">
                {quote
                  ? 'Quotation'
                  : isPriority
                    ? 'Planning review'
                    : isRoute
                      ? 'Route recovery'
                      : isTrial
                        ? 'Conditional offer'
                        : 'Order timeline'}
              </div>
              <Badge tone="neutral">
                <LockKeyhole size={12} />
                Shared workspace
              </Badge>
            </div>
            {quote ? (
              <>
                <h2>{partName(quote)} quote</h2>
                <p>{quote} · Confirm freight, capacity and validity before a price comparison.</p>
              </>
            ) : isPriority ? (
              <>
                <h2>Two lines for production planning</h2>
                <p>
                  Dongguan is willing to assess priority. The current dates remain in force until an earlier slot
                  is confirmed in writing.
                </p>
                <div className="factRows">
                  {priorityLines(s).map((r) => (
                    <div key={r.po}>
                      <span>
                        PO {r.po} · {r.line} · {fmt(r.qty)} units
                      </span>
                      <b>
                        {fmtDate(r.old)} → {fmtDate(r.new)}
                      </b>
                    </div>
                  ))}
                </div>
                <Source data={data} match="revised_schedule" title="Revised schedule" />
              </>
            ) : isRoute ? (
              <>
                <h2>One route, five checks</h2>
                <p>
                  Raj needs evidence to the Hamburg dock. A new sailing alone cannot establish that the revised
                  delivery will arrive on time.
                </p>
                <div className="routeFields">
                  {fields.map((q, i) => (
                    <label key={q}>
                      <span>{q}</span>
                      <input
                        aria-label={q}
                        value={route[q] || ''}
                        placeholder={last?.fields?.[q] || 'Pending'}
                        onChange={(e) => setRoute({ ...route, [q]: e.target.value })}
                      />
                    </label>
                  ))}
                </div>
                <small>
                  {fields.filter((k) => route[k]?.trim()).length} of 5 fields entered · Logistics must verify the
                  supporting booking. No reroute has been made.
                </small>
              </>
            ) : isTrial ? (
              <>
                <h2>
                  {plan
                    ? fmt(plan.incremental_units) +
                      ' additional ' +
                      partName(plan.material).toLowerCase() +
                      ' units'
                    : 'Propose a two-way trial'}
                </h2>
                <p>
                  {plan
                    ? `A conditional ${plan.currency} ${plan.price.toFixed(2)} per unit. ${plan.trial.required} of the next 20 original delivery promises, reviewed over at least eight weeks. No volume has been awarded.`
                    : 'Offer a predictable forecast in return for dependable dates. Acme can review extra volume once performance is verified.'}
                </p>
                <div className="pledges">
                  <div>
                    <div className="buttons">
                      <Mark size={34} />
                      <b>Acme offers</b>
                    </div>
                    <strong>2 working days</strong>
                    <small>Proposed response deadline and weekly forecast updates</small>
                  </div>
                  <div>
                    <div className="buttons">
                      <Mark id={s.id} size={34} />
                      <b>{names[s.id]} target</b>
                    </div>
                    <strong>{plan ? plan.trial.required : 19} / 20 on time</strong>
                    <small>Proposed target · minimum 8 weeks and written capacity</small>
                  </div>
                </div>
                {offerSet && !isBuyer && (
                  <div className="buttons wrap">
                    {offerSet.options.map((o) => (
                      <button
                        key={o.rate}
                        className="secondary"
                        onClick={() => {
                          setKind('response')
                          setMessage(
                            'For review, we prefer CNY ' +
                              o.price.toFixed(2) +
                              ' per unit at ' +
                              o.lines +
                              ' of 20 on time. Can we agree the forecast window before confirming written capacity?',
                          )
                        }}
                      >
                        {o.price.toFixed(2)} · {o.lines}/20
                      </button>
                    ))}
                  </div>
                )}
                {plan && isBuyer && !monitor && (
                  <button className="secondary" onClick={startWatch}>
                    <CalendarDays size={16} />
                    Track future receipts locally
                  </button>
                )}
                {monitor && (
                  <div className="notice">
                    <History size={17} />
                    <div>
                      <b>
                        {monitor.review
                          ? monitor.passed
                            ? 'Target met · buyer review'
                            : 'Target missed · review causes'
                          : 'Observation in progress'}
                      </b>
                      <p>
                        {monitor.met} on time · {monitor.settled} of 20 reconciled · {monitor.waiting} awaiting
                        evidence · {monitor.days} days elapsed
                      </p>
                      <small>
                        First 20 new lines after {fmtDate(started.start, true)}. Review after 56 days and complete
                        receipts. No automatic award.
                      </small>
                    </div>
                  </div>
                )}
                {op && (
                  <button className="textbtn" onClick={() => choose(s.id, plan?.material || op.mid)}>
                    Model the terms <ArrowRight size={15} />
                  </button>
                )}
              </>
            ) : rec ? (
              <>
                <div className="between wrap">
                  <h2>{partName(rec.mid)}</h2>
                  <select aria-label="Order line" value={which} onChange={(e) => setWhich(e.target.value)}>
                    {s.open.map((r) => (
                      <option key={r.po + r.line} value={r.po + '-' + r.line}>
                        PO {r.po} · {r.line}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="track">
                  {[
                    ['Buyer requested', rec.requested, 'Purchase order'],
                    ['First observed', rec.old || rec.date, 'Archived schedule'],
                    ['Current promise', rec.new || rec.date, rec.days ? '+' + rec.days + ' days' : 'Unchanged'],
                    ['Goods received', null, 'Awaiting posting'],
                  ].map(([a, b, c], i) => (
                    <div key={a} className={i === 2 && rec.days ? 'shifted' : i === 3 ? 'future' : ''}>
                      <i />
                      <p>{a}</p>
                      <strong>{b ? fmtDate(b, true) : 'Pending'}</strong>
                      <small>{c}</small>
                    </div>
                  ))}
                </div>
                <div className="between wrap">
                  <small>
                    {fmt(rec.qty)} units · {rec.mid} · Source dates, responsibility unassigned
                  </small>
                  <Source
                    data={data}
                    match={rec.days && s.id === dong ? 'revised_schedule' : 'purchase_orders_2025'}
                    title="Check source"
                  />
                </div>
              </>
            ) : (
              <p>No open orders in this snapshot.</p>
            )}
          </section>
          <section className="panel section handoff" data-tour="handoff">
            <div className="between">
              <div className="eyebrow">Shared history</div>
              <Badge tone={last ? 'green' : 'neutral'}>
                {pending ? 'Your review' : last ? 'Waiting for the other side' : 'Open'}
              </Badge>
            </div>
            {list.length === 0 && (
              <div className="notice">
                <MessageSquare size={19} />
                <span>Start with an evidence request. Only the buyer can send external mail.</span>
              </div>
            )}
            {list.map(({ payload: e, hash }) => (
              <div className="event" key={hash}>
                <Mark id={e.actor === 'Supplier' ? s.id : 'ACME'} size={34} />
                <div>
                  <div className="buttons">
                    <b>{e.actor === 'Supplier' ? names[s.id] : 'Acme'}</b>
                    <Badge tone="neutral">{e.type === 'offer' ? 'Proposed terms' : e.type}</Badge>
                    <small>
                      {fmtDate(e.created)} · {fmtTime(e.created)}
                    </small>
                  </div>
                  <p>{e.text}</p>
                  {e.fields &&
                    Object.entries(e.fields).map(
                      ([k, v]) =>
                        v && (
                          <small key={k}>
                            {k} · {v}
                          </small>
                        ),
                    )}
                  {e.reference && <small>Evidence reference · {e.reference}</small>}
                  <div className="mono digest">{hash.slice(0, 14)}</div>
                </div>
              </div>
            ))}
            <div className="compose">
              <div className="between wrap">
                <div className="buttons">
                  <Mark size={25} id={isBuyer ? 'ACME' : s.id} />
                  <b>As {isBuyer ? 'Acme' : names[s.id]}</b>
                </div>
                {isBuyer ? (
                  <button className="textbtn" onClick={() => setMessage(askDraft)}>
                    Draft request <FileText size={14} />
                  </button>
                ) : isTrial ? (
                  <button
                    className="textbtn"
                    onClick={() => {
                      setKind('response')
                      setMessage(
                        'We could consider the option of [price and service level] if Acme can provide [forecast window]. We can reserve [units per week] from [date], subject to written confirmation.',
                      )
                    }}
                  >
                    Draft counterproposal <FileText size={14} />
                  </button>
                ) : null}
              </div>
              <textarea
                rows={3}
                value={message}
                maxLength={1400}
                aria-label="Shared note"
                placeholder={
                  isBuyer ? 'Request evidence or propose a change…' : 'Reply, clarify capacity or dispute a date…'
                }
                onChange={(e) => setMessage(e.target.value)}
              />
              <div className="buttons wrap">
                <input
                  maxLength={150}
                  className="grow"
                  placeholder="Evidence reference (optional)"
                  aria-label="Evidence reference"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                />
                {!isRoute && (
                  <select aria-label="Record type" value={kind} onChange={(e) => setKind(e.target.value)}>
                    <option value="change">Propose change</option>
                    <option value="dispute">Dispute record</option>
                    <option value="response">Clarify</option>
                  </select>
                )}
                <button
                  disabled={!message.trim() || /\[[^\]]+\]/.test(message)}
                  className="primary"
                  onClick={submit}
                >
                  Pass to {isBuyer ? names[s.id] : 'Acme'} <ArrowRight size={15} />
                </button>
              </div>
            </div>
            <small>
              Local review only. No email, SAP write or binding approval. A disagreement adds evidence without
              rewriting either party’s original record.
            </small>
          </section>
        </div>
      </div>
    </>
  )
}
