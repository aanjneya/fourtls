import React, { useEffect, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Search,
  MessageSquare,
  FileText,
  Download,
  ChevronRight,
  Clock3,
  CornerDownLeft,
  Copy,
  ArrowLeft,
  RotateCcw,
} from 'lucide-react'
import { Title, Mark, Source, Badge, Modal } from './UI'
import { Sides } from './Desk'
import { download } from './Evidence'
import { fmt, fmtDate, fmtTime, partName, names, dong, money } from './logic.mjs'
const kindName = { schedule: 'Schedule', contract: 'Contract Guard', receipt: 'Receipts', approval: 'Approvals' }
const phases = { request: 'With supplier', reply: 'Buyer review', resolve: 'Closed', reopen: 'Reopened' }
export function Inbox({ data, events, write, go, select, view, actor, setActor, choose, toast, remember, demo }) {
  const [category, filter] = useState(kindName[view] ? view : 'all'),
    [id, pick] = useState(view),
    [search, query] = useState(''),
    [msg, edit] = useState(null)
  const [closing, close] = useState(false),
    [cause, why] = useState('Unclear'),
    [proof, reference] = useState(''),
    [busy, wait] = useState(false)
  const find = (c) => events.findLast((e) => e.payload.topic === c.id)?.payload
  const all = data.cases
    .filter(
      (c) => category === 'all' || (category === 'closed' && find(c)?.type === 'resolve') || category === c.kind,
    )
    .filter((c) =>
      (names[c.supplier] + ' ' + c.lines.map((r) => r.po + ' ' + r.mid + ' ' + partName(r.mid)).join(' '))
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
    )
  const c = all.find((c) => c.id === id) || all[0],
    s = data.suppliers.find((x) => x.id === c?.supplier),
    line = c?.lines[0]
  const history = events.filter((e) => e.payload.topic === c?.id).map((e) => e.payload),
    last = history.at(-1),
    waiting = last?.type === 'request',
    done = last?.type === 'resolve',
    buyer = actor === 'Buyer'
  useEffect(() => {
    if (c) remember(line.mid, c.id)
  }, [c?.id])
  const draft = msg ?? (buyer ? c?.draft || '' : '')
  const show = (next, tab) => {
    if (s) select(s.id)
    go(next, tab)
  }
  useEffect(() => {
    edit(null)
    close(false)
    reference('')
    why('Unclear')
  }, [c?.id, actor, last?.created])
  const save = async (type) => {
    if (busy) return
    wait(true)
    const text =
      type === 'resolve'
        ? 'Review closed with cause recorded as ' + cause.toLowerCase() + '.'
        : type === 'reopen'
          ? 'Reopened for a new review.'
          : draft.trim()
    const ok = await write({
      actor,
      supplier: s.id,
      type,
      text,
      topic: c.id,
      kind: c.kind,
      reference: proof,
      owner: c.owner,
      po: line.po,
      line: line.line,
      mid: line.mid,
      cause: type === 'resolve' ? cause : null,
      summary: c.title,
    })
    if (ok) {
      close(false)
      edit(null)
      reference('')
    }
    wait(false)
  }
  return (
    <>
      <Title
        sub="One question at a time."
        side={
          <div className="buttons">
            <button className="secondary" onClick={() => show('desk')}>
              Shared desk <ArrowUpRight size={15} />
            </button>
            {s && <Sides {...{ s, actor, setActor }} />}
          </div>
        }
      >
        Inbox
      </Title>
      <div className="inboxGrid">
        <aside className="panel queue">
          <div className="queueFilters">
            <div className="search">
              <Search size={16} />
              <input
                aria-label="Find an order"
                placeholder="Part, supplier or order"
                value={search}
                onChange={(e) => query(e.target.value)}
              />
            </div>
            <select
              aria-label="Filter work"
              value={category}
              onChange={(e) => {
                filter(e.target.value)
                pick('')
              }}
            >
              {Object.entries({ all: 'All cases', ...kindName, closed: 'Closed' }).map(([k, v]) => (
                <option key={k} value={k}>
                  {v} ·{' '}
                  {
                    data.cases.filter(
                      (x) => k === 'all' || k === x.kind || (k === 'closed' && find(x)?.type === 'resolve'),
                    ).length
                  }
                </option>
              ))}
            </select>
          </div>
          <div className="queueBody">
            {all.map((x) => (
              <button
                key={x.id}
                onClick={() => {
                  pick(x.id)
                  setActor('Buyer')
                }}
                className={'queueRow ' + (x.id === c.id ? 'active' : '')}
              >
                <Mark size={33} id={x.supplier} />
                <div>
                  <div className="between">
                    <b>{partName(x.lines[0].mid)}</b>
                    <span>{names[x.supplier]}</span>
                  </div>
                  <small>
                    {kindName[x.kind]} · {x.lines[0].po}
                  </small>
                  {find(x) && (
                    <Badge tone={find(x).type === 'resolve' ? 'green' : 'neutral'}>{phases[find(x).type]}</Badge>
                  )}
                </div>
              </button>
            ))}
            {all.length === 0 && <p>No matching orders</p>}
          </div>
        </aside>
        {!c ? (
          <section className="panel section">
            <h2>No matching work</h2>
            <button
              className="secondary"
              onClick={() => {
                filter('all')
                query('')
              }}
            >
              Show all cases
            </button>
          </section>
        ) : (
          <div className="stack" key={c.id}>
            <section className="panel section fade">
              <div className="between wrap">
                <div className="eyebrow">
                  {kindName[c.kind]} / {c.owner}
                </div>
                <Badge tone={done ? 'green' : 'orange'}>{phases[last?.type] || 'Needs review'}</Badge>
              </div>
              <div className="between wrap">
                <h2>{c.title}</h2>
                <button className="textbtn" onClick={() => show('profiles', 'contact')}>
                  <Mark id={s.id} size={26} />
                  {s.person} <ArrowUpRight size={14} />
                </button>
              </div>
              <div className="caseLines">
                {c.lines.map((r) => (
                  <div key={r.po + r.line} className="between wrap">
                    <div>
                      <b>
                        {partName(r.mid)} · {fmt(r.qty)}
                      </b>
                      <small>
                        PO {r.po} · Acme {r.line}
                        {r.vendor ? ' / Supplier ' + r.vendor : ''}
                      </small>
                    </div>
                    {c.kind === 'schedule' ? (
                      <div className="buttons">
                        <span>{fmtDate(r.old, true)}</span>
                        <ArrowRight size={15} />
                        <b className="warningText">{fmtDate(r.new, true)}</b>
                      </div>
                    ) : c.kind === 'contract' ? (
                      <div>
                        <div className="buttons">
                          {money(r.currency, r.price)} <ArrowRight size={14} />
                          <b>{money(r.referenceCurrency, r.benchmark)}</b>
                        </div>
                        <small>
                          PO vs {r.notice ? 'notice' : 'annex'} ·{' '}
                          {r.delta == null
                            ? 'FX review'
                            : money(r.currency, Math.abs(r.delta) * r.qty) + ' difference'}
                        </small>
                      </div>
                    ) : c.kind === 'receipt' ? (
                      <div>
                        <b>{fmt(r.received)} received</b>
                        <small>
                          {fmt(Math.abs(r.qty - r.received))} {r.qty > r.received ? 'short' : 'over'}
                        </small>
                      </div>
                    ) : (
                      <Badge>Release pending</Badge>
                    )}
                  </div>
                ))}
              </div>
              <p>{c.message}</p>
              {c.kind === 'contract' && (
                <details className="settings">
                  <summary>Check effective terms</summary>
                  <p>
                    {line.basis} on the order · {line.referenceTerms || 'No revised freight terms in notice'} ·
                    effective {fmtDate(line.effective, true)}
                    {line.expires !== '9999-12-31' ? ' to ' + fmtDate(line.expires, true) : ''}.
                  </p>
                  <p>
                    Felix checks every price delta. An amendment must cover this item and date. Finance or Maren
                    must resolve conflicting currencies. A price list alone cannot replace a PO.
                  </p>
                </details>
              )}
              <div className="between wrap">
                <Source data={data} match={c.source} title="Source document" />
                <div className="buttons wrap">
                  {c.kind === 'contract' && (
                    <Source data={data} match="purchase_orders_2025" title="Order export" />
                  )}
                  {s.parts.find((p) => p.mid === line.mid && p.annual) && (
                    <button
                      className="textbtn"
                      onClick={() => {
                        setActor('Buyer')
                        go('paths', line.mid)
                      }}
                    >
                      Compare paths <ArrowRight size={15} />
                    </button>
                  )}
                </div>
              </div>
            </section>
            <section className="panel section" data-tour="handover">
              <div className="between wrap">
                <h3>
                  {done
                    ? 'Review complete'
                    : waiting
                      ? 'Awaiting ' + s.person
                      : last?.type === 'reply'
                        ? 'Review the response'
                        : 'Review Walter’s draft'}
                </h3>
                <span className="small">
                  {demo ? 'Simulated exchange' : data.offline ? 'This browser' : 'Local workspace'} · no email sent
                </span>
              </div>
              {history.map((x) => (
                <article className="event" key={x.created}>
                  <Mark size={30} id={x.actor === 'Buyer' ? 'ACME' : x.supplier} />
                  <div>
                    <b>
                      {x.actor === 'Supplier' ? s.person : 'Acme'} · {fmtTime(x.created)}
                    </b>
                    <p>{x.text}</p>
                    {x.reference && <small>Evidence · {x.reference}</small>}
                  </div>
                </article>
              ))}
              {demo && last?.type === 'reply' ? (
                <div className="notice">
                  No earlier slot confirmed. Keep the current dates until production planning responds.
                </div>
              ) : done ? (
                buyer && (
                  <button className="secondary" onClick={() => save('reopen')}>
                    Reopen case <RotateCcw size={15} />
                  </button>
                )
              ) : waiting && buyer ? (
                <button className="secondary" onClick={() => setActor('Supplier')}>
                  Open supplier view <ArrowRight size={16} />
                </button>
              ) : !waiting && !buyer ? (
                <button className="secondary" onClick={() => setActor('Buyer')}>
                  Open buyer view <ArrowRight size={16} />
                </button>
              ) : closing ? (
                <div className="stack">
                  <div className="buttons wrap">
                    <select aria-label="Cause" value={cause} onChange={(e) => why(e.target.value)}>
                      {['Unclear', 'Supplier', 'Buyer', 'Carrier'].map((label) => (
                        <option key={label} value={label}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <input
                      aria-label="Evidence for decision"
                      className="grow"
                      maxLength={150}
                      placeholder="Evidence reference required"
                      value={proof}
                      onChange={(e) => reference(e.target.value)}
                    />
                  </div>
                  <small>Closes this review only. No change to orders, payments, release or source records.</small>
                  <div className="buttons">
                    <button className="secondary" onClick={() => close(false)}>
                      Cancel
                    </button>
                    <button className="primary" disabled={!proof.trim() || busy} onClick={() => save('resolve')}>
                      Record decision <CheckCircle2 size={16} />
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <textarea
                    aria-label="Case message"
                    rows={c.kind === 'schedule' ? 5 : 3}
                    placeholder="Enter your reply or suggest an alternative…"
                    value={draft}
                    maxLength={2500}
                    onChange={(e) => edit(e.target.value)}
                  />
                  <div className="between wrap">
                    <button
                      className="textbtn"
                      disabled={!draft.trim()}
                      onClick={() => download('Walter-' + line.po + '.txt', draft, 'text/plain')}
                    >
                      <Download size={15} />
                      Export draft
                    </button>
                    <div className="buttons wrap">
                      {buyer && last?.type === 'reply' && (
                        <button className="secondary" onClick={() => close(true)}>
                          Close review
                        </button>
                      )}
                      <button
                        disabled={busy || !draft.trim()}
                        className="primary"
                        onClick={() => save(buyer ? 'request' : 'reply')}
                      >
                        {buyer ? 'Pass to ' + names[s.id] : 'Reply to Acme'} <ArrowRight size={15} />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </section>
          </div>
        )}
      </div>
    </>
  )
}
