import React, { useState, useEffect } from 'react'
import { ArrowRight, ArrowUpRight, Download, ChevronRight, Settings2, CheckCircle2 } from 'lucide-react'
import { Source, Badge, Mark, Title, Modal } from './UI'
import { fmt, pct, names, partName, dong, imp, money, short } from './logic.mjs'
import { transition } from './paths.mjs'
import { download } from './Evidence'
import { askForTerms } from './quotes.mjs'
import { SourcingReview } from './SourcingReview'

export function Sourcing(props) {
  return props.demo || props.data.offline ? <SourcingReplay {...props} /> : <SourcingReview {...props} />
}

function SourcingReplay({ data, events, go, choose, select, view, write, setActor, remember }) {
  const options = [...new Set(data.suppliers.flatMap((x) => x.parts.map((p) => p.mid)))]
  const [mid, pick] = useState(options.includes(view) ? view : imp)
  const [params, change] = useState({ points: 10, cost: 0, hours: 0, rate: 0, monthly: 0, freight: null })
  const [editing, edit] = useState(false),
    [open, show] = useState(false)
  useEffect(() => remember(mid), [mid])
  const path = transition(data, events, mid, params)
  const { s, p, r, b, share, units, blocked, reason, port, flags, risk, lead, oneOff, ongoing, gross, net } = path
  const [copy, setCopy] = useState(null)
  const pickPart = (id) => {
    pick(id)
    setCopy(null)
    change({ points: 10, cost: 0, hours: 0, rate: 0, monthly: 0, freight: null })
  }
  const selector = (
    <select
      className="routeSelect"
      aria-label="Source part"
      value={mid}
      onChange={(e) => pickPart(e.target.value)}
    >
      {options.map((x) => (
        <option key={x} value={x}>
          {partName(x)}
        </option>
      ))}
    </select>
  )
  if (!r)
    return (
      <>
        <Title sub="Check supply before moving any orders.">Sourcing paths</Title>
        <div className="panel section">
          {selector}
          <h2>{names[s.id]} is the only listed source</h2>
          <p>No qualified comparison is available for this part. Keep the existing orders and check capacity.</p>
          <div className="buttons wrap">
            <button
              className="primary"
              onClick={() => {
                select(s.id)
                setActor('Buyer')
                go('desk', 'quote-' + mid)
              }}
            >
              Prepare quote request <ArrowRight size={15} />
            </button>
            <button className="secondary" onClick={() => go('home', mid)}>
              See supply route
            </button>
          </div>
        </div>
      </>
    )
  const { quote, priceAtShare } = path
  const ccy = p.currency
  const update = (k, v) => change((o) => ({ ...o, [k]: v }))
  const offer = () => {
    const plan = {
      part: mid,
      snapshot: data.id,
      assumptions: params,
      source: s.id,
      candidate: r.id,
      proposedUnits: units,
      risk,
      reason,
      leadDays: lead,
      currency: ccy,
      netInYearOne: net,
      grossPriceDifference: blocked ? null : gross,
      retainedOpenUnits: p.qty + b.qty,
      approvalRequired: true,
      quote,
      priceAtShare,
    }
    download('Walter-path-' + mid + '.json', JSON.stringify(plan, null, 2))
  }
  const compare = (id) => {
    setActor('Buyer')
    choose(id, mid)
  }
  const draft =
    copy ??
    (quote?.held
      ? askForTerms(r, b, units)
      : 'Hi ' +
        r.person +
        ', could you quote an additional ' +
        fmt(units) +
        ' ' +
        partName(mid) +
        ' units for the 2027 planning period? Please include weekly capacity, applicable revision, total cost delivered to Hamburg, lead time and an independent route. No award or order is authorized.')
  const request = async () => {
    if (!draft.trim()) return
    if (
      await write({
        type: 'change',
        actor: 'Buyer',
        topic: 'quote-' + mid,
        mid,
        supplier: r.id,
        text: draft.trim(),
        reference: quote?.path,
        summary: 'Capacity & quote request',
      })
    ) {
      select(r.id)
      setActor('Supplier')
      go('desk', 'quote-' + mid)
    }
  }
  const action =
    mid === imp ? (
      <button
        className="secondary"
        onClick={() => {
          select(dong)
          go('negotiation')
        }}
      >
        Open one-to-one negotiation <ArrowUpRight size={15} />
      </button>
    ) : null
  return (
    <>
      <Title sub="Keep current orders. Test future volume." side={action}>
        Sourcing paths
      </Title>
      <div className="pathPage panel section">
        <div className="between wrap">
          {selector}
          <div className="seg mode">
            {[
              [0, 'Keep split'],
              [10, 'Move 10%'],
              [20, 'Move 20%'],
            ].map(([n, t]) => (
              <button
                key={n}
                className={params.points === n ? 'active' : ''}
                onClick={() => {
                  setCopy(null)
                  update('points', n)
                }}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
        <div className="pathColumns" data-tour="paths">
          <div className="stack">
            {[
              [s, p, -share],
              [r, b, share],
            ].map(([x, y, d]) => (
              <button
                key={x.id}
                className="candidate"
                onClick={() => {
                  select(x.id)
                  go('profiles', 'contact')
                }}
              >
                <div className="between">
                  <div className="buttons">
                    <Mark id={x.id} size={36} />
                    <b>{names[x.id]}</b>
                  </div>
                  <div className="buttons">
                    {pct(y.share, 0)} <ArrowRight size={14} />
                    <strong>{pct(y.share + d, 0)}</strong>
                  </div>
                </div>
                <div className="allocationLine">
                  <span style={{ width: pct(y.share + d) }} />
                </div>
                <div className="between">
                  <small>
                    {money(y.currency, y.price)} · {y.basis}
                  </small>
                  <small>
                    {y.samples.n < 5 ? 'Limited history' : pct(y.samples.rate, 0) + ' on time'} · {y.rateDays}d
                  </small>
                </div>
              </button>
            ))}
            <div className="between">
              <button className="textbtn" onClick={() => compare(r.id)}>
                Model supplier offer <ArrowRight size={15} />
              </button>
              <button className="textbtn" onClick={() => go('home', mid)}>
                See routes <ArrowRight size={15} />
              </button>
            </div>
          </div>
          <section className="pathImpact">
            <div className="between">
              <span className="eyebrow">
                {!params.points ? 'Existing plan' : blocked ? 'Check required' : 'Year one · estimate'}
              </span>
              <Badge tone={!params.points ? 'neutral' : risk === 'Moderate' ? '' : 'orange'}>
                {!params.points ? 'Baseline' : blocked ? 'On hold' : risk + ' risk'}
              </Badge>
            </div>
            <h2>
              {!params.points ? 'Keep both shares' : blocked ? 'Hold the switch' : ccy + ' ' + fmt(Math.abs(net))}
            </h2>
            <p>
              {!params.points
                ? 'Keep outstanding orders and request comparable quotes.'
                : blocked
                  ? reason
                  : net >= 0
                    ? (oneOff === 0 ? 'Price gap before setup on ' : 'Estimated net saving on ') +
                      fmt(units) +
                      ' units'
                    : 'Additional cost on ' + fmt(units) + ' units'}
            </p>
            {quote?.held && (
              <>
                <div className="buttons wrap">
                  <Source data={data} match={quote.path} title="2027 quote" />
                  <Source data={data} match={quote.change} title="Engineering change" />
                </div>
                {quote.reviewed && (
                  <div className="factRows">
                    <div>
                      <span>
                        Rev {quote.quoted} · {pct(quote.currentShare, 0)} / {pct(quote.minimumShare, 0)}+
                      </span>
                      <b>
                        {money(quote.currency, quote.currentPrice)} / {money(quote.currency, quote.tierPrice)}
                      </b>
                    </div>
                    <div>
                      <span>
                        At {pct(b.share + share, 0)} · rev {quote.quoted}
                      </span>
                      <b>
                        {quote.expired
                          ? 'Expired'
                          : priceAtShare == null
                            ? 'No quoted tier'
                            : money(quote.currency, priceAtShare)}
                      </b>
                    </div>
                    <div>
                      <span>New rev {quote.required} orders</span>
                      <b>Needs a fresh quote</b>
                    </div>
                  </div>
                )}
              </>
            )}
            {!quote?.held && (
              <div className="factRows">
                <div>
                  <span>Lead time on moved volume</span>
                  <b>
                    {params.points && !blocked
                      ? lead === 0
                        ? 'Same'
                        : Math.abs(lead) + ' days ' + (lead > 0 ? 'faster' : 'slower')
                      : '—'}
                  </b>
                </div>
                <div>
                  <span>Switching overhead</span>
                  <b>{params.points ? money(ccy, oneOff) : '—'}</b>
                </div>
                <div>
                  <span>Admin time saved / year</span>
                  <b>{params.points ? params.monthly * 12 - params.hours : 0} h</b>
                </div>
              </div>
            )}
            <button className="textbtn" onClick={() => edit(true)}>
              <Settings2 size={15} /> Edit costs & assumptions
            </button>
          </section>
        </div>
        {params.points > 0 && (
          <>
            <div className="between wrap">
              <h3>
                {blocked
                  ? 'Resolve before switching'
                  : net <= 0
                    ? 'Keep current split pending a better quote'
                    : 'Start with a capacity check'}
              </h3>
              <button className="textbtn" onClick={offer}>
                Export plan <Download size={15} />
              </button>
            </div>
            <div className="nextPath">
              {[
                [
                  '01',
                  'Check the offer',
                  blocked ? 'Confirm release and terms.' : 'Get written capacity and a landed quote.',
                ],
                ['02', 'Test a small lot', 'Verify 20 lines over at least 8 weeks.'],
                ['03', 'Review the split', 'Keep ' + fmt(p.qty + b.qty) + ' open units intact.'],
              ].map(([num, title, detail]) => (
                <div key={num}>
                  <span className="mono">{num}</span>
                  <div>
                    <b>{title}</b>
                    <small>{detail}</small>
                  </div>
                </div>
              ))}
            </div>
            <div className="between wrap">
              <small>
                {quote?.held
                  ? 'Keep existing orders. Both sources use Yantian.'
                  : blocked
                    ? 'No currency conversion or release.'
                    : reason}{' '}
                {oneOff === 0 && 'Setup costs default to zero.'}
              </small>
              <button className="primary" onClick={() => (blocked && !quote?.held ? edit(true) : show(true))}>
                {quote?.held
                  ? 'Review correction request'
                  : blocked
                    ? 'Review assumptions'
                    : 'Review quote request'}{' '}
                <ArrowRight size={15} />
              </button>
            </div>
          </>
        )}
      </div>
      {editing && (
        <Modal close={() => edit(false)}>
          <div className="eyebrow">Cost model · {ccy}</div>
          <h2>Switching assumptions</h2>
          {[
            ['cost', 'Setup and qualification cost'],
            ['hours', 'One-time staff hours'],
            ['rate', 'Staff cost / hour'],
            ['monthly', 'Monthly admin hours saved'],
            ['freight', 'Additional freight & duty per new unit'],
          ].map(([k, title]) => (
            <label key={k} className="between">
              {title}
              <input
                style={{ width: '105px' }}
                type="number"
                step={k === 'freight' ? '.01' : '1'}
                min={k === 'freight' ? -1000 : 0}
                placeholder="Unknown"
                value={params[k] ?? ''}
                onChange={(e) =>
                  update(
                    k,
                    e.target.value === '' && k === 'freight'
                      ? null
                      : Math.min(1e8, Math.max(k === 'freight' ? -1000 : 0, +e.target.value)),
                  )
                }
              />
            </label>
          ))}
          <small>
            Year one = moved units × (old price − new price − incremental freight) + annual labor saved − setup and
            staff costs. Assumes quoted prices remain available. No interruption losses assumed. Lead time uses
            catalog days.
          </small>
          <small>
            High risk means a common origin, a confirmed supplier discrepancy or below 80% on time for the part.
            Other feasible paths stay moderate until capacity is verified.
          </small>
          <button className="primary" onClick={() => edit(false)}>
            Update estimate <ArrowRight size={15} />
          </button>
        </Modal>
      )}
      {open && (
        <Modal close={() => show(false)}>
          <h2>Check with {r.person}</h2>
          <p>
            Request a quote for {fmt(units)} additional units with written capacity, revision, landed cost, timing
            and an independent route.
          </p>
          <textarea
            aria-label="Quote request"
            rows={7}
            maxLength={1800}
            value={draft}
            onChange={(e) => setCopy(e.target.value)}
          />
          <small>Local supplier view only. Nothing is emailed or purchased.</small>
          <button className="primary" disabled={!draft.trim()} onClick={request}>
            Pass to {names[r.id]} <ArrowRight size={15} />
          </button>
        </Modal>
      )}
    </>
  )
}
