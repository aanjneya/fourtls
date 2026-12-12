import React, { useState, useEffect } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  Anchor,
  ClipboardCheck,
  Scale,
  FileText,
  Ship,
  ShieldAlert,
  LockKeyhole,
  ArrowLeftRight,
  Info,
  ChevronRight,
  ChevronDown,
  CheckCircle2,
} from 'lucide-react'
import { Title, Mark, Source, Badge, Modal } from './UI'
import { dong, imp, fmt, fmtDate, partName, names, money, pct } from './logic.mjs'
import { position, priorityLines, requestPriority, draftOptions } from './bargaining.mjs'

const modes = [
  ['evidence', 'Evidence only'],
  ['model', 'Test a fallback'],
  ['outage', 'Port outage'],
]
export function Bargain({ data, go, choose, setChoice, setActor, select, demo, view, write, focusTarget }) {
  const [mode, setMode] = useState('evidence'),
    [weight, setWeight] = useState(50),
    [floor, setFloor] = useState(5.65)
  const [copy, setCopy] = useState(''),
    [topic, setTopic] = useState(''),
    [busy, setBusy] = useState(false)
  const active = demo ? view : mode
  const result = position(data, {
    simulate: active === 'model',
    outage: active === 'outage',
    weight: weight / 100,
    floor,
  })
  const { c, state, ceiling, price, offers } = result
  const s = c.s,
    lines = priorityLines(s),
    pricing = state === 'model' || state === 'noDeal'
  const jump = (t) => {
    select(dong)
    setActor('Buyer')
    go('desk', t)
  }
  const model = (o) => {
    setActor('Buyer')
    choose(dong, imp)
    setChoice({ price: o.price, rate: o.rate })
  }
  const draft = (t) => {
    setTopic(t)
    setCopy(t === 'trial' ? draftOptions(result) : requestPriority(s))
  }
  async function pass() {
    if (busy || !copy.trim()) return
    setBusy(true)
    const success = await write({
      actor: 'Buyer',
      type: 'change',
      topic,
      supplier: dong,
      text: copy.trim(),
      reference:
        topic === 'trial' ? 'Illustrative options · unverified capacity' : '12 Dec · supplier planning reply',
      options:
        topic === 'trial' && copy === draftOptions(result)
          ? offers.map(({ rate, price, lines }) => ({ rate, price, lines }))
          : [],
      lines: topic === 'trial' ? [] : lines.map(({ po, line }) => ({ po, line })),
    })
    setBusy(false)
    if (success) {
      select(dong)
      setActor('Supplier')
      go('desk', topic === 'trial' ? 'trial' : 'priority')
    }
  }
  return (
    <>
      <Title
        sub="Acme ↔ Dongguan · 2027 impellers"
        side={
          <div className="seg mode">
            {modes.map(([id, label]) => (
              <button key={id} className={id === active ? 'active' : ''} onClick={() => setMode(id)}>
                {label}
              </button>
            ))}
          </div>
        }
      >
        One-to-one negotiation
      </Title>
      <div className="bargainGrid">
        <div className="stack">
          <section className="panel section" data-tour="batna">
            <div className="between wrap">
              <div className="eyebrow">01 / Best alternative · BATNA</div>
              <Badge tone={pricing ? '' : 'orange'}>{pricing ? 'Simulated only' : 'Evidence required'}</Badge>
            </div>
            <h2>{state === 'outage' ? 'Both routes depend on Yantian' : 'Keep existing orders in place'}</h2>
            <p>
              Without a new deal, preserve all open orders and defer the extra {fmt(c.quantity)} units. No
              replacement volume has been secured.
            </p>
            <div className="pathTrace">
              <div>
                <Mark id={dong} size={29} />
                <b>Dongguan</b>
              </div>
              <div>
                <Mark id={c.rival.id} size={29} />
                <b>{names[c.rival.id]}</b>
              </div>
              <svg viewBox="0 0 100 80" preserveAspectRatio="none">
                <path
                  d="M0 19 C58 19 34 40 100 40 M0 61 C58 61 34 40 100 40"
                  fill="none"
                  vectorEffect="non-scaling-stroke"
                  stroke="currentColor"
                  strokeDasharray="4 4"
                  strokeWidth="1.6"
                />
              </svg>
              <div className={state === 'outage' ? 'port disrupted' : 'port'}>
                <Anchor size={18} />
                {state === 'outage' ? 'Blocked' : 'Yantian'}
              </div>
            </div>
            <p>
              {state === 'outage'
                ? 'A second supplier cannot bypass a shared closure. Get a booking, transit reference, customs plan, ETA and final truck slot.'
                : c.b.quoteReview?.held
                  ? c.b.quoteReview.reason + ' Fallback prices are hypothetical.'
                  : 'ProRotor’s last PO was ' +
                    money(c.b.currency, c.b.price) +
                    '. Verify spare capacity, revision, terms and delivery before trusting it as an alternative.'}
            </p>
            {c.b.quoteReview?.held && (
              <button className="textbtn" onClick={() => go('paths', imp)}>
                Review blocked quote <ArrowRight size={15} />
              </button>
            )}
            <button
              className="textbtn"
              onClick={() => {
                select(state === 'outage' ? dong : c.rival.id)
                setActor('Buyer')
                go('desk', state === 'outage' ? 'route' : 'trial')
              }}
            >
              {state === 'outage' ? 'Review route evidence' : 'Request capacity evidence'}
              <ArrowRight size={15} />
            </button>
          </section>
          <section className="panel section" data-tour="priority">
            <div className="between wrap">
              <div className="eyebrow">Existing order recovery</div>
              <Badge tone="green">Supplier reply · 12 Dec</Badge>
            </div>
            <h3>Planning can review two lines</h3>
            <p>
              Dongguan confirmed the revised schedule. Goods at sea are unaffected. Earlier slots and a second
              route remain unconfirmed.
            </p>
            {demo && focusTarget === 'priority' ? (
              <div className="draftPreview">{requestPriority(s)}</div>
            ) : (
              lines.map((r) => (
                <div key={r.po} className="between wrap">
                  <div>
                    <b>
                      PO {r.po} · {r.line}
                    </b>
                    <small>{fmt(r.qty)} impellers</small>
                  </div>
                  <span className="buttons">
                    {fmtDate(r.old)}
                    <ArrowRight size={14} />
                    <b className="warningText">{fmtDate(r.new)}</b>
                  </span>
                </div>
              ))
            )}
            <button className="secondary" disabled={!lines.length} onClick={() => draft('priority')}>
              <FileText size={16} />
              Draft priority request
            </button>
          </section>
        </div>
        <div className="stack">
          <section className="panel section" data-tour="game">
            <div className="between wrap">
              <div className="eyebrow">02 / Nash bargaining</div>
              <Badge tone="neutral">
                <LockKeyhole size={12} />
                Buyer assumptions
              </Badge>
            </div>
            {pricing ? (
              <>
                <div className="dealCard">
                  <div className="between wrap">
                    <span>At 95% on time</span>
                    <span className="mono">CNY / UNIT</span>
                  </div>
                  <strong>{price == null ? 'No mutual gain' : price.toFixed(2)}</strong>
                  <div className="splitBar">
                    {price != null ? (
                      <>
                        <div style={{ width: ((price - floor) / (ceiling - floor)) * 100 + '%' }} />
                        <i />
                      </>
                    ) : null}
                  </div>
                  <div className="between">
                    <div>
                      Assumed floor <b>{floor.toFixed(2)}</b>
                    </div>
                    <div>
                      Break-even <b>{ceiling.toFixed(3)}</b>
                    </div>
                  </div>
                </div>
                <div className="two">
                  {[
                    ['Assumed supplier floor', floor, 5, 6.6, 0.01, setFloor],
                    ['Buyer weight', weight, 20, 80, 5, setWeight],
                  ].map(([label, v, min, max, step, set]) => (
                    <label key={label} className="slider">
                      <div className="between">
                        <b>{label}</b>
                        <strong>{min === 5 ? v.toFixed(2) : v + '%'}</strong>
                      </div>
                      <input
                        aria-label={label}
                        type="range"
                        min={min}
                        max={max}
                        step={step}
                        value={v}
                        onChange={(e) => set(+e.target.value)}
                        style={{ '--progress': (100 * (v - min)) / (max - min) + '%' }}
                      />
                    </label>
                  ))}
                </div>
                <small>
                  Assume spare capacity at ProRotor’s latest PO price. Dongguan’s minimum is hypothetical.
                </small>
                <details className="settings">
                  <summary>How the split works</summary>
                  <p>
                    We test each cent above the assumed floor and below Acme’s {ceiling.toFixed(4)} break-even
                    price. We maximize the weighted product of each side’s gain over its alternative. The weight is
                    a scenario choice.
                  </p>
                  <p>
                    ProRotor’s comparison cost is {c.ref.toFixed(4)} per unit. Allow {money('CNY', c.penalty)} per
                    late unit per day. At 95% reliability, Dongguan adds {(c.ref - ceiling).toFixed(4)} per unit.
                    Neither number is a signed quote.
                  </p>
                </details>
              </>
            ) : (
              <>
                <div className="dealCard">
                  <div className="between">
                    <span>Credible walk-away price</span>
                    <Scale size={23} />
                  </div>
                  <strong>Undetermined</strong>
                  <span>Additional capacity is unverified</span>
                </div>
                <p>
                  {state === 'outage'
                    ? 'Withdraw the price comparison while both suppliers depend on the disrupted port.'
                    : 'An old unit price cannot tell us what we can buy today. Model the bargaining range only if a supplier can take the work.'}
                </p>
                <button
                  className="primary"
                  onClick={() => (state === 'outage' ? jump('route') : setMode('model'))}
                >
                  {state === 'outage' ? 'Check route requirements' : 'Simulate verified capacity'}{' '}
                  <ArrowRight size={15} />
                </button>
              </>
            )}
          </section>
          <section className="panel section" data-tour="options">
            <div className="between wrap">
              <div className="eyebrow">03 / Offer design</div>
              <Badge>Supplier choice</Badge>
            </div>
            {offers.length ? (
              <>
                <h3>{offers.length > 1 ? 'Same buyer cost, different promises' : 'One viable package'}</h3>
                <p>Trade weekly forecasts for a delivery target Dongguan can sustain.</p>
                <div className="bundleGrid">
                  {offers.map((o) => (
                    <button
                      key={o.rate}
                      onClick={() => model(o)}
                      className={o.rate === 95 ? 'central' : ''}
                      title="Open in Sourcing"
                    >
                      <div className="between">
                        <b>{o.lines} / 20</b>
                        <ArrowUpRight size={16} />
                      </div>
                      <strong>{o.price.toFixed(2)}</strong>
                      <small>CNY per unit</small>
                      <span>{o.cost.toFixed(3)} adjusted</span>
                    </button>
                  ))}
                </div>
                <small>
                  Select a package to model its impact. Adjusted costs match within one cent under the delay
                  assumption.
                </small>
                <button className="primary" onClick={() => draft('trial')}>
                  Review {offers.length > 1 ? 'options' : 'option'} together <ArrowRight size={15} />
                </button>
              </>
            ) : state === 'noDeal' ? (
              <>
                <h3>Pause the deal</h3>
                <p>
                  No cent price benefits both parties under these assumptions. Ask about forecast stability, lead
                  time or batch size before reopening the price.
                </p>
                <button className="secondary" onClick={() => jump('trial')}>
                  Review non-price terms <ArrowRight size={15} />
                </button>
              </>
            ) : (
              <>
                <h3>Ask for a feasible commitment first</h3>
                <p>
                  Start with the two lines Dongguan offered to check. Invite a counterproposal. Keep today’s
                  recovery separate from next year’s volume.
                </p>
                <div className="notice">
                  <ShieldAlert size={18} />
                  <span>
                    Do not use the unverified fallback as leverage or describe potential business as lost sales.
                  </span>
                </div>
                <button className="textbtn" onClick={() => draft('priority')} disabled={!lines.length}>
                  Review a draft <ArrowRight size={15} />
                </button>
              </>
            )}
          </section>
        </div>
      </div>
      {copy !== null && topic && (
        <Modal close={() => setTopic('')}>
          <div className="eyebrow">Buyer review · Dongguan</div>
          <h2>{topic === 'trial' ? 'Offer a choice' : 'Request a planning review'}</h2>
          <textarea
            rows={9}
            maxLength={1400}
            aria-label="Request draft"
            value={copy}
            onChange={(e) => setCopy(e.target.value)}
          />
          <small>
            Pass a local draft to the supplier view. No external email, booking or commercial commitment.
          </small>
          <button disabled={busy || !copy.trim()} className="primary" onClick={pass}>
            Pass to shared desk <ArrowRight size={16} />
          </button>
        </Modal>
      )}
    </>
  )
}
