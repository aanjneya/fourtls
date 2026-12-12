import React, { useState, useEffect } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Download,
  ChevronRight,
  Clock3,
  Layers3,
  FileCheck2,
  ArrowDown,
  UserRound,
} from 'lucide-react'
import { Title, Mark, Badge, Modal } from './UI'
import { fmt, fmtDate, fmtTime, imp, partName, names } from './logic.mjs'
import { download } from './Evidence'
import { processPart } from './agents.mjs'
export function Operator({ data, events, go, select, setActor, write, reload, remember, view }) {
  const [id, pick] = useState(data.cases.some((c) => c.lines[0].mid === view) ? view : imp),
    [filter, change] = useState('Current'),
    [busy, wait] = useState(false)
  useEffect(() => remember(id), [id])
  const products = [...new Set(data.suppliers.flatMap((s) => s.parts.map((x) => x.mid)))].sort()
  const status = (c) => events.findLast((x) => x.payload.topic === c.id)?.payload
  const parts = products.map((mid) => {
    const all = data.cases.filter((c) => c.lines[0].mid === mid)
    const open = all.filter((c) => status(c)?.type !== 'resolve')
    const current =
      all.find((c) => status(c)?.type === 'reply') ||
      all.find((c) => status(c)?.type === 'request') ||
      open[0] ||
      all[0]
    const packet = processPart({ ...data, cases: open, mid, manifest: data.root, snapshot: data.id })
    return { mid, open, current, packet }
  })
  const chosen = parts.find((p) => p.mid === id) || parts[0],
    { packet, current, open } = chosen
  const last = current && status(current)
  const partner = data.suppliers.find((s) => s.id === (current?.supplier || packet.actions[0].supplier))
  const rows = data.cases.filter((c) =>
    filter === 'Current'
      ? status(c)?.type !== 'resolve'
      : filter === 'Waiting'
        ? status(c)?.type === 'request'
        : filter === 'Replies'
          ? status(c)?.type === 'reply'
          : status(c)?.type === 'resolve',
  )
  const activeRows = rows.filter((c) => c.lines[0].mid === id)
  const openCase = (c) => {
    setActor('Buyer')
    select(c.supplier)
    go('inbox', c.id)
  }
  const published = events.findLast(
    (e) =>
      e.payload.topic === 'brief-' + id &&
      e.payload.manifest === data.root &&
      open.some((c) => c.id === e.payload.caseId),
  )
  const prepare = async () => {
    wait(true)
    await write({
      actor: 'Walter',
      type: 'handoff',
      topic: 'brief-' + id,
      supplier: partner.id,
      mid: id,
      caseId: current?.id,
      summary: 'Walter handoff',
      text:
        partName(id) +
        ' review · ' +
        open.length +
        ' open findings. ' +
        packet.history.map((x) => x.line).join(' · '),
      report: packet,
    })
    wait(false)
  }
  return (
    <>
      <Title
        sub="1 client · 1 plant · 6 suppliers"
        side={
          <button className="secondary" onClick={() => go('client', 'team')}>
            <Mark size={24} />
            Acme Corporation <ArrowUpRight size={14} />
          </button>
        }
      >
        Walter operations
      </Title>
      <div className="operatorGrid">
        <div className="panel queue">
          <div className="queueFilters">
            <div className="eyebrow">Client work · Acme</div>
            <select
              aria-label="Work status"
              value={filter}
              onChange={(e) => {
                change(e.target.value)
                const c = data.cases.find((x) =>
                  e.target.value === 'Current'
                    ? status(x)?.type !== 'resolve'
                    : status(x)?.type ===
                      { Waiting: 'request', Replies: 'reply', Closed: 'resolve' }[e.target.value],
                )
                if (c) pick(c.lines[0].mid)
              }}
            >
              {['Current', 'Waiting', 'Replies', 'Closed'].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </div>
          <div className="queueBody">
            {!rows.length && <p>No cases in this stage.</p>}
            {parts
              .filter((p) => rows.some((c) => c.lines[0].mid === p.mid))
              .sort((a, b) => (a.mid === imp ? -1 : b.mid === imp ? 1 : 0))
              .map((p) => (
                <button
                  key={p.mid}
                  className={'queueRow ' + (p.mid === id ? 'active' : '')}
                  onClick={() => pick(p.mid)}
                >
                  <div className="between">
                    <b>{partName(p.mid)}</b>
                    <span>{rows.filter((c) => c.lines[0].mid === p.mid).length} cases</span>
                  </div>
                </button>
              ))}
          </div>
        </div>
        {filter === 'Current' ? (
          <div className="stack fade" key={id}>
            <section data-tour="work" className="panel section">
              <div className="between wrap">
                <div className="eyebrow">Acme / {id}</div>
                <Badge tone="neutral">{published ? 'Sent to client workspace' : 'Internal review'}</Badge>
              </div>
              <div className="between wrap">
                <h2>{partName(id)}</h2>
                <button
                  className="textbtn"
                  onClick={() => download('Acme-' + id + '.json', JSON.stringify(packet, null, 2))}
                >
                  <Download size={15} />
                  Export work
                </button>
              </div>
              <div className="processChain">
                {packet.history.map((h, i) => (
                  <button
                    key={i}
                    onClick={() => {
                      const match = open.find((c) => c.kind === (i === 1 ? 'contract' : 'schedule'))
                      if (i === 2) go('home', id)
                      else if (i === 3) go('assembly', id)
                      else if (match) openCase(match)
                      else go('assembly', id)
                    }}
                  >
                    <span>
                      <CheckCircle2 size={16} /> {h.title}
                    </span>
                    <b>{h.line}</b>
                    <ArrowUpRight size={15} />
                  </button>
                ))}
              </div>
              <div className="flowDecision">
                <div>
                  <div className="eyebrow">
                    Next owner · {last?.type === 'request' ? partner.person : current?.owner || 'Acme'}
                  </div>
                  <h3>
                    {last?.type === 'request'
                      ? 'Awaiting supplier response'
                      : last?.type === 'reply'
                        ? 'Review supplier response'
                        : current?.title || 'Review a quote'}
                  </h3>
                  <small>
                    {packet.manual} min estimated prep {packet.exposure && ' · ' + packet.exposure + ' for review'}
                  </small>
                </div>
                {last?.type === 'reply' || last?.type === 'request' ? (
                  <button className="primary" onClick={() => openCase(current)}>
                    Open conversation <ArrowRight size={15} />
                  </button>
                ) : !published && open.length > 0 ? (
                  <button className="primary" disabled={busy} onClick={prepare}>
                    Queue for Acme <ArrowRight size={15} />
                  </button>
                ) : (
                  <button className="primary" onClick={() => go('assembly', id)}>
                    See client view <ArrowRight size={15} />
                  </button>
                )}
              </div>
            </section>
            <section className="panel section">
              <div className="between">
                <h3>Latest handoffs</h3>
                <button className="textbtn" onClick={() => go('evidence', 'events')}>
                  Decision log <ArrowRight size={14} />
                </button>
              </div>
              {!events.length ? (
                <small>No handoffs yet. Queue a review for Acme to start.</small>
              ) : (
                events
                  .slice(-4)
                  .reverse()
                  .map(({ payload: e, hash }) => (
                    <button
                      key={hash}
                      className="between"
                      onClick={() => {
                        select(e.supplier)
                        if (e.topic.startsWith('brief-')) go('assembly', e.mid)
                        else if (e.topic.startsWith('case-')) go('inbox', e.topic)
                        else go('evidence', 'events')
                      }}
                    >
                      <span className="buttons">
                        <Mark id={e.supplier} size={29} />
                        {e.summary || e.type} · {names[e.supplier]}
                      </span>
                      <small>{fmtTime(e.created)}</small>
                    </button>
                  ))
              )}
            </section>
          </div>
        ) : (
          <section className="panel section">
            <h2>
              {filter} · {activeRows.length}
            </h2>
            {activeRows.map((c) => (
              <button className="between" key={c.id} onClick={() => openCase(c)}>
                <span className="buttons">
                  <Mark size={30} id={c.supplier} />
                  {names[c.supplier]} · {c.title}
                </span>
                <span className="buttons">
                  {c.lines[0].po}
                  <ChevronRight size={16} />
                </span>
              </button>
            ))}
          </section>
        )}
      </div>
    </>
  )
}
