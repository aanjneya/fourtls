import React, { useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  MoveRight,
  RefreshCcw,
  ShieldAlert,
  ChevronRight,
  RotateCcw,
  Sparkles,
  Info,
  LockKeyhole,
  ArrowLeftRight,
  FileText,
  CheckCircle2,
  ScanLine,
  CalendarCheck2,
  CircleAlert,
  CircleCheck,
  Target,
  Handshake,
} from 'lucide-react'
import { Title, Source, Mark, Badge, Modal, Tile } from './UI'
import { fmt, pct, fmtDate, fmtTime, short, contest, partName, names, dong, imp, packet, money } from './logic.mjs'
import { Sides } from './Desk'
import Part from './Part'

function Slider({ label, value, min, max, step, onChange, format, ident }) {
  return (
    <label className="slider">
      <div className="between">
        <b>{label}</b>
        <strong>{format(value)}</strong>
      </div>
      <input
        aria-label={label}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(+e.target.value)}
        style={{ '--progress': (100 * (value - min)) / (max - min) + '%' }}
      />
      <div className="between">
        <small>{format(min)}</small>
        <small>{format(max)}</small>
      </div>
    </label>
  )
}
export function Lab({ data, s, mid, actor, setActor, choose, choice, setChoice, go, write, toast, demo }) {
  const c = contest(data, s.id, mid, choice)
  const [math, setMath] = useState(false),
    [saving, setSaving] = useState(false)
  const buyer = actor === 'Buyer'
  const needsBasis = c?.different && !c?.landed
  const invalidTarget = c && (!c.quantity || c.target < 0.01)
  const review = c?.p.quoteReview || c?.b.quoteReview
  const hold = needsBasis || invalidTarget
  const products = data.suppliers.flatMap((x) => x.parts.filter((p) => p.annual).map((p) => ({ p, x })))
  const send = async () => {
    if (!c || !c.wins || saving) return
    setSaving(true)
    try {
      const plan = packet(data, c, new Date().toISOString(), 'WT-' + Date.now().toString(36).toUpperCase())
      if (review?.held) plan.quoteReview = review
      let text = buyer
        ? plan.request
        : `Proposal for review · ${fmt(c.quantity)} additional ${partName(mid).toLowerCase()} units at ${money(c.p.currency, c.price)}. Target ${plan.trial.required} of 20 on time over at least eight weeks, subject to written capacity and a rolling forecast. No commitment.`
      if (await write({ actor, type: 'offer', topic: 'trial', supplier: s.id, plan, text })) {
        go('desk', 'trial')
        setActor(buyer ? 'Supplier' : 'Buyer')
      }
    } finally {
      setSaving(false)
    }
  }
  const set = (k, v) => setChoice((x) => ({ ...x, [k]: v }))
  return (
    <>
      <Title sub="Test the terms that could earn the next order." side={<Sides {...{ actor, setActor, s }} />}>
        Sourcing
      </Title>
      {s.id === dong && mid === imp && buyer && (
        <button className="textbtn" style={{ marginBottom: 15 }} onClick={() => go('negotiation')}>
          Open one-to-one negotiation <ArrowRight size={14} />
        </button>
      )}
      <div className="labgrid">
        <div className="stack">
          <div className="partsHero">
            <div className="partTitle">
              <span className="eyebrow">2027 sourcing round</span>
              <h2>{partName(mid)}</h2>
              <p>{mid} · Illustrative model</p>
              <div className="partNumber">
                {fmt(c?.p.annual || 0)} <span>units / year</span>
              </div>
            </div>
            <Part mid={mid} />
          </div>
          <section className="panel section">
            <div className="between">
              <div className="eyebrow">{buyer ? 'Select supplier and material' : 'Your proposal'}</div>
              <button className="textbtn" onClick={() => setChoice({})}>
                <RotateCcw size={14} /> Reset
              </button>
            </div>
            <div className="buttons">
              <Mark id={s.id} size={39} />
              <select
                aria-label="Supplier and component"
                className="grow"
                value={s.id + '|' + mid}
                onChange={(e) => choose(...e.target.value.split('|'))}
              >
                {products
                  .filter((o) => buyer || o.x.id === s.id)
                  .map(({ p, x }) => (
                    <option key={x.id + p.mid} value={x.id + '|' + p.mid}>
                      {names[x.id]} · {partName(p.mid)}
                    </option>
                  ))}
              </select>
            </div>
            {c && !c.blocked && (
              <>
                <Slider
                  label="Unit price"
                  value={c.price}
                  min={Math.max(0.01, Math.min(+(c.p.price * 0.62).toFixed(2), c.priceOnly))}
                  max={+(c.p.price * 1.2).toFixed(2)}
                  step={0.01}
                  format={(n) => money(c.p.currency, n)}
                  onChange={(v) => set('price', v)}
                />
                <Slider
                  label="On-time delivery"
                  value={c.rate}
                  min={0}
                  max={100}
                  step={1}
                  format={(n) => pct(n / 100, n % 1 ? 1 : 0)}
                  onChange={(v) => set('rate', v)}
                />
                {buyer && (
                  <details className="settings">
                    <summary>Cost and delivery assumptions</summary>
                    <Slider
                      label="Cost per late unit per day"
                      value={c.penalty}
                      min={0}
                      max={1}
                      step={0.05}
                      format={(n) => money(c.p.currency, n)}
                      onChange={(v) => set('penalty', v)}
                    />
                    <p>
                      Illustrative delay cost. Unobserved charges default to zero. Adjust both freight estimates to
                      a common delivered basis.
                    </p>
                    {['ownAdj', 'refAdj'].map((k, i) => (
                      <label className="between" key={k}>
                        {names[i ? c.rival.id : s.id]} · other costs per unit
                        <input
                          type="number"
                          step=".01"
                          min="0"
                          max="25"
                          value={choice[k] || 0}
                          onChange={(e) =>
                            setChoice((x) => ({
                              ...x,
                              [k]: Math.max(0, Math.min(+e.target.value, 25)),
                              landed: false,
                            }))
                          }
                        />
                      </label>
                    ))}
                    {c.different && (
                      <label className="buttons">
                        <input
                          type="checkbox"
                          checked={c.landed}
                          onChange={(e) => set('landed', e.target.checked)}
                        />
                        Compare these assumed costs on a common basis
                      </label>
                    )}
                  </details>
                )}
              </>
            )}
          </section>
        </div>
        {c && !c.blocked ? (
          <section className="panel offerPane section" data-tour={buyer ? 'offer' : 'target'}>
            <div className="between wrap">
              <div className="eyebrow">{buyer ? 'Sourcing decision' : 'Your growth opportunity'}</div>
              <Badge tone={c.wins ? 'green' : 'neutral'}>
                {c.wins ? 'Competitive scenario' : 'Illustrative scenario'}
              </Badge>
            </div>
            {review?.held && <small>Simulation only · {review.reason}</small>}
            <div className="offerNumber">
              <strong>
                {c.p.currency}{' '}
                {invalidTarget || hold
                  ? '—'
                  : buyer
                    ? fmt(Math.abs(c.saving))
                    : short(c.wins ? c.revenue : c.potential)}
              </strong>
              <p>
                {hold
                  ? 'Review cost assumptions'
                  : buyer
                    ? (c.saving > 0 ? 'Modeled buyer advantage' : 'Modeled extra cost') +
                      ' vs ' +
                      names[c.rival.id]
                    : c.wins
                      ? 'Modeled additional sales at these terms'
                      : 'Potential additional sales at target terms'}
              </p>
            </div>
            <div className="allocation">
              <div className="between">
                <b>Annual share</b>
                <div>
                  {pct(c.p.share, 0)} <ArrowRight size={14} /> <strong>{pct(c.p.share + c.step, 0)}</strong>
                </div>
              </div>
              <div className="volumeBar">
                <i style={{ width: pct(c.p.share) }} />
                <i className={c.wins ? 'won' : ''} style={{ width: pct(c.step) }} />
              </div>
              <div className="between">
                <small>{fmt(c.p.annual * c.p.share)} current plan</small>
                <span>+{fmt(c.quantity)} units</span>
              </div>
            </div>
            <div className="factRows">
              <div>
                <span>Latest order · {c.p.po}</span>
                <b>{money(c.p.currency, c.p.price)}</b>
              </div>
              <div>
                <span>On time for this part</span>
                <b>
                  {c.p.samples.on} / {c.p.samples.n} · {pct(c.p.samples.rate)}
                </b>
              </div>
              {buyer && (
                <div>
                  <span>{names[c.rival.id]} · other open PO</span>
                  <b>
                    {money(c.b.currency, c.b.price)} · {c.b.basis}
                  </b>
                </div>
              )}
              {buyer && (
                <div>
                  <span>Unit price gap before other costs</span>
                  <b className={c.price > c.b.price ? 'warningText' : ''}>
                    {c.price > c.b.price ? '+' : ''}
                    {pct(c.price / c.b.price - 1)}
                  </b>
                </div>
              )}
            </div>
            {c.different && (
              <div className="notice orange">
                <ShieldAlert size={18} />
                <span>
                  Different delivery terms. Freight and duties need review. Price comparison is provisional.
                </span>
              </div>
            )}
            <div className={'strategy ' + (c.wins ? 'win' : '')}>
              <div className="buttons">
                {c.wins ? <CheckCircle2 size={18} /> : <Target size={18} />}
                <b>
                  {hold
                    ? 'Further review required'
                    : c.wins
                      ? 'Ready for a performance trial'
                      : 'A path to more volume'}
                </b>
              </div>
              <p>
                {invalidTarget
                  ? 'No positive target price or eligible volume under these assumptions.'
                  : needsBasis
                    ? 'The buyer must review the delivery adjustments under cost assumptions before proposing a trial.'
                    : c.wins
                      ? `Test ${Math.ceil(c.rate / 5 - 1e-8)} of 20 delivery promises over at least eight weeks. Acme offers weekly forecasts and a two-day response window.`
                      : `Offer ${money(c.p.currency, c.target)} at ${c.goalRate}% on time. ${c.priceOnly > 0 ? 'At the historical delivery rate, the modeled price ceiling is ' + money(c.p.currency, c.priceOnly) + '.' : 'Price alone cannot close this gap.'}`}
              </p>
              {!hold && !c.wins && (
                <button
                  className="textbtn"
                  data-tour="solve"
                  onClick={() => setChoice((x) => ({ ...x, price: c.target, rate: c.goalRate }))}
                >
                  Apply target terms <ArrowRight size={15} />
                </button>
              )}
            </div>
            <div className="buttons wrap">
              {buyer && (
                <button className="secondary" onClick={() => setMath(true)}>
                  <Info size={15} />
                  See math
                </button>
              )}
              <button
                className="primary grow"
                disabled={saving || hold}
                onClick={() => (c.wins ? send() : setChoice((x) => ({ ...x, price: c.target, rate: c.goalRate })))}
              >
                {hold
                  ? 'Check assumptions'
                  : !c.wins
                    ? 'Find competitive terms'
                    : buyer
                      ? 'Propose trial'
                      : 'Pass offer to Acme'}
                <ArrowRight size={16} />
              </button>
            </div>
            <small>
              {buyer && c.wins && <>Modeled edge of {money(c.p.currency, c.saving)} over the alternative. </>}
              Potential gross sales only. Extra capacity and alternative pricing remain unverified. No award or
              lost sale.
            </small>
          </section>
        ) : (
          <section className="panel section">
            <div className="eyebrow">Evidence gate</div>
            <ShieldAlert size={38} color="#c5782d" />
            <h2>Qualification required</h2>
            <p>
              One supplier is conditional and the offers use different currencies. An FX rate, a written release
              and enough deliveries for a fair comparison are missing. Walter cannot propose a volume transfer.
            </p>
            <Source data={data} match="v3.3_change_sheet" title="Review PP-07 change effective 14 Dec" />
            <button className="secondary" onClick={() => go('desk')}>
              Request evidence <ArrowRight size={15} />
            </button>
          </section>
        )}
      </div>
      {math && (
        <Modal close={() => setMath(false)}>
          <div className="eyebrow">Model card · {partName(mid)}</div>
          <h2>Why this allocation?</h2>
          <p>
            Compare the next 20 percentage points of annual volume against the other listed source. Both keep at
            least 20%. Existing 2027 open commitments stay in place.
          </p>
          <div className="factRows">
            <div>
              <span>2027 planning volume</span>
              <b>{fmt(c.p.annual)}</b>
            </div>
            <div>
              <span>Extra units tested</span>
              <b>{fmt(c.quantity)}</b>
            </div>
            <div>
              <span>Already open for {names[s.id]}</span>
              <b>{fmt(c.p.qty)}</b>
            </div>
            <div>
              <span>Remaining on selected plan</span>
              <b>{fmt(c.residual)}</b>
            </div>
          </div>
          <p>
            Unit cost = price + extra freight and duty + late probability × average days late when delayed ×
            assumed cost of {money(c.p.currency, c.penalty)} per late unit per day.
          </p>
          <div className="factRows">
            <div>
              <span>
                {names[s.id]} · {c.p.basis}
              </span>
              <b>{c.cost.toFixed(4)}</b>
            </div>
            <div>
              <span>
                {names[c.rival.id]} · {c.b.basis}
              </span>
              <b>{c.ref.toFixed(4)}</b>
            </div>
            <div>
              <span>{c.saving > 0 ? 'Modeled advantage' : 'Modeled disadvantage'}</span>
              <b>{money(c.p.currency, Math.abs(c.saving))}</b>
            </div>
          </div>
          <p>
            Historical late deliveries averaged {c.p.samples.lateDays.toFixed(2)} days late for this part. We apply
            a line-level rate to units and hold late severity constant. A stated target has to be tested. The
            supplier’s future pricing, route availability and capacity are unconfirmed.
          </p>
          <Source data={data} match="memo_2027" title="Sourcing memo" />
          <Source data={data} match="purchase_orders_2025" title="Order export" />
        </Modal>
      )}
    </>
  )
}
