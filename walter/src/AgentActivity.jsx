import { useEffect, useState } from 'react'
import { Activity, Bot, ChevronRight } from 'lucide-react'
import { avatars } from './AgentAssignment'
import { LoadingRows } from './LoadingState'
import { productApi } from './product-data.mjs'
import { Modal, Title } from './UI'

const roles = {
  ingest: ['Ingest', 'Reads uploaded files and updates the records the agents use.'],
  reconciler: ['Reconciler', 'Checks orders, confirmations, shipments, and receipts for discrepancies.'],
  chaser: ['Chaser', 'Requests missing information and processes supplier replies.'],
  detective: ['Detective', 'Investigates findings and traces them back to the evidence.'],
  contract_guard: ['Contract Guard', 'Checks prices and supplier changes against contract terms.'],
  planner: ['Planner', 'Forecasts shortages and identifies affected products.'],
  sourcing_paths: ['Sourcing Scout', 'Looks for ways to recover supply and qualify alternatives.'],
  backup_scout: ['Backup Scout', 'Investigates potential second sources.'],
  negotiation_prep: ['Negotiation Prep', 'Builds negotiation briefs using pricing and supplier evidence.'],
  risk: ['Risk', 'Reassesses supplier and supply risks.'],
  profiler: ['Profiler', 'Updates supplier profiles from operational records.'],
  opportunities: ['Opportunities', 'Reassesses buying and allocation opportunities.'],
  coordinator: ['Coordinator', 'Starts runs and routes work to the agents.'],
}

const actions = {
  drop: 'Import started',
  table_ingested: 'Imported source records',
  drop_ingested: 'Finished reading files',
  raise_issue: 'Raised a finding',
  update_issue: 'Updated a finding',
  reconciled: 'Checked operational records',
  forecast: 'Recalculated supply forecast',
  contracts_reviewed: 'Reviewed contracts',
  brief_ready: 'Prepared a negotiation brief',
  mock_send: 'Simulated supplier request',
  demo_email_sent: 'Sent test email',
  dispatch_failed: 'Email delivery failed',
  autonomous_send: 'Sent supplier request',
  draft_email: 'Drafted supplier request',
  skip_rate_limit: 'Waiting on supplier outreach',
  risk_rated: 'Rated supply risk',
  error: 'Recorded an error',
}

const label = (value) => value.replaceAll('_', ' ').replace(/^./, (letter) => letter.toUpperCase())
const agentName = (agent) => roles[agent]?.[0] || label(agent)
const taskNames = {
  'files.changed': 'Reading uploaded files',
  'truth.updated': 'Checking updated records',
  'issue.raised': 'Reviewing a new finding',
  'risk.updated': 'Checking changes in supply risk',
  'paths.updated': 'Reviewing sourcing options',
  'search.backup_suppliers': 'Searching for backup suppliers',
  'investigate.finding': 'Investigating a supplier finding',
  'dispatch.request': 'Dispatching a supplier request',
  'email.requested': 'Preparing supplier outreach',
}
const taskName = (task) => taskNames[task] || label(task.replaceAll('.', ' '))

function explain(row, names) {
  const action = actions[row.action] || label(row.action)
  const resolved = row.detail.replace(/(?:SUP-\d+|CMP-[A-Z0-9-]+|FG-[A-Z0-9-]+)/g, (id) => names.get(id) || id)
  const notice = /^(SUP-\d+): (\d+) (unilateral notice|unit price drift|confirmation price drift) checks\. Review (\d+)\/(\d+) with (.+?)\.?$/.exec(row.detail)
  if (notice) {
    const [, supplier, count, type, po, line, owners] = notice
    const name = names.get(supplier) || supplier
    const subject = type === 'unilateral notice' ? 'price-change notices'
      : type === 'confirmation price drift' ? 'prices on order confirmations' : 'prices on purchase orders'
    return {
      title: `Reviewed ${subject}`,
      summary: `${name} · ${count} checks`,
      explanation: `Contract Guard checked ${subject} from ${name} against the agreed terms. It flagged line ${line} of purchase order ${po} for review by ${owners.replaceAll(' + ', ' and ')}.`,
    }
  }
  const leads = /^Found (\d+) backup supplier leads$/.exec(row.detail)
  if (leads) {
    const count = Number(leads[1])
    const part = names.get(row.data?.part_id)
    return {
      title: 'Searched for backup suppliers',
      summary: `${count ? `${count} potential ${count === 1 ? 'supplier' : 'suppliers'} found` : 'No potential suppliers found'}${part ? ' · ' + part : ''}`,
      explanation: `Backup Scout looked for another supplier${part ? ' for ' + part : ''}. ${count ? 'The leads still need to be qualified before they can supply the part.' : 'The search returned no candidates.'}`,
    }
  }
  if (row.action === 'mock_send') {
    const supplier = row.detail.match(/\bSUP-\d+\b/)?.[0]
    return {
      title: 'Simulated supplier request',
      summary: supplier ? `Chaser → ${names.get(supplier) || supplier}` : 'Chaser prepared a supplier message',
      explanation: 'Chaser prepared a message asking the supplier for missing or corrected information. The demo recorded a simulated delivery.',
    }
  }
  if (row.action === 'demo_email_sent') return {
    title: 'Sent rotor order confirmation request',
    summary: 'Chaser asked for written confirmation of the quantity and planned delivery date.',
  }
  return { title: action, summary: resolved, explanation: roles[row.agent]?.[1] }
}
const clock = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' })
const time = (value) => value ? clock.format(new Date(/(?:Z|[+-]\d\d:\d\d)$/.test(value) ? value : value + 'Z')) : ''

