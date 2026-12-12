import React, { useState, useEffect } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  CalendarCheck2,
  Check,
  Database,
  Download,
  FileText,
  FolderOpen,
  ScrollText,
  Search,
  ShieldCheck,
  RefreshCw,
  ShieldAlert,
  History,
  ExternalLink,
} from 'lucide-react'
import { Title, Source, Mark, Sign, Badge, Modal, Tile } from './UI'
import { fmt, pct, fmtDate, fmtTime, short, partName, names, dong, imp, verify } from './logic.mjs'
export function download(name, content, type = 'application/json') {
  const file = URL.createObjectURL(new Blob([content], { type })),
    a = document.createElement('a')
  a.href = file
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(file), 2000)
}
export function FileModal({ data, path, close }) {
  const versions = data.changes.filter((x) => x.path === path)
  const prev = versions.find((x) => x.old_sha256)?.old_sha256
  return (
    <Modal close={close}>
      <div className="eyebrow">Source record</div>
      <h2 className="fileName">{path.split('/').pop()}</h2>
      <p className="mono digest">{path}</p>
      <div className="factRows">
        <div>
          <span>Archive snapshot</span>
          <b>#{data.id}</b>
        </div>
        <div>
          <span>Captured</span>
          <b>
            {fmtDate(data.history[0].observed_at, true)} · {fmtTime(data.history[0].observed_at)} Berlin
          </b>
        </div>
      </div>
      <small>SHA-256 · stored file</small>
      <p className="digest mono">{data.index[path] || versions[0]?.old_sha256}</p>
      {data.offline || !data.archiveConnected ? (
        <p>The original files stay in the local Walter archive. Use the connected app to retrieve them.</p>
      ) : (
        <div className="buttons wrap">
          {data.index[path] && (
            <a className="primary" href={'/source/' + data.index[path]} download>
              <Download size={15} />
              Download original
            </a>
          )}
          {prev && (
            <a className="secondary" href={'/source/' + prev} download>
              Previous version
            </a>
          )}
        </div>
      )}
    </Modal>
  )
}
const papers = [
  [
    'Best alternative to a negotiated agreement',
    'https://www.pon.harvard.edu/daily/batna/take-your-batna-to-the-next-level/',
    'Test whether the alternative can actually be executed before setting a walk-away price.',
  ],
  [
    'Asymmetric Nash bargaining',
    'https://economics.mit.edu/sites/default/files/inline-files/Lectures%209%20and%2010%20-%20Investments%20in%20General%20and%20Specific%20Skills.pdf#page=7',
    'Choose an individually rational split of the gains. The supplier floor and weight are hypothetical.',
  ],
  [
    'Multiple equivalent simultaneous offers',
    'https://www.sciencedirect.com/science/article/pii/S074959781630557X',
    'Offer different combinations with similar buyer value. Invite suppliers to reveal which works best for them.',
  ],
  [
    'Persuasion and psychological reactance',
    'https://academic.oup.com/hcr/article/52/1/38/8178818',
    'Give the recipient room to decline or counter. The communication research does not guarantee procurement outcomes.',
  ],
  [
    'Supply disruption and recovery',
    'https://www.mdpi.com/2079-8954/14/9/1180',
    'How local recovery decisions affect the entire network. Walter tests shared routes.',
  ],
  [
    'Algorithmic recourse',
    'https://arxiv.org/abs/2002.06278',
    'Ask what feasible change could improve an outcome, and test that change before claiming it works.',
  ],
  [
    'Distributed learning systems',
    'https://publikationen.bibliothek.kit.edu/1000162704',
    'How to separate participants, aggregation and training responsibilities.',
  ],
  [
    'Federated logistics delay prediction',
    'https://www.sciencedirect.com/science/article/pii/S0360835226005395',
    'Why delay data is distributed across organizations. Our baseline uses local FedAvg.',
  ],
  [
    'FedAvg',
    'https://proceedings.mlr.press/v54/mcmahan17a.html',
    'Sample-weighted aggregation of locally trained model parameters.',
  ],
  [
    'Negotiation quality beyond agreement',
    'https://arxiv.org/abs/2605.13909',
    'Evaluate a negotiation against the alternative and its costs, even if a deal closes.',
  ],
  [
    'Transparency logs',
    'https://www.rfc-editor.org/rfc/rfc9162.html',
    'Append-only, verifiable records. Walter implements a simple hash chain without public consensus or a transparency service.',
  ],
]
export default function Evidence({ demo, data, events, go, view, reload, toast }) {
  const [q, setQ] = useState(''),
    [ok, setOk] = useState(null)
  const m = data.model
  useEffect(() => {
    verify(events)
      .then(setOk)
      .catch(() => setOk(false))
  }, [events])
  const all = Object.keys(data.index).filter((p) => p.toLowerCase().includes(q.toLowerCase()))
  const list = q ? all.map((p) => ({ path: p, action: 'source', snapshot_id: data.id })) : data.changes
  const hist = data.history[0]
  return (
    <>
      <Title
        sub="Inspect every source, model assumption and local handoff."
        side={
          !data.offline ? (
            <button className="secondary" onClick={() => reload(true)}>
              <RefreshCw size={16} />
              Refresh archive
            </button>
          ) : (
            <Badge>Offline edition</Badge>
          )
        }
      >
        Evidence
      </Title>
      <div className="panel dataHeader">
        <div className="numbers">
          <Tile label="Current files" value={fmt(data.stats.files)} hint={'Snapshot ' + data.id} />
          <Tile label="Added" value={'+' + hist.added} hint="Latest snapshot" />
          <Tile label="Updated" value={hist.modified} hint="Originals preserved" />
          <Tile label="Order lines" value={data.stats.rows} hint={data.stats.legacy + ' legacy lines separate'} />
          <Tile
            label="Local events"
            value={events.length}
            hint={events.length ? (ok ? 'Chain verified' : 'Check integrity') : 'No handoffs yet'}
          />
        </div>
        <nav className="tabs">
          {[
            ['sources', 'Source files'],
            ['events', 'Decision log'],
            ['learning', 'Learning model'],
            ['research', 'Research'],
          ].map(([k, label]) => (
            <button key={k} className={view === k ? 'active' : ''} onClick={() => go('evidence', k)}>
              {label}
            </button>
          ))}
        </nav>
      </div>
      {view === 'sources' && (
        <section className="panel section">
          <div className="between wrap">
            <h3>{q ? 'Matching files' : 'Changes since the first snapshot'}</h3>
            <div className="search">
              <Search size={16} />
              <input
                aria-label="Search files"
                placeholder="Search all files"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
          </div>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Version</th>
                  <th>Source</th>
                  <th>Change</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {list.map((r) => (
                  <tr key={r.path + r.snapshot_id}>
                    <td>#{r.snapshot_id}</td>
                    <td>
                      <button className="fileLink" onClick={() => data.showSource(r.path)}>
                        {r.path.split('/').pop()}
                      </button>
                      <small>{r.path.split('/').slice(0, -1).join(' / ')}</small>
                    </td>
                    <td>
                      <Badge tone={r.action === 'added' ? 'green' : 'neutral'}>{r.action}</Badge>
                    </td>
                    <td>
                      <button
                        className="iconbtn"
                        aria-label="Inspect file"
                        onClick={() => data.showSource(r.path)}
                      >
                        <ArrowUpRight size={17} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!list.length && <p>No matching files.</p>}
          <small>Manifest hash · {data.root}</small>
        </section>
      )}
      {view === 'events' && (
        <section className="panel section" data-tour={demo ? undefined : 'log'}>
          <div className="between wrap">
            <h3>Decision log</h3>
            <Badge tone={ok ? 'green' : 'orange'}>
              <ShieldCheck size={14} />
              {ok ? 'Chain intact' : 'Review required'}
            </Badge>
          </div>
          <p>
            Each local action includes a SHA-256 digest of its contents and the previous digest. This detects
            broken links. There is no independent timestamp or external witness.
          </p>
          {events.length === 0 && (
            <div className="notice">
              <FileText size={17} />
              No handoffs yet. Create a proposal in Award lab or add a shared note.
            </div>
          )}
          {events
            .slice()
            .reverse()
            .map((e) => (
              <article className="event" data-tour={demo && e === events.at(-1) ? 'log' : undefined} key={e.hash}>
                {e.payload.actor === 'Walter' ? (
                  <Sign />
                ) : (
                  <Mark size={40} id={e.payload.actor === 'Buyer' ? 'ACME' : e.payload.supplier} />
                )}
                <div>
                  <div className="buttons wrap">
                    <b>
                      {e.payload.actor} · {names[e.payload.supplier]}
                    </b>
                    <Badge>{e.payload.type}</Badge>
                    <small>
                      {fmtDate(e.payload.created)} {fmtTime(e.payload.created)}
                    </small>
                  </div>
                  <p>{e.payload.text}</p>
                  <div className="digest mono">{e.hash}</div>
                  {e.payload.plan && (
                    <button
                      className="textbtn"
                      onClick={() => download('Walter-' + e.payload.plan.id + '.json', JSON.stringify(e, null, 2))}
                    >
                      <Download size={15} />
                      Download internal review
                    </button>
                  )}
                </div>
              </article>
            ))}
          {events.length > 0 && (
            <button
              className="secondary"
              onClick={() => download('Walter-local-events.json', JSON.stringify(events, null, 2))}
            >
              <Download size={15} />
              Export private log
            </button>
          )}
        </section>
      )}
      {view === 'learning' && m && (
        <div className="two">
          <section className="panel section">
            <div className="eyebrow">Delivery model · local experiment</div>
            <h2>Can history predict a late line?</h2>
            <p>
              Walter simulates {Object.keys(m.partitions).length} supplier partitions on this Mac. Each fits a
              logistic delay model. A weighted average combines the updates over {m.rounds} rounds.
            </p>
            <div className="modelPlot">
              {m.history.map((v, i) => (
                <div
                  key={i}
                  style={{ height: Math.max(4, Math.min(100, ((v - 0.16) / 0.05) * 100)) + '%' }}
                  title={'Round ' + (i + 1) * 4 + ' · ' + v}
                />
              ))}
            </div>
            <div className="numbers">
              <Tile label="Baseline" value={m.base.toFixed(3)} />
              <Tile label="FedAvg" value={m.brier.toFixed(3)} />
              <Tile label="Held-out lines" value={m.test} />
            </div>
            <small>
              Lower Brier score is better. The baseline uses the training-set late rate. No guarantee of future
              performance.
            </small>
          </section>
          <section className="panel section">
            <div className="eyebrow">Temporal validation</div>
            <h3>
              {m.train} lines settled before {fmtDate(m.split, true)}
            </h3>
            {Object.entries(m.partitions).map(([k, n]) => (
              <div key={k} className="between">
                <div className="buttons">
                  <Mark id={k} size={29} />
                  {names[k]}
                </div>
                <span>{n} lines</span>
              </div>
            ))}
            <small>
              Test orders were placed from {fmtDate(m.split, true)}. Excluded {m.excluded} lines straddling the
              cutoff. Uses ordered quantity, month, requested lead time, part and supplier. Refit on each new
              archive state.
            </small>
            <p>
              All training takes place on one Acme export. No cross-company privacy claim. The experiment is
              separate from the transparent award calculation.
            </p>
          </section>
        </div>
      )}
      {view === 'research' && (
        <section className="panel section">
          <h3>Research behind Walter</h3>
          {papers.map(([title, url, blurb]) => (
            <a className="paper" href={url} target="_blank" rel="noreferrer" key={title}>
              <span>
                <b>{title}</b>
                <p>{blurb}</p>
              </span>
              <ExternalLink size={16} />
            </a>
          ))}
        </section>
      )}
    </>
  )
}
