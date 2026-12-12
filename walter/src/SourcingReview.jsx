import { useEffect, useState } from 'react'
import { ArrowDownRight, FileText } from 'lucide-react'
import { Title } from './UI'
import { productApi } from './product-data.mjs'
import { readable } from './ProductFindings'
import { fmtDate, money } from './logic.mjs'

const agentNames = {
  contract_guard: 'Contract Guard', profiler: 'Supplier Profiler', sourcing_paths: 'Sourcing Scout',
  planner: 'Planner', negotiation_prep: 'Negotiation Prep', detective: 'Data Detective',
  chaser: 'Chaser', ingest: 'Ingest', quality: 'Quality', opportunities: 'Opportunity Monitor',
}
const avatars = import.meta.glob('./agents/*.png', { eager: true, query: '?url', import: 'default' })
const agentImages = { sourcing_paths: 'sourcing-scout', contract_guard: 'contract-guard', negotiation_prep: 'negotiation-prep' }
const units = (value) => value == null ? 'Unavailable' : value.toLocaleString()

function Sources({ atlas, paths }) {
  const sources = [...new Set(paths)].flatMap((path) => {
    const source = atlas.sources.find((row) => row.path === path)
    return source ? [source] : []
  })
  return <div className="sourcingSources">{sources.map((source) => (
    <a key={source.id} href={'/api/atlas/sources/' + source.id} download title={source.path}>
      <FileText size={13} /> {source.path.split('/').at(-1)}
    </a>
  ))}</div>
}

export function SourcingReview({ view, remember }) {
  const [records, setRecords] = useState(null)
  const [selected, select] = useState(view)
  const [error, setError] = useState('')
  const [version, retry] = useState(0)
  useEffect(() => {
    const request = new AbortController()
    const options = { signal: request.signal }
    Promise.all([productApi('atlas', options), productApi('sourcing/opportunities', options)]).then(setRecords)
      .catch((failure) => { if (!request.signal.aborted) setError(failure.message) })
    return () => request.abort()
  }, [version])
  const [atlas, scan] = records || []
  const actionsByPart = new Map()
  for (const action of scan?.opportunities || []) {
    if (!action.part_id || !action.action || action.reason === 'wait') continue
    const actions = actionsByPart.get(action.part_id) || []
    actions.push(action)
    actionsByPart.set(action.part_id, actions)
  }
  const queue = (atlas?.parts || []).flatMap((part) => {
    const actions = actionsByPart.get(part.id)
    return actions ? [{ part, actions }] : []
  })
  const active = queue.find(({ part }) => part.id === selected)
  const part = active?.part
  return <>
    <Title>Sourcing</Title>
    {!records && <section className="panel section" aria-live="polite">
      <p>{error || 'Loading recommendations…'}</p>
      {error && <button className="secondary" onClick={() => { setError(''); retry(version + 1) }}>Retry</button>}
    </section>}
    {scan?.state === 'stale' && <p role="status">Showing the last completed sourcing scan.</p>}
    {records && !queue.length && <section className="panel section"><p>
      {scan.state === 'pending' ? 'The first sourcing scan is pending.' : 'No sourcing actions need attention.'}
    </p></section>}
    {queue.length > 0 && <div className={'sourcingQueueLayout' + (part ? ' hasAssessment' : '')}>
      <section className="panel section">
        <h2>Needs attention <small>{queue.length}</small></h2>
        <div className="sourcingQueue">
          {queue.map(({ part: item, actions }) => <button key={item.id} className="findingCard"
            aria-pressed={part?.id === item.id} onClick={() => { select(item.id); remember(item.id) }}>
            <b>{item.name}</b>
            <span>{readable(actions[0].action, atlas)}</span>
            {actions.length > 1 && <small>{actions.length} recommendations</small>}
          </button>)}
        </div>
      </section>
      {part && <div className="stack">
        <h2 className="sourcingSelectedPart">{part.name}</h2>
        <PartReview key={part.id} {...{ atlas, part }} />
      </div>}
    </div>}
  </>
}