function Avatar({ agent }) {
  const image = avatars[agent] || (agent === 'chaser' ? avatars.Chaser : agent === 'backup_scout' ? avatars.sourcing_paths : null)
  return <span className="agentsAvatar" aria-hidden="true">
    {image ? <img src={image} alt="" /> : <Bot size={19} />}
  </span>
}

function SentMessage({ id }) {
  const [message, setMessage] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const request = new AbortController()
    productApi('outbox', { signal: request.signal }).then((rows) => {
      if (request.signal.aborted) return
      const saved = rows.find((row) => row.id === id)
      if (saved) setMessage(saved)
      else setError('The sent message is no longer available.')
    }).catch(() => {
      if (!request.signal.aborted) setError('Could not load the sent message.')
    })
    return () => request.abort()
  }, [id])
  if (error) return <p role="status">{error}</p>
  if (!message) return <LoadingRows count={2} />
  return <section className="agentsSentMessage" aria-label="Sent email">
    <dl>
      <dt>To</dt><dd>{message.to_email}</dd>
      <dt>Subject</dt><dd>{message.subject}</dd>
    </dl>
    <div className="agentsSentBody">{message.body}</div>
  </section>
}

export function Agents({ view, go, tourStep, setTourStep }) {
  const run = /^[a-f0-9]{12}$/.test(view || '') ? view : ''
  const [records, setRecords] = useState(null)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState('')
  const [catalog, setCatalog] = useState({ products: [], sources: [] })
  const [chosenPump, setChosenPump] = useState(null)
  const [active, setActive] = useState(null)
  const [detail, setDetail] = useState(null)
  useEffect(() => {
    const request = new AbortController()
    let timer
    async function refreshActive() {
      try {
        const work = await productApi('agents/active', { signal: request.signal })
        if (!request.signal.aborted) setActive(work)
      } catch {
        if (!request.signal.aborted) setActive(null)
      } finally {
        if (!request.signal.aborted) timer = setTimeout(refreshActive, 750)
      }
    }
    void refreshActive()
    return () => { request.abort(); clearTimeout(timer) }
  }, [])
  useEffect(() => {
    const request = new AbortController()
    let timer
    async function refreshCatalog() {
      try {
        const atlas = await productApi('atlas', { signal: request.signal })
        if (!request.signal.aborted) setCatalog({
          products: atlas.products, sources: atlas.sources,
          names: new Map([...atlas.products, ...atlas.parts, ...atlas.vendors].map((row) => [row.id, row.name])),
        })
      } catch {
        // The trace feed stays available while product data reconnects.
      } finally {
        if (!request.signal.aborted) timer = setTimeout(refreshCatalog, 5000)
      }
    }
    void refreshCatalog()
    return () => { request.abort(); clearTimeout(timer) }
  }, [])
  const importSources = catalog.sources.filter((source) => source.path.startsWith('imports/')
    && ['mapped', 'indexed'].includes(source.state) && (!run || source.run_id === run))
  const latestPump = catalog.products
    .map((product) => ({ id: product.id, revision: Math.max(0,
      ...importSources.filter((source) => source.path === product.source).map((source) => source.id)) }))
    .filter((product) => product.revision)
    .sort((a, b) => b.revision - a.revision)[0]?.id || ''
  const pump = chosenPump !== null && (chosenPump === '' || catalog.products.some((product) => product.id === chosenPump))
    ? chosenPump : latestPump
  const scopedPump = run && chosenPump === null ? '' : pump
  useEffect(() => {
    const request = new AbortController()
    let timer
    async function poll() {
      try {
        const query = new URLSearchParams({ limit: '400' })
        if (run) query.set('run_id', run)
        if (scopedPump) query.set('product_id', scopedPump)
        const rows = await productApi('trace?' + query, { signal: request.signal })
        if (request.signal.aborted) return
        setRecords(rows)
        setError('')
      } catch (failure) {
        if (!request.signal.aborted) setError(failure.message)
      } finally {
        if (!request.signal.aborted) timer = setTimeout(poll, 2000)
      }
    }
    setRecords(null)
    void poll()
    return () => { request.abort(); clearTimeout(timer) }
  }, [run, scopedPump])
  const rows = (records || []).filter((row) => row.detail && !row.action.startsWith('handle:') && row.action !== 'unhandled')
  const latest = new Map()
  rows.forEach((row) => {
    if (!latest.has(row.agent)) latest.set(row.agent, row)
  })
  const activeByAgent = new Map((active || []).map((work) => [work.agent, work]))
  const roster = [...new Set([...activeByAgent.keys(), ...latest.keys(), ...Object.keys(roles)])].sort((a, b) =>
    Number(activeByAgent.has(b)) - Number(activeByAgent.has(a)) || agentName(a).localeCompare(agentName(b)))
  const visible = rows.filter((row) => !selected || row.agent === selected)
  const featured = visible.find((row) => ['demo_email_sent', 'mock_send', 'autonomous_send', 'dispatch_failed'].includes(row.action)) || visible[0]
  const names = catalog.names || new Map()
  const selectedEvent = detail && explain(detail, names)
  return <>
    <Title sub={run ? 'Activity recorded for this import.' : 'Backend activity refreshes every two seconds.'}
      side={<div className="productTitleActions">
        <label className="pumpProductDropdown">Pump
          <select aria-label="Pump" value={pump} onChange={(event) => { setChosenPump(event.target.value); setSelected(''); if (run) go('agents') }}>
            <option value="">All pumps</option>
            {catalog.products.map((product) => <option key={product.id} value={product.id}>{product.id.replace(/^FG-/, '')}</option>)}
          </select>
        </label>
        {run ? <button className="textbtn" onClick={() => { setSelected(''); setChosenPump(''); go('agents') }}>View all activity</button>
          : <span className="agentsConnection"><Activity size={15} />{error ? 'Reconnecting' : records ? 'Live activity' : 'Connecting'}</span>}
      </div>}>
      Agents
    </Title>
    {error && <p role="status">Activity feed unavailable. Retrying automatically.</p>}
    <section className="agentsNow panel" aria-label="Working now">
      <h2>Working now</h2>
      {active?.length ? <div className="agentsNowItems">
        {[...activeByAgent.values()].map((work) => <button key={work.agent} type="button" onClick={() => setSelected(work.agent)}>
          <Avatar agent={work.agent} /><span><strong>{agentName(work.agent)}</strong><small>{taskName(work.task)}</small></span>
        </button>)}
      </div> : <p>{active ? 'No agents are currently running.' : 'Checking agent status…'}</p>}
    </section>
    <div className="agentsLayout">
      <aside className="panel agentsRoster" aria-label="Filter by agent">
        <button className="agentsFilter" aria-pressed={!selected} onClick={() => setSelected('')}>All agents</button>
        {roster.map((agent) => <button key={agent} className="agentsFilter" aria-pressed={selected === agent} onClick={() => setSelected(agent)}>
          <Avatar agent={agent} />
          <span><strong>{agentName(agent)} {activeByAgent.has(agent) && <span className="agentWorking">Working</span>}</strong>
            <small>{activeByAgent.has(agent) ? taskName(activeByAgent.get(agent).task)
              : latest.has(agent) ? explain(latest.get(agent), names).title : 'No recent activity'}</small>
          </span>
        </button>)}
      </aside>
      <section className="panel agentsFeed" aria-label="Agent activity">
        <h2>{selected ? roles[selected]?.[0] || label(selected) : 'Recent activity'}</h2>
        {selected && roles[selected] && <p>{roles[selected][1]}</p>}
        {!records && !error && <LoadingRows />}
        {records && !visible.length && <p>No recorded activity {run ? 'in this import' : 'in the recent log'}.</p>}
        <ol>
          {visible.map((row) => {
            const event = explain(row, names)
            return <li key={row.id}><button className="agentsEventButton"
              data-spotlight={row.id === featured?.id ? 'watch' : undefined}
              onClick={() => { setDetail(row); if (tourStep === 'watch') setTourStep('watchReturn') }}>
              <Avatar agent={row.agent} />
              <div className="agentsEvent">
                <div><strong>{event.title}</strong><time dateTime={row.ts}>{time(row.ts)}</time></div>
                <small>{agentName(row.agent)}</small>
                <p>{event.summary}</p>
              </div>
              <ChevronRight className="agentsEventArrow" size={16} aria-hidden="true" />
            </button></li>
          })}
        </ol>
      </section>
    </div>
    {selectedEvent && <Modal close={() => setDetail(null)}>
      <div className="agentsDetail">
        <div className="agentsDetailMeta"><Avatar agent={detail.agent} /><span>{agentName(detail.agent)}</span><time dateTime={detail.ts}>{time(detail.ts)}</time></div>
        <h2>{selectedEvent.title}</h2>
        {detail.action === 'demo_email_sent' && detail.data?.outbox_id ? <SentMessage key={detail.data.outbox_id} id={detail.data.outbox_id} />
          : <>
            <p>{selectedEvent.explanation || selectedEvent.summary}</p>
            {selectedEvent.explanation && <p>{selectedEvent.summary}</p>}
            <details><summary>Original activity log</summary><p>{detail.detail}</p></details>
          </>}
      </div>
    </Modal>}
  </>
}
