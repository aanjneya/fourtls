import React, { useEffect, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  Clock3,
  History,
  Send,
  ArrowLeft,
  Download,
  FileText,
  Repeat2,
  RotateCcw,
  Timer,
  NotebookText,
  Inbox,
  CheckCircle2,
} from 'lucide-react'
import { Source, Modal, Badge, Mark } from './UI'
import { fmt, names, imp, partName } from './logic.mjs'
import { processPart } from './agents.mjs'
import TaskWorker from './tasks.worker.mjs?worker&inline'
import { download } from './Evidence'
export function Activity({ data, events, choice, go, select, write, setActor, demo, partner }) {
  const { mid, issues, late, cover } = choice
  const [run, setRun] = useState(null),
    [count, advance] = useState(0),
    [detail, show] = useState(''),
    [selected, choose] = useState(0),
    [entry, edit] = useState(null),
    [busy, wait] = useState(false),
    [manual, estimate] = useState(null)
  const seen = events.length
  useEffect(() => {
    let worker,
      live = true
    const input = { suppliers: data.suppliers, cases: issues, mid, manifest: data.root, snapshot: data.id }
    const start = performance.now()
    const finish = (r) => {
      if (live) setRun({ ...r, ms: Math.max(1, Math.ceil(performance.now() - start)) })
    }
    const fallback = () => finish(processPart(input))
    try {
      worker = new TaskWorker()
      worker.onmessage = (e) => (e.data?.error ? fallback() : finish(e.data))
      worker.onerror = fallback
      worker.postMessage(input)
    } catch {
      fallback()
    }
    return () => {
      live = false
      worker?.terminate()
    }
  }, [mid, data.root, seen])
  useEffect(() => {
    if (!run || count >= 4) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      advance(4)
      return
    }
    const timer = setTimeout(() => advance((n) => n + 1), count === 0 ? 240 : 655)
    return () => clearTimeout(timer)
  }, [count, run])
  if (!run) return <div className="activity">Matching records…</div>
  const a = run.actions[selected] || run.actions[0],
    entryText = entry ?? a?.text
  const q = run.history.find((x) => x.title === detail)
  const last = events.findLast((x) => x.payload.topic === a.topic && x.payload.supplier === a.supplier)?.payload
  const prevent = last?.actor === 'Buyer' && last.type !== 'reopen'
  const send = async () => {
    if (!entryText?.trim() || busy || prevent) return
    wait(true)
    const c = issues.find((x) => x.id === a.topic)
    const ok = await write({
      actor: 'Buyer',
      type: c ? 'request' : 'change',
      supplier: a.supplier,
      topic: a.topic,
      text: entryText.trim(),
      mid,
      kind: c?.kind || 'inquiry',
      owner: c?.owner || 'Procurement',
      summary: a.title,
    })
    wait(false)
    if (ok) {
      select(a.supplier)
      setActor('Buyer')
      go(c ? 'inbox' : 'desk', c ? a.topic : a.topic.startsWith('quote-') ? a.topic : 'order-' + a.topic)
    }
  }
  const pending = events.findLast(
    ({ payload: e }) =>
      ['request', 'reply'].includes(e.type) &&
      issues.some((c) => c.id === e.topic) &&
      events.findLast((x) => x.payload.topic === e.topic)?.payload === e,
  )?.payload
  const mins = manual ?? run.manual
  const time = Math.max(0, mins - run.ms / 60000)
  const top = late.length
    ? fmt(late.reduce((n, r) => n + r.qty, 0)) +
      ' units · up to ' +
      Math.max(...late.map((r) => r.days)) +
      ' days later'
    : cover.toFixed(1) + ' days of book cover'
  return (
    <>
      <div className="activity">
        <div className="between">
          <div>
            <h2>{partName(mid)}</h2>
            <p>{top}</p>
          </div>
          <button className="iconbtn" title="Replay checks" onClick={() => advance(0)}>
            <RotateCcw size={15} />
          </button>
        </div>
        <div className="taskList">
          {run.history.map((task, i) => (
            <button
              key={task.title}
              className={'taskItem ' + (i < count ? 'done' : i === count ? 'processing' : 'future')}
              onClick={() => {
                advance(4)
                show(task.title)
              }}
            >
              <span>{i < count ? <Check size={12} /> : i + 1}</span>
              <div>
                <small>{task.title}</small>
                <b>{task.line}</b>
              </div>
              <ChevronRight size={14} />
            </button>
          ))}
        </div>
        <button className="effect" onClick={() => show('impact')}>
          <div>
            <small>Est. prep saved</small>
            <b>{Math.round(time)} min</b>
          </div>
          <div>
            <small>{run.exposure ? run.description : 'Processing time'}</small>
            <b>{run.exposure || run.ms + ' ms'}</b>
          </div>
          <ArrowUpRight size={15} />
        </button>
        {run.quote?.held && !pending && (
          <button className="textbtn" onClick={() => go('paths', mid)}>
            Review blocked quote <ArrowRight size={14} />
          </button>
        )}
        {pending && (
          <button
            className="textbtn"
            onClick={() => {
              setActor('Buyer')
              select(pending.supplier)
              go('inbox', pending.topic)
            }}
          >
            {pending.type === 'reply' ? 'Review reply from' : 'Awaiting'} {names[pending.supplier]}{' '}
            <ArrowRight size={15} />
          </button>
        )}
        <button
          className="primary full"
          onClick={() => {
            advance(4)
            show('draft')
          }}
        >
          Review {run.actions.length} drafts <ArrowRight size={16} />
        </button>
      </div>
      {detail && (
        <Modal close={() => show('')}>
          {q ? (
            <>
              <div className="eyebrow">{detail} agent</div>
              <h2>{q.line}</h2>
              <p className="multiline">{q.detail}</p>
              <small>
                Snapshot {data.id} · {mid}
              </small>
              {detail === 'Orders' && run.evidence && (
                <Source data={data} match={run.evidence.source} title="Open supporting document" />
              )}
              {detail === 'Contracts' && run.quote?.held && (
                <button className="secondary" onClick={() => go('paths', mid)}>
                  Review blocked quote <ArrowRight size={14} />
                </button>
              )}
              {detail === 'Continuity' ? (
                <button className="primary" onClick={() => go('home', mid)}>
                  See supply routes <ArrowRight size={15} />
                </button>
              ) : (
                <button
                  className="primary"
                  onClick={() => {
                    const match = issues.find((x) => x.kind === (detail === 'Contracts' ? 'contract' : 'schedule'))
                    if (match) go('inbox', match.id)
                    else show('draft')
                  }}
                >
                  Open review <ArrowRight size={15} />
                </button>
              )}
            </>
          ) : detail === 'impact' ? (
            <>
              <div className="eyebrow">Impact assumptions</div>
              <h2>{Math.round(time)} min of estimated prep</h2>
              <div className="factRows">
                {run.history.map((x) => (
                  <div key={x.title}>
                    <span>{x.title}</span>
                    <b>{x.minutes} min assumed</b>
                  </div>
                ))}
                <div>
                  <span>Measured local processing</span>
                  <b>{run.ms} ms</b>
                </div>
              </div>
              <label className="between">
                Your manual baseline in minutes
                <input
                  aria-label="Manual minutes"
                  type="number"
                  min="0"
                  max="480"
                  value={mins}
                  onChange={(e) => estimate(Math.min(480, Math.max(0, +e.target.value)))}
                />
              </label>
              <small>
                Estimate = manual baseline less measured worker time. Excludes reading, approvals and supplier
                waiting time. The animation replays the results.
              </small>
              {run.exposure && (
                <>
                  <h3>
                    {run.exposure} · {run.description.toLowerCase()}
                  </h3>
                  <p>
                    Positive unit differences × affected open quantities, grouped by currency. No recovery or
                    realized savings booked.
                  </p>
                  <button className="textbtn" onClick={() => show('Contracts')}>
                    Inspect the lines <ArrowRight size={15} />
                  </button>
                </>
              )}
              <button
                className="secondary"
                onClick={() =>
                  download('Walter-' + mid + '.json', JSON.stringify({ ...run, manualBaseline: mins }, null, 2))
                }
              >
                <Download size={15} />
                Export work record
              </button>
            </>
          ) : (
            <>
              <div className="eyebrow">Acme approval · {mid}</div>
              <h2>Review follow-ups</h2>
              <select
                aria-label="Prepared request"
                value={selected}
                onChange={(e) => {
                  choose(+e.target.value)
                  edit(null)
                }}
              >
                {run.actions.map((opt, i) => (
                  <option key={i} value={i}>
                    {names[opt.supplier]} · {opt.title}
                  </option>
                ))}
              </select>
              <textarea
                rows={7}
                aria-label="Prepared draft"
                value={entryText}
                onChange={(e) => edit(e.target.value)}
              />
              <small>
                {prevent
                  ? 'This request is already in the shared workspace.'
                  : 'Moves this request to the supplier view in Walter. No email or order is sent.'}
              </small>
              <div className="buttons wrap">
                <button
                  className="secondary"
                  onClick={() => download('Walter-request-' + mid + '.txt', entryText, 'text/plain')}
                >
                  <Download size={15} />
                  Export draft
                </button>
                <button className="primary grow" disabled={busy || prevent || !entryText.trim()} onClick={send}>
                  Pass to {names[a.supplier]} <ArrowRight size={15} />
                </button>
              </div>
              {a.topic.startsWith('case-') && (
                <button className="textbtn" onClick={() => go('inbox', a.topic)}>
                  See evidence and replies <ArrowRight size={15} />
                </button>
              )}
            </>
          )}
        </Modal>
      )}
    </>
  )
}