function PartReview({ atlas, part }) {
  const [report, setReport] = useState(null)
  const [activity, setActivity] = useState(null)
  const [error, setError] = useState('')
  const [activityError, setActivityError] = useState('')
  const [version, retry] = useState(0)
  useEffect(() => {
    const request = new AbortController()
    const options = { signal: request.signal }
    productApi('sourcing/advisor/' + encodeURIComponent(part.id), options).then(setReport)
      .catch((failure) => { if (!request.signal.aborted) setError(failure.message) })
    productApi('profiles/materials/' + encodeURIComponent(part.id) + '/activity', options).then(setActivity)
      .catch((failure) => { if (!request.signal.aborted) setActivityError(failure.message) })
    return () => request.abort()
  }, [part.id, version])
  const supplierName = (id) => atlas.vendors.find((row) => row.id === id)?.name || id
  const text = (value) => readable(value, atlas)
  const alternatives = (report?.roadmap.alternatives || []).flatMap((row) =>
    row.changes.filter((change) => change.part_id === part.id).map((change) => ({ row, change })))
  const best = alternatives[0]
  const firstAction = report?.next_actions[0]
  const blockers = [...new Set([...(report?.option.blockers || []), ...(best?.row.blockers || [])])]
  return <div className="sourcingReview">
    <section className="panel section sourcingRecommendation" aria-live="polite">
      <div className="eyebrow">Recommendation</div>
      <h2>{!report ? (error ? 'Assessment unavailable' : 'Assessing ' + part.name)
        : best?.row.status === 'buyer_review' ? 'Review a proposed allocation' : 'Keep the current allocation'}</h2>
      {error && <><p>{error}</p><button className="secondary" onClick={() => { setError(''); setActivityError(''); retry(version + 1) }}>Retry</button></>}
      {report && <>
        <p>{text(best?.row.next_action || firstAction?.action || activity?.headline ||
          'The assessment found no supported alternative allocation for this part.')}</p>
        <small>Assessment dated {fmtDate(report.as_of, true)} · {units(report.option.annual_units)} annual units in scope</small>
      </>}
    </section>
    <div className="sourcingReviewGrid">
      <div className="stack">
        <section className="panel section">
          <h3>Supplier comparison</h3>
          <div className="scroll"><table>
            <thead><tr><th>Supplier</th><th>Current annual units</th><th>Proposed annual units</th><th>Listed lead time</th></tr></thead>
            <tbody>{part.suppliers.map((supplier) => <tr key={supplier.id}>
              <td><b>{supplier.name}</b></td><td>{units(report?.option.current[supplier.id])}</td>
              <td>{best ? units(best.change.allocation[supplier.id] ?? 0) : '—'}</td>
              <td>{supplier.days == null ? 'Unavailable' : supplier.days + ' days'}</td>
            </tr>)}</tbody>
          </table></div>
          {best && <p>Proposed volumes are for evaluation. Existing orders remain in place.</p>}
        </section>
        <section className="panel section">
          <h3>Options and trade-offs</h3>
          {report && !alternatives.length && <p>No alternative allocation is supported by the current assessment.</p>}
          {alternatives.map(({ row, change }, index) => <details className="productFact" key={row.rank + '/' + index} open={index === 0}>
            <summary>{units(change.units_moved)} units to {supplierName(change.receiving_supplier)}
              {' · '}{row.status === 'buyer_review' ? 'Ready for buyer review' : 'Needs verification'}</summary>
            <p>{text(row.next_action)}</p>
            {change.lead_days_saved != null && <p>Estimated lead-time change: {change.lead_days_saved > 0 ? '−' : '+'}{Math.abs(change.lead_days_saved)} days</p>}
            {change.net_12m_eur != null
              ? <p>Estimated 12-month net benefit: {money('EUR', change.net_12m_eur)}</p>
              : <p>A net cost comparison needs verified landed terms.</p>}
            {change.cautions?.length > 0 && <ul>{change.cautions.map((caution) => <li key={caution}>{text(caution)}</li>)}</ul>}
            <Sources atlas={atlas} paths={change.evidence || []} />
          </details>)}
          {blockers.length > 0 && <><h4>What needs verification</h4><ul>{blockers.map((blocker) => <li key={blocker}>{text(blocker)}</li>)}</ul></>}
        </section>
      </div>
      <div className="stack">
        <section className="panel section">
          <h3>Agent findings</h3>
          {activityError && <p role="status">{activityError}</p>}
          {activity && !activity.findings.length && <p>No agent findings are recorded for this part.</p>}
          {activity?.findings.map((finding, i) => <div className="sourcingAgentFinding" key={i}>
            <div className="sourcingAgentName">
              {avatars['./agents/' + (agentImages[finding.agent] || finding.agent) + '.png'] &&
                <img alt="" src={avatars['./agents/' + (agentImages[finding.agent] || finding.agent) + '.png']} />}
              <b>{agentNames[finding.agent] || finding.agent.replaceAll('_', ' ')}</b>
            </div>
            <p>{text(finding.narrative)}</p><Sources atlas={atlas} paths={finding.sources || []} />
          </div>)}
        </section>
        <section className="panel section">
          <h3>Next actions</h3>
          {report && !report.next_actions.length && <p>No next action is recorded.</p>}
          {report?.next_actions.map((action, i) => <div className="productFact" key={i}>
            <b><ArrowDownRight size={14} /> {action.owner}</b>
            {action.due_on && <small> · {fmtDate(action.due_on, true)}</small>}
            <p>{text(action.action)}</p><Sources atlas={atlas} paths={action.evidence || []} />
          </div>)}
        </section>
      </div>
    </div>
  </div>
}
