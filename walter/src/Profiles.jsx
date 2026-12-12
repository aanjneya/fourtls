import React, { useState, useEffect } from 'react'
import {
  Clock,
  ArrowRight,
  ArrowUpRight,
  ArrowDown,
  Building2,
  Package,
  MessagesSquare,
  ArrowLeftRight,
  FileCheck2,
  Landmark,
  ChartSpline,
  BookOpen,
  Plane,
  Info,
  Ship,
  Calendar,
  Warehouse,
  ChevronRight,
  ShieldCheck,
  Check,
  CornerDownRight,
  Pencil,
  Factory,
  FileText,
  Handshake,
  ClipboardList,
  Copy,
} from 'lucide-react'
import { Title, Performance, Mark, Badge, Source, Country, Tile, Modal } from './UI'
import { fmt, pct, fmtDate, short, money, names, dong, imp, partName } from './logic.mjs'
import { classify, tags, signals } from './Coach.mjs'
import { Contact, ClientTeam } from './Relationships'
import { feedback } from './answers'
export function Directory({ data, s, select, buyer, go }) {
  return (
    <aside className="panel directory">
      <div className="eyebrow">
        Suppliers <span>06</span>
      </div>
      {data.suppliers.map((x) => (
        <button
          key={x.id}
          onClick={() => {
            select(x.id)
            if (buyer) go('profiles')
          }}
          className={x.id === s.id && !buyer ? 'selected' : ''}
        >
          <Mark id={x.id} size={34} />
          <span>
            {names[x.id]}
            <small>
              {x.city} · {x.country}
            </small>
          </span>
          <i>{x.stats.n < 5 ? '—' : pct(x.stats.rate, 0)}</i>
        </button>
      ))}
    </aside>
  )
}
function Trainer({ data, s, toast, go }) {
  const signal = signals[s.id]
  const [value, setValue] = useState(signal.quote),
    [edits, setEdits] = useState(() => JSON.parse(localStorage.getItem('walter-labels') || '[]'))
  const guess = classify(value, edits)
  const [tag, setTag] = useState(signal.tag)
  const [draft, setDraft] = useState(signal.reply)
  const save = () => {
    const revised = [...edits.filter((e) => e.text !== value), { text: value, tag }]
    localStorage.setItem('walter-labels', JSON.stringify(revised))
    setEdits(revised)
    toast('Example saved to this browser. Model updated.')
  }
  return (
    <div className="stack">
      <div className="two">
        <section className="panel section" data-tour="negotiation">
          <div className="between">
            <div className="eyebrow">Negotiation profile</div>
            <Badge>{signal.tag}</Badge>
          </div>
          <h2>{signal.title}</h2>
          <p>{signal.fact}</p>
          <blockquote>{signal.quote}</blockquote>
          <Source data={data} match={signal.key} title="Open supporting document" />
          {s.id === dong && (
            <button className="primary" onClick={() => go('negotiation')}>
              Check alternatives <ArrowRight size={16} />
            </button>
          )}
        </section>
        <section className="panel section">
          <div className="eyebrow">Buyer response · editable draft</div>
          <h2>Confirm the trade-off</h2>
          <textarea aria-label="Buyer reply" rows={5} value={draft} onChange={(e) => setDraft(e.target.value)} />
          <small>{signal.gate}</small>
          <button
            className="secondary"
            onClick={() =>
              navigator.clipboard
                .writeText(draft)
                .then(() => toast('Draft copied. Nothing sent.'))
                .catch(() => toast('Select and copy the draft manually.'))
            }
          >
            <Copy size={15} />
            Copy draft
          </button>
        </section>
      </div>
      <section className="panel section">
        <div className="between">
          <h3>Teach Walter to recognize a request</h3>
          <Badge tone="neutral">{12 + edits.length} labeled examples</Badge>
        </div>
        <p>
          Edit the sample or paste a supplier message. A local text model matches language to earlier examples. A
          match describes wording and cannot establish intent.
        </p>
        <textarea
          rows={3}
          value={value}
          aria-label="Negotiation example"
          onChange={(e) => {
            setValue(e.target.value)
            const g = classify(e.target.value, edits)
            if (g.tag) setTag(g.tag)
          }}
        />
        <div className="between wrap">
          <div>
            <b>{guess.tag || 'Needs review'}</b>
            <small>
              {guess.tag ? 'Text similarity ' + pct(guess.match, 0) : 'No close example'} · TF-IDF · stored in this
              browser
            </small>
          </div>
          <div className="buttons">
            <select aria-label="Training label" value={tag} onChange={(e) => setTag(e.target.value)}>
              {tags.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <button className="primary" disabled={!value.trim()} onClick={save}>
              Teach example <Check size={16} />
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}
export function Profiles(props) {
  const { data, s, view, select, go, choose, drawer } = props
  const buyer = ['buyer', 'team'].includes(view)
  const [count, setCount] = useState(12)
  const sum = (k) => data.suppliers.reduce((n, r) => n + r.buyer[k], 0)
  const opening = feedback[s.id]
  const total = data.stats.delivered
  return (
    <>
      {!props.embedded && <Title
        sub={buyer ? '1 client · Hamburg, Germany' : '6 suppliers serving Acme'}
        side={
          <button className="secondary" onClick={() => go('desk')}>
            <MessagesSquare size={17} />
            Open shared desk
          </button>
        }
      >
        {buyer ? 'Client workspace' : 'Supplier profiles'}
      </Title>}
      <div className={buyer ? 'clientGrid' : 'profileGrid'}>
        {!buyer && !props.embedded && <Directory {...props} buyer={buyer} />}
        <div className="stack fade" key={s.id + view}>
          <section className="panel profileHead">
            <div className="identity">
              <Mark id={buyer ? 'ACME' : s.id} size={54} />
              <div>
                <h2>{buyer ? 'Acme Corporation' : s.name}</h2>
                <p>
                  {buyer ? (
                    'Hamburg, Germany · Buyer'
                  ) : (
                    <>
                      <Country s={s} /> <i>·</i> {s.category} <i>·</i> {s.id}
                    </>
                  )}
                </p>
              </div>
              <Badge tone={buyer || s.qualification === 'qualified' ? 'green' : 'orange'}>
                <ShieldCheck size={14} />
                {buyer ? 'Plant PLT-HAM' : s.qualification === 'qualified' ? 'Qualified' : 'Conditional'}
              </Badge>
            </div>
            {!buyer && (
              <nav className="tabs">
                {[
                  ['profile', 'Performance'],
                  ['contact', 'People & replies'],
                  ['terms', 'Negotiation'],
                  ['lines', 'Delivery history'],
                ].map(([key, title]) => (
                  <button key={key} className={view === key ? 'active' : ''} onClick={() => go('profiles', key)}>
                    {title}
                  </button>
                ))}
              </nav>
            )}
          </section>
          {buyer ? (
            <>
              {!props.demo && <ClientTeam {...props} />}
              <section className="panel section" data-tour="buyer">
                <div className="between">
                  <div className="eyebrow">How Acme works with suppliers</div>
                  <Badge tone="neutral">All 6 relationships</Badge>
                </div>
                <div className="numbers">
                  <Tile
                    label="Orders with receipts"
                    value={fmt(sum('matched')) + ' / ' + fmt(total)}
                    hint="Matched by supplier, item and part"
                  />
                  <Tile label="Split receipts" value={sum('partial')} hint="More than one receipt per line" />
                  <Tile label="Quantity mismatches" value={sum('diff')} hint="Needs reconciliation" />
                </div>
                <p>
                  Suppliers need to know how much notice a buyer gives them. Walter measures request lead time,
                  tracks changes and preserves the original promises. Payment punctuality and forecast accuracy
                  remain unscored until the source records exist.
                </p>
              </section>
              <section className="panel section">
                <h3>Buyer commitments by relationship</h3>
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Supplier</th>
                        <th>Median notice</th>
                        <th>Request = promise</th>
                        <th>Quantity gaps</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.suppliers.map((r) => (
                        <tr key={r.id}>
                          <td>
                            <button
                              className="buttons"
                              onClick={() => {
                                select(r.id)
                                go('profiles')
                              }}
                            >
                              <Mark id={r.id} size={27} />
                              {names[r.id]}
                            </button>
                          </td>
                          <td>{r.buyer.notice} days</td>
                          <td>
                            {r.buyer.same} / {r.stats.n}
                          </td>
                          <td>{r.buyer.diff}</td>
                          <td>
                            <button
                              className="textbtn"
                              onClick={() => {
                                select(r.id)
                                go('desk')
                              }}
                            >
                              Review <ArrowRight size={14} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <small>
                  Notice is the time between order and requested arrival. A mismatch does not establish fault.
                  Based on completed lines with modern ERP fields.
                </small>
                <Source data={data} match="goods_receipts" title="Posted receipts" />
              </section>
            </>
          ) : view === 'contact' ? (
            <Contact {...props} />
          ) : view === 'terms' ? (
            <Trainer key={s.id} {...props} />
          ) : view === 'lines' ? (
            <section className="panel section">
              <div className="between">
                <h3>Delivered order lines</h3>
                <Source data={data} match="purchase_orders_2025" title="ERP export" />
              </div>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Purchase order</th>
                      <th>Part</th>
                      <th>Units</th>
                      <th>Promised</th>
                      <th>Delivered</th>
                      <th>Result</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.trail
                      .slice()
                      .reverse()
                      .slice(0, count)
                      .map((r) => (
                        <tr key={r.po + r.line}>
                          <td className="mono">
                            {r.po} · {r.line}
                          </td>
                          <td>{partName(r.mid)}</td>
                          <td>{fmt(r.qty)}</td>
                          <td>{fmtDate(r.due, true)}</td>
                          <td>{fmtDate(r.date, true)}</td>
                          <td>
                            <Badge tone={r.delay > 0 ? 'orange' : 'green'}>
                              {r.delay > 0 ? r.delay + 'd late' : 'On time'}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
              {count < s.trail.length && (
                <button className="secondary" onClick={() => setCount(count + 24)}>
                  Show more <ArrowDown size={16} />
                </button>
              )}
            </section>
          ) : (
            <>
              <div className="two">
                <section className="panel section">
                  <Performance s={s} />
                  <small>
                    {s.stats.n} delivered PO lines · 95% Wilson interval {s.stats.ci[0].toFixed(0)}–
                    {s.stats.ci[1].toFixed(0)}%. Based on the recorded promise for each line. Dates may have been
                    revised.
                  </small>
                  <button className="textbtn" onClick={() => go('profiles', 'lines')}>
                    See individual deliveries <ArrowRight size={15} />
                  </button>
                </section>
                <section className="panel section">
                  <div className="eyebrow">Supplier perspective</div>
                  <h3>{opening.title}</h3>
                  <p>{opening.ask}</p>
                  <small>{opening.source}</small>
                  <button className="textbtn" onClick={() => go('profiles', 'contact')}>
                    Meet {s.person} <ArrowRight size={15} />
                  </button>
                </section>
              </div>
              <section className="panel section">
                <div className="between">
                  <h3>Commercial record</h3>
                  <button className="textbtn" onClick={() => go('profiles', 'terms')}>
                    Review terms <ArrowUpRight size={15} />
                  </button>
                </div>
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Part</th>
                        <th>Latest PO</th>
                        <th>Unit price</th>
                        <th>On time</th>
                        <th>Share</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {s.parts.map((p) => (
                        <tr key={p.mid}>
                          <td>
                            {partName(p.mid)}
                            <small className="mono">{p.mid}</small>
                          </td>
                          <td>{p.po || 'Unknown'}</td>
                          <td>{p.price ? money(p.currency, p.price) : '—'}</td>
                          <td>{p.samples.n < 5 ? 'Too few' : pct(p.samples.rate)}</td>
                          <td>{pct(p.share, 0)}</td>
                          <td>
                            {p.annual ? (
                              <button className="textbtn" onClick={() => choose(s.id, p.mid)}>
                                Model <ArrowRight size={14} />
                              </button>
                            ) : (
                              <button className="textbtn" onClick={() => go('desk')}>
                                Review
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <small>
                  Latest open PO by issue date, or most recent delivery if no order is open. An order price is
                  neither a contract amendment nor a market average.
                </small>
                {s.revisions.length > 0 && (
                  <button className="alert" onClick={() => drawer('revisions')}>
                    <Calendar size={18} />
                    <span>
                      <b>Check {s.revisions.length} moved delivery dates</b>
                    </span>
                    <ChevronRight size={15} />
                  </button>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </>
  )
}
