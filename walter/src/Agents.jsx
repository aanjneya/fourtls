import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  Download,
  LoaderCircle,
  Route,
  ScanLine,
  ShieldCheck,
  Wind,
  RotateCcw,
  FileText,
  TriangleAlert,
  Box,
  Activity,
} from 'lucide-react'
import { Modal, Title } from './UI'
import { fmt, fmtDate, fmtTime, imp, names, partName } from './logic.mjs'
import { download } from './Evidence'
import Part from './Part'
import './agents.css'

const tabs = ['Review', 'Signals', 'Business case', 'Run history']
const eur = (n) => (n < 0 ? '−' : '') + '€' + fmt(Math.abs(n))
const fields = [
  ['monthly', 'Cases each month', 100000],
  ['minutes', 'Minutes today', 480],
  ['review', 'Review minutes', 480],
  ['cost', 'Hourly cost · €', 1000],
  ['reuse', 'Time reused · %', 100],
  ['fee', 'Monthly fee · €', 1000000],
  ['setup', 'Setup · €', 10000000],
]
async function request(path, payload, signal) {
  const res = await fetch('/api/' + path, {
    cache: 'no-store',
    signal,
    ...(payload
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }
      : {}),
  })
  if (!res.ok)
    throw Error(
      res.status === 429
        ? 'Another review is running. Try again shortly.'
        : res.status === 409
          ? 'The work queue changed. Reload the latest evidence.'
          : 'Walter could not reach the local service.',
    )
  return res.json()
}
export function localCase(v) {
  const netMinutes = v.minutes - v.review,
    per = (netMinutes / 60) * v.cost * (netMinutes >= 0 ? v.reuse / 100 : 1),
    capacity = per * v.monthly * 12
  const subscription = v.fee * 12,
    firstYear = subscription + v.setup,
    margin = capacity / 12 - v.fee
  return {
    netMinutes,
    hours: +((v.monthly * netMinutes) / 60).toFixed(1),
    annualCapacity: capacity,
    firstYear,
    net: capacity - firstYear,
    subscription,
    breakEven: per > 0 ? Math.ceil(firstYear / (12 * per)) : null,
    paybackMonths: margin > 0 ? +(v.setup / margin).toFixed(1) : null,
  }
}
function Business({ initial, offline }) {
  const [v, set] = useState(initial.inputs),
    [calc, update] = useState(initial),
    [error, warn] = useState(false)
  const valid = fields.every(([k, , max]) => v[k] !== '' && Number.isFinite(v[k]) && v[k] >= 0 && v[k] <= max)
  useEffect(() => {
    if (!valid) return
    const c = new AbortController()
    update(localCase(v))
    if (offline) return
    const t = setTimeout(
      () =>
        request('business', v, c.signal)
          .then((r) => {
            if (!c.signal.aborted) {
              update(r)
              warn(false)
            }
          })
          .catch(() => {
            if (!c.signal.aborted) warn(true)
          }),
      150,
    )
    return () => {
      clearTimeout(t)
      c.abort()
    }
  }, [v, offline, valid])
  const b = calc
  return (
    <div className="agGrid agBusiness">
      <section className="panel agPane">
        <div className="between">
          <div className="eyebrow">One plant · assumptions</div>
          <button className="textbtn" onClick={() => set(initial.inputs)}>
            <RotateCcw size={14} /> Reset
          </button>
        </div>
        <h2>What is a review worth?</h2>
        <div className="agInputs">
          {fields.map(([k, label, max]) => (
            <label key={k}>
              {label}
              <input
                type="number"
                step="any"
                min="0"
                max={max}
                value={v[k]}
                onChange={(e) => set({ ...v, [k]: e.target.value === '' ? '' : +e.target.value })}
              />
            </label>
          ))}
        </div>
        <small>
          Replace the pilot estimates with timed cases. €45 per hour uses{' '}
          <a
            href="https://www.destatis.de/DE/Presse/Pressemitteilungen/2026/04/PD26_148_624.html"
            target="_blank"
            rel="noreferrer"
          >
            Germany’s 2025 labour cost average ↗
          </a>
          .
        </small>
      </section>
      <section className="panel agPane" aria-live="polite">
        {!valid ? (
          <p>Enter a nonnegative value in each field. Time reused is limited to 100%.</p>
        ) : (
          <>
            <div className="eyebrow">Year one · modelled value after fees</div>
            <strong className={'agNumber ' + (b.net < 0 ? 'warningText' : '')}>{eur(b.net)}</strong>
            <p>
              {b.hours >= 0 ? b.hours + ' hours freed' : -b.hours + ' extra hours needed'} per month ·{' '}
              {b.netMinutes >= 0 ? b.netMinutes + ' minutes saved' : -b.netMinutes + ' extra minutes'} per case
            </p>
            <div className="agBars">
              {[
                ['Annual capacity value', b.annualCapacity, '#14866c'],
                ['Subscription + setup', b.firstYear, '#5366bb'],
              ].map(([label, n, color]) => (
                <div key={label}>
                  <div className="between">
                    {label}
                    <b>{eur(n)}</b>
                  </div>
                  <div>
                    <i
                      style={{
                        width: (100 * Math.abs(n)) / Math.max(Math.abs(b.annualCapacity), b.firstYear, 1) + '%',
                        background: n < 0 ? '#be673e' : color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="agPair">
              <div>
                <strong>{b.breakEven == null ? 'No break-even' : fmt(b.breakEven) + ' cases'}</strong>
                <small>Monthly volume to break even in year one</small>
              </div>
              <div>
                <strong>{b.paybackMonths == null ? 'No payback' : b.paybackMonths + ' months'}</strong>
                <small>To recover setup after subscription</small>
              </div>
            </div>
            <small>
              Value assumes time can be reassigned. Cash savings, avoided shutdowns and proposed price changes are
              excluded. Suppliers join free.
            </small>
            {error && <small>Showing the local calculation. Service unavailable.</small>}
            <button
              className="textbtn"
              onClick={() =>
                download('Walter-business-case.json', JSON.stringify({ ...b, inputs: v, scenario: true }, null, 2))
              }
            >
              <Download size={15} />
              Export assumptions
            </button>
          </>
        )}
      </section>
    </div>
  )
}
function Signals({ report: r, pick }) {
  const live = r.feeds.filter((f) => f.state !== 'setup')
  const pending = r.feeds.filter((f) => f.state === 'setup')
  const line = (f) => (
    <div className="agFeed" key={f.name}>
      <a href={f.doc} target="_blank" rel="noreferrer">
        {f.name}
        <ArrowUpRight size={14} />
      </a>
      <div>
        <small>{f.summary}</small>
        {f.state === 'checked' && (
          <small>
            {fmtDate(f.asof)} · {fmtTime(f.asof)} Berlin
          </small>
        )}
      </div>
      <span className={'agState ' + f.state}>{f.state}</span>
    </div>
  )
  return (
    <div className="agGrid">
      <section className="panel agPane">
        <div className="eyebrow">Transport · {partName(r.part)}</div>
        <h2>
          {r.watch.length
            ? 'Check the booking'
            : r.shared.length
              ? 'One origin, two suppliers'
              : 'Watch the next leg'}
        </h2>
        <div>
          {r.ports.map((port) => (
            <div key={port.code} className="agPort">
              <Route size={20} />
              <div>
                <b>{port.label}</b>
                <small>
                  {port.code}
                  {port.common ? ' · shared origin' : ''}
                </small>
              </div>
              <div>
                <b>{port.gust != null ? port.gust + ' km/h' : '—'}</b>
                <small>{port.gust != null ? 'Peak gust' : 'No forecast'}</small>
              </div>
            </div>
          ))}
        </div>
        {r.watch.map((w, i) => (
          <div className="agAlert" key={i}>
            <TriangleAlert size={18} />
            {w.origin} · {w.reference} · {w.activity === 'etd' ? 'Departure' : 'Arrival'} {fmtDate(w.when)} ·{' '}
            {w.feed}
          </div>
        ))}
        <small>
          Open-Meteo forecast for 48 hours. The pilot flags gusts ≥65 km/h or rain ≥20 mm per hour on a scheduled
          leg. Confirm any delay with the carrier.
        </small>
        {r.alerts
          .filter((x) => x.part !== r.part)
          .map((x) => (
            <button key={x.part} className="textbtn" onClick={() => pick(x.part)}>
              <Wind size={16} />
              Check {partName(x.part)} · {x.origin}
              <ArrowRight size={14} />
            </button>
          ))}
      </section>
      <section className="panel agPane">
        <div className="eyebrow">Public data · {live.filter((f) => f.state === 'checked').length} checked</div>
        <h2>What Walter could verify</h2>
        <div>
          {live.length ? (
            live.map(line)
          ) : (
            <small>Offline snapshot. Open the local service and run agents to check the latest conditions.</small>
          )}
        </div>
        {!!pending.length && (
          <details>
            <summary>{pending.length} sources need setup</summary>
            {pending.map(line)}
          </details>
        )}
        <small>
          Refresh checks eligible feeds. Cached for 15 minutes, trade for one day. Public data cannot qualify a
          supplier or set a unit price.
        </small>
      </section>
    </div>
  )
}
function History({ report }) {
  const [idx, choose] = useState(0)
  const run = report.runs[idx] || report.runs[0]
  if (!run)
    return (
      <div className="panel agPane">
        <h2>No recorded runs yet</h2>
        <p>Run agents in the local app to see each step, its timing and the approval checks.</p>
      </div>
    )
  const max = Math.max(1, ...run.steps.map((s) => s.ms))
  return (
    <div className="agGrid">
      <section className="panel agPane">
        <div className="eyebrow">Latest runs · all parts</div>
        <h2>Execution history</h2>
        <div>
          {report.runs.map((r, i) => (
            <button
              className={'agRunItem ' + (run.id === r.id ? 'selected' : '')}
              key={r.id}
              onClick={() => choose(i)}
            >
              <Activity size={17} />
              <div>
                {fmtDate(r.started)} · {fmtTime(r.started)}{' '}
                <small>
                  {r.id.substring(0, 12)} · {r.transport}
                </small>
              </div>
              <span>
                {r.scores.model_accepted
                  ? 'Model + policy'
                  : r.scores.model_requested
                    ? 'Policy protected'
                    : 'Policy'}
              </span>
            </button>
          ))}
        </div>
        <small>
          Langfuse receives timings and numeric checks only when configured. Local history excludes messages and
          document contents.
        </small>
      </section>
      <section className="panel agPane">
        <div className="eyebrow">
          {run.transport} · {run.scores.checks_completed} checks
        </div>
        <h2>What ran</h2>
        <div>
          {run.steps.map((s) => (
            <div className="agTiming" key={s.agent}>
              <span>{s.agent}</span>
              <i style={{ width: Math.max(1, (s.ms * 100) / max) + '%' }} />
              <span>{s.ok ? fmt(s.ms) + ' ms' : 'Failed'}</span>
            </div>
          ))}
        </div>
        <small>
          {run.scores.public_feeds_checked} sources checked · {run.scores.live_sends} external messages · Buyer
          approval required
        </small>
        <button
          className="textbtn"
          onClick={() => download('Walter-run-' + run.id + '.json', JSON.stringify(run, null, 2))}
        >
          <Download size={14} />
          Export trace
        </button>
      </section>
    </div>
  )
}
function Review({ r, open, pick, busy, go }) {
  const [active, expand] = useState(-1)
  const a = r.actions[0],
    watch = r.watch[0]
  const port = r.ports.find((p) => p.code === watch?.origin)
  const why = {
    drawing: r.quote?.reason,
    reply: a.assessment?.detail || 'The supplier has answered. Check the evidence before closing this case.',
    waiting: 'A request is already open. Follow its progress in the shared thread.',
    dispatch:
      watch &&
      [
        port?.label || watch.origin,
        watch.feed === 'Open-Meteo' && port?.gust != null
          ? port.gust + ' km/h peak gusts forecast'
          : watch.feed + ' signal',
        watch.reference + ' scheduled ' + fmtDate(watch.when),
      ]
        .filter(Boolean)
        .join(' · ') + '. Confirm timing with the carrier.',
    schedule: r.steps[0].detail,
    contract: a.reason||r.steps[1].detail,
    approval: 'Check the approval trail and delegated authority before releasing a change.',
    receipt:a.reason||'Match the delivery to open order lines. Check for split receipts before assigning fault.',
    capacity: a.text,
  }[a.kind]
  const caution=[r.moved>0,Object.keys(r.risk).length>0,false,!!(r.watch.length||r.shared.length),r.cover!=null&&r.cover<7,!!r.quote,false]
  const other = r.alerts.find((x) => x.part !== r.part)
  const part3D = ['001', '002', '003'].includes(r.part.slice(-3))
  return (
    <div className="agGrid">
      <div className="agLeft">
        <section className="panel agDecision">
          <div className={'agModel ' + (busy ? 'agBusy' : '')}>
            <div className="agCross" />
            {part3D ? <Part mid={r.part} /> : <FileText size={76} strokeWidth={1} />}
            <div className="agOverlay">
              <span>{r.part}</span>
              <button onClick={() => go('assembly', r.part)}>
                <Box size={14} /> Product <ArrowUpRight size={13} />
              </button>
            </div>
            {a.kind === 'drawing' && r.quote?.reviewed && (
              <div className="agRevision">
                Quoted {r.quote.quoted} <ArrowRight size={14} /> Required {r.quote.required}
              </div>
            )}
            {a.kind === 'dispatch' && (
              <div className="agRevision">
                <Wind size={16} />
                {watch.origin} · {fmtDate(watch.when)}
              </div>
            )}
          </div>
          <div className="agBody">
            <div className="eyebrow">
              {a.owner} · {names[a.supplier]}
            </div>
            <h2>{r.decision}</h2>
            <p>{why}</p>
            <div className="buttons wrap">
            <button className="primary" disabled={busy} onClick={() => open(a)}>
              {a.kind === 'dispatch' ? 'Review dispatch request' : a.kind==='drawing'?'Review correction draft':a.title}
              <ArrowRight size={16} />
            </button>
            {a.kind==='drawing'&&<button className="textbtn" onClick={()=>go('paths',r.part)}>Compare sourcing <ArrowUpRight size={14}/></button>}
            </div>
          </div>
        </section>
        {other && (
          <button className="agAlert" disabled={busy} onClick={() => pick(other.part)}>
            <Wind size={19} />
            <span>
              Also check {partName(other.part)} · {other.origin} {fmtDate(other.when)}
            </span>
            <ArrowRight size={16} />
          </button>
        )}
      </div>
      <section className="panel agPane agSteps">
        <div className="between">
          <div>
            <div className="eyebrow">
              {r.trace ? 'Completed run' : r.mock ? 'Offline snapshot' : 'Evidence preview'}
            </div>
            <h2>How Walter got here</h2>
          </div>
          <ShieldCheck size={23} />
        </div>
        <div className="agFlow" key={r.trace?.id || r.part}>
          {r.steps.map((item, i) => (
            <div className="agStep" key={item.name} style={{ '--i': i }}>
              <button aria-expanded={active === i} onClick={() => expand(active === i ? -1 : i)}>
                <i className={caution[i]?'agFlag':''} aria-label={caution[i]?'Review finding':'Checked'}>
                  {caution[i]?<TriangleAlert size={13}/>:<Check size={13} />}
                </i>
                <span>{item.name}</span>
                <b>{item.title}</b>
                <ChevronDown size={16} />
              </button>
              {active === i && (
                <div className="agDetail">
                  <p>{item.detail}</p>
                  <button className="textbtn" onClick={() => open({...item,supplier:i===6?r.actions[0].supplier:undefined})}>
                    View evidence <ArrowUpRight size={14} />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
        <details className="agMore">
          <summary>Other actions ({r.actions.length - 1})</summary>
          {r.actions.slice(1).map((x) => (
            <button className="agAlternative" key={x.kind} disabled={busy} onClick={() => open(x)}>
              {x.title} · {names[x.supplier]}
              <ArrowRight size={14} />
            </button>
          ))}
        </details>
        <div className="agFoot">
          <span>{r.mock ? 'Recorded data' : r.trace ? r.mode : 'Run to refresh public feeds'}</span>
          <span>Buyer approval required</span>
        </div>
      </section>
    </div>
  )
}
export function Agents({ data, events, go, view, select, setActor, remember, write, reload }) {
  const mids = [...new Set(data.suppliers.flatMap((s) => s.parts.map((x) => x.mid)))].sort()
  const [mid, pick] = useState(mids.includes(view) ? view : imp),
    [tab, change] = useState(0),
    [report, set] = useState(null),
    [draft, edit] = useState(null),
    [busy, wait] = useState(false),
    [error, warn] = useState(''),
    [revision, retry] = useState(0)
  const head = events.at(-1)?.hash || null
  const running = useRef()
  const load = async (execute = false) => {
    running.current?.abort()
    const c = new AbortController()
    running.current = c
    warn('')
    wait(execute)
    try {
      const r = data.offline
        ? (window.__BRIEFS__ || __SAMPLE_REVIEWS__)[mid]
        : await request(
            execute ? 'agents' : 'agents?part=' + encodeURIComponent(mid),
            execute ? { part: mid, root: data.root, head, model: true, refresh: true } : null,
            c.signal,
          )
      if (c.signal.aborted) return
      if (!r) throw Error('This recording does not include reviews. Open the live Walter app.')
      if (r.root !== data.root || (!data.offline && r.head !== head))
        throw Error('New evidence arrived. Refresh this case.')
      set(r)
    } catch (e) {
      if (!c.signal.aborted) warn(e.message)
    } finally {
      if (!c.signal.aborted) wait(false)
    }
  }
  useEffect(() => {
    remember(mid)
    set(null)
    edit(null)
    load()
    return () => running.current?.abort()
  }, [mid, data.root, head, revision])
  // Downgrade expired evidence even if this tab remains open. Never refetch a public source in the background.
  useEffect(()=>{
    if(data.offline || !report || busy || draft)return
    const expiries=report.feeds.filter(x=>x.attempt&&(x.state==='checked'||x.state==='unavailable')).map(x=>(x.attempt+(x.name==='UN Comtrade'?86400:900))*1000)
    if(!expiries.length)return
    const timer=setTimeout(()=>retry(i=>i+1),Math.max(1500,Math.min(...expiries)-Date.now()+150))
    return ()=>clearTimeout(timer)
  },[report,busy,data.offline,draft])
  const choose = (m) => {
    pick(m)
    change(0)
  }
  const open = (a) => {
    if (busy)return
    if (a.kind && a.text && a.kind!=='capacity') {
      edit(a)
      return
    }
    select(a.supplier || report.profiles[0].id)
    setActor('Buyer')
    go(a.view, a.tab)
  }
  async function share() {
    if (!draft?.text.trim()) return
    if(draft.kind==='dispatch'&&report.feeds.some(f=>f.attempt&&f.state==='checked'&&f.ports&&Date.now()/1000>=f.attempt+900)){
       edit(null);warn('This signal expired. Run agents again before posting the request.');return
    }
    const isDispatch=draft.kind==='dispatch'
    const isQuote=draft.kind==='drawing'
    const c=data.cases.find(x=>x.id===draft.topic)
    if(!isDispatch&&!isQuote&&!c)return
    const topic=isDispatch?'route':draft.topic
    const ok = await write({
      actor: 'Buyer',
      type: isDispatch?'route':isQuote?'change':'request',
      topic,
      supplier: draft.supplier,
      mid,
      owner:draft.owner,summary:draft.title,
      ...(isDispatch?{checkRef:draft.topic}:isQuote?{reference:report.quote?.path}:{kind:c.kind,po:c.lines[0].po,line:c.lines[0].line}),
      text: draft.text.trim(),
    })
    if (ok) {
      select(draft.supplier)
      setActor('Supplier')
      go(c?'inbox':'desk', topic)
    }
  }
  const offline = data.offline || report?.mock
  return (
    <div className="agRoot">
      <Title
        eyebrow={'Acme · Snapshot ' + data.id}
        side={
          <div className="buttons wrap">
            <select
              aria-label="Review part"
              className="routeSelect"
              value={mid}
              disabled={busy}
              onChange={(e) => choose(e.target.value)}
            >
              {mids.map((x) => (
                <option key={x} value={x}>
                  {partName(x)}
                </option>
              ))}
            </select>
            {!offline && (
              <button className="primary" disabled={busy || !report} onClick={() => load(true)}>
                {busy ? <LoaderCircle className="agSpin" size={16} /> : <ScanLine size={17} />}
                {busy ? 'Running checks…' : 'Run agents'}
              </button>
            )}
          </div>
        }
      >
        Agent review
      </Title>
      <div className="agNav">
        {tabs.map((t, i) => (
          <button key={t} aria-pressed={tab === i} onClick={() => change(i)}>
            {t}
          </button>
        ))}
      </div>
      {error && (
        <div className="agAlert" role="alert">
          {error}
          <button
            onClick={() => {
              reload()
              retry((x) => x + 1)
            }}
          >
            Reload
          </button>
        </div>
      )}
      {busy && (
        <div className="agRunning" role="status">
          Checking transport feeds and reviewing the next action locally…
        </div>
      )}
      {!report && !error && <p role="status">Matching orders and suppliers…</p>}
      {report &&
        [
          <Review key={mid} r={report} open={open} pick={choose} go={go} busy={busy} />,
          <Signals report={report} pick={choose} />,
          <Business initial={report.business} offline={offline} />,
          <History key={report.runs[0]?.id || 'empty'} report={report} />,
        ][tab]}
      {draft && (
        <Modal close={() => edit(null)}>
          <div className="agDraft">
            <div className="eyebrow">{names[draft.supplier]} · local draft</div>
            <h2>{draft.kind==='dispatch'?'Verify the shipment':draft.title}</h2>
            <textarea
              aria-label={draft.kind==='dispatch'?'Dispatch request':'Review draft'}
              maxLength={3600}
              rows={6}
              value={draft.text}
              onChange={(e) => edit({ ...draft, text: e.target.value })}
            />
            {report.strategy&&draft.kind===report.actions[0].kind&&<div className="agTip">
              <small>{report.strategy.basis} · {report.strategy.method}</small><p>{report.strategy.text}</p>
              {report.strategy.closed>0&&<small>{report.strategy.accepted} accepted in {report.strategy.closed} decided offers with this supplier</small>}
              <button className="textbtn" disabled={draft.text.includes(report.strategy.text)} onClick={()=>edit({...draft,text:draft.text.trim()+'\n'+report.strategy.text})}>{draft.text.includes(report.strategy.text)?'Added to draft':'Add question'}</button>
              </div>}
            {data.offline?<small>Read-only review. Start the local service to record a request and track replies.</small>:<>
            <small>Visible in this local workspace only. No email or order will be sent.</small>
            <button className="primary" disabled={!draft.text.trim() || draft.text.length>3600} onClick={share}>
              {draft.topic.startsWith('case-')?'Add to supplier inbox':'Add to shared desk'} <ArrowRight size={16} />
            </button></>}
          </div>
        </Modal>
      )}
    </div>
  )
}
