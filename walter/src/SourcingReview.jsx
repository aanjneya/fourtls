import { useEffect, useState } from 'react'
import { FileText } from 'lucide-react'
import { Title } from './UI'
import { productApi } from './product-data.mjs'
import { readable } from './ProductFindings'
import { fmtDate, money } from './logic.mjs'
import { AssessmentLoading, LoadError, Loading, LoadingRows, WorkspaceLoading } from './LoadingState'

const agentNames = {
  contract_guard: 'Contract Guard', profiler: 'Supplier Profiler', sourcing_paths: 'Sourcing Scout',
  planner: 'Planner', negotiation_prep: 'Negotiation Prep', detective: 'Data Detective',
  chaser: 'Chaser', ingest: 'Ingest', quality: 'Quality', opportunities: 'Opportunity Monitor',
}
const avatars = import.meta.glob('./agents/*.png', { eager: true, query: '?url', import: 'default' })
const agentImages = { sourcing_paths: 'sourcing-scout', contract_guard: 'contract-guard', negotiation_prep: 'negotiation-prep' }
const units = (value) => value == null ? 'Unavailable' : value.toLocaleString()
const highPriority = new Set(['stop', 'escalate', 'engineering', 'revision', 'quality', 'high_risk', 'revised_schedule'])
const routinePriority = new Set(['baseline', 'margin', 'fx', 'planning', 'logistics', 'wait'])
const actionLabels = {
  quality: 'Verify supplier release', revision: 'Check drawing revision', engineering: 'Review engineering evidence',
  price_notice: 'Check proposed price increase', cost: 'Compare supplier costs', time: 'Check shorter lead times',
  single_source: 'Qualify a backup supplier', high_risk: 'Check supply coverage',
  revised_schedule: 'Reconcile delivery dates', verified_tier: 'Compare verified offers',
  inquiry: 'Review a supplier switch', approval: 'Review the proposed split',
  planning: 'Resolve a sourcing blocker', unsigned_amendment: 'Check the proposed amendment',
}
const priority = (action) => highPriority.has(action.reason) ? 3 : routinePriority.has(action.reason) ? 1 : 2
const byPriority = (a, b) => priority(b) - priority(a) ||
  (a.due_on || '9999').localeCompare(b.due_on || '9999')

const financialActionLabels = {
  baseline: 'Verify the current delivered cost',
  margin: 'Confirm the revenue baseline',
  fx: 'Confirm the exchange rate',
  settlement: 'Reconcile purchase and receipt records',
  receipt_review: 'Resolve receipt exceptions',
  reconciliation: 'Review unmatched receipts',
}
const checklistActionLabels = {
  ...actionLabels,
  inquiry: 'Confirm supplier price and capacity',
  quality: 'Verify the release for new orders',
  wait: 'Track the supplier’s reply',
  logistics: 'Verify freight and delivery costs',
  tooling: 'Review tooling requirements',
  stop: 'Resolve the issue blocking this request',
  escalate: 'Escalate the supplier issue',
}

function Priority({ action }) {
  const score = priority(action)
  return <span className={'riskFactorPoints ' + ['neutral', 'low', 'moderate', 'high'][score]}
    title="Priority is based on the type of action">
    {['', 'Routine', 'Moderate', 'High'][score]} priority · {score}/3
  </span>
}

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

function ActionChecklist({ atlas, actions }) {
  const financial = (action) => Object.hasOwn(financialActionLabels, action.reason)
  const groups = [
    { title: 'Supplier and switch checks', actions: actions.filter((action) => !financial(action)) },
    { title: 'Costs and savings checks', actions: actions.filter(financial) },
  ]
  return <section className="panel section sourcingChecklist">
    <h3>Next actions</h3>
    {!actions.length && <p>No next actions are recorded for this part.</p>}
    {groups.filter((group) => group.actions.length).map((group) => <section key={group.title}>
      <h4>{group.title}</h4>
      <ul className="sourcingChecklistRows">
        {group.actions.map((action, index) => {
          const title = financialActionLabels[action.reason] ||
            (action.reason === 'planning' && /^Qualify a second source\b/i.test(action.action)
              ? 'Qualify a backup supplier' : checklistActionLabels[action.reason])
          const paths = (action.evidence || []).filter((path) => atlas.sources.some((source) => source.path === path))
          const description = readable(action.action, atlas)
          return <li key={index}>
            <h5>{title || description}</h5>
            {title && <p>{description}</p>}
            <div className="sourcingChecklistMeta">
              <span><b>Owner</b> {action.owner}</span>
              {action.due_on && <span><b>Due</b> {fmtDate(action.due_on, true)}</span>}
            </div>
            {paths.length > 0 && <details>
              <summary>Source documents</summary>
              <Sources atlas={atlas} paths={paths} />
            </details>}
          </li>
        })}
      </ul>
    </section>)}
  </section>
}

function AllocationComparison({ atlas, part, report, change, comparisonReady, blockers }) {
  const { current, annual_units: annualUnits } = report.option
  const proposed = change?.allocation
  const share = (quantity) => annualUnits ? 100 * (quantity || 0) / annualUnits : 0
  const percent = (quantity) => new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(share(quantity)) + '%'
  const suppliers = part.suppliers.filter(({ id }) => id in current || id in (proposed || {}))
  const chartColors = ['#3855bd', '#178274', '#a16b20', '#82529c']
  const firstBlocker = blockers.find((item) => /landed|quote|capacity|release/i.test(item)) || blockers[0]
  const furtherChecks = blockers.filter((item) => item !== firstBlocker)
  const paths = change?.evidence || report.option.sources || []
  return <section className="panel section sourcingAllocation">
    <div className="sourcingAllocationHeading">
      <h3>Supplier split</h3>
      {annualUnits > 0 && <p>{units(annualUnits)} units per year</p>}
    </div>
    {!annualUnits || !suppliers.length ? <p>Annual supplier volumes are unavailable.</p> :
      <div className="sourcingSplitGrid">
        {[['Current split', current], ...(proposed ? [['Proposed split', proposed]] : [])].map(([label, allocation]) =>
          <div className="sourcingSplit" key={label}>
            <h4>{label} {label === 'Proposed split' && <span className={'riskFactorPoints ' + (comparisonReady ? 'low' : 'moderate')}>
            {comparisonReady ? 'Ready for review' : 'Needs verification'}
          </span>}</h4>
            <div className="sourcingSplitBar" aria-hidden="true">
              {suppliers.map(({ id }, index) => allocation[id] > 0 && <span key={id}
                style={{ width: share(allocation[id]) + '%', backgroundColor: chartColors[index % chartColors.length] }} />)}
            </div>
            <dl>{suppliers.map((supplier, index) => <div key={supplier.id}>
              <dt><i style={{ backgroundColor: chartColors[index % chartColors.length] }} />
                <span>{supplier.name}{label === 'Current split' && supplier.days != null && <small>{supplier.days} days listed lead time</small>}</span>
              </dt>
              <dd><b>{percent(allocation[supplier.id])}</b> <span>{units(allocation[supplier.id] || 0)} units</span></dd>
            </div>)}</dl>
          </div>)}
      </div>}
    {change && <div className="sourcingSplitOutcome">
      <div><small>Estimated lead time</small><b>{change.lead_days_saved == null ? 'Unconfirmed'
        : change.lead_days_saved === 0 ? 'No change'
          : Math.abs(change.lead_days_saved) + (change.lead_days_saved > 0 ? ' days faster' : ' days slower')}</b></div>
      <div><small>Estimated net benefit · 12 months</small>
        <b>{change.net_12m_eur == null ? 'Awaiting verified costs' : money('EUR', change.net_12m_eur)}</b></div>
    </div>}
    {firstBlocker && <div className="sourcingSplitCheck">
      <b>Before changing the split</b><p>{firstBlocker}</p>
      {(furtherChecks.length > 0 || paths.length > 0) && <details>
        <summary>Checks and sources</summary>
        {furtherChecks.length > 0 && <ul>{furtherChecks.map((item) => <li key={item}>{item}</li>)}</ul>}
        <Sources atlas={atlas} paths={paths} />
      </details>}
    </div>}
  </section>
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
    return actions ? [{ part, actions: actions.sort(byPriority) }] : []
  }).sort((a, b) => byPriority(a.actions[0], b.actions[0]) || a.part.name.localeCompare(b.part.name))
  const active = queue.find(({ part }) => part.id === selected)
  const part = active?.part
  return <>
    <Title sub="Decide where to buy, when to shift volume, and what to verify first.">Supplier recommendations</Title>
    {!records && (error ? <LoadError title="Supplier recommendations unavailable" message={error}
      retry={() => { setError(''); retry(version + 1) }} />
      : <WorkspaceLoading page="paths" heading={false} assessment={selected?.startsWith('CMP-')} />)}
    {scan?.state === 'stale' && <p role="status">Showing the last completed sourcing scan.</p>}
    {records && !queue.length && <section className="panel section"><p>
      {scan.state === 'pending' ? 'The first sourcing scan is pending.' : 'No sourcing actions need attention.'}
    </p></section>}
    {queue.length > 0 && <div className={'sourcingQueueLayout' + (part ? ' hasAssessment' : '')}>
      <section className="panel section">
        <div className="between sourcingQueueHeading">
          <h2>Recommended buying actions</h2><span>{queue.length} {queue.length === 1 ? 'part' : 'parts'}</span>
        </div>
        <div className="sourcingQueue">
          {queue.map(({ part: item, actions }) => <button key={item.id} className="findingCard"
            aria-pressed={part?.id === item.id} onClick={() => { select(item.id); remember(item.id) }}>
            <b>{item.name}</b>
            <Priority action={actions[0]} />
            <span>{actionLabels[actions[0].reason] || 'Review supplier action'}</span>
            {actions.length > 1 && <small>{actions.length} recommendations</small>}
          </button>)}
        </div>
      </section>
      {part && <div className="stack">
        <h2 className="sourcingSelectedPart">{part.name}</h2>
        <PartReview key={part.id} {...{ atlas, part }} needsBackup={active.actions.some((action) => action.reason === 'single_source')} />
      </div>}
    </div>}
  </>
}

function PartReview({ atlas, part, needsBackup }) {
  const [tab, setTab] = useState('decision')
  const [report, setReport] = useState(null)
  const [activity, setActivity] = useState(null)
  const [rfq, setRfq] = useState(null)
  const [scout, setScout] = useState(null)
  const [scoutError, setScoutError] = useState(false)
  const [rfqError, setRfqError] = useState('')
  const [launching, setLaunching] = useState(false)
  const [error, setError] = useState('')
  const [activityError, setActivityError] = useState('')
  const [version, retry] = useState(0)
  const rfqPath = 'negotiation/comparable-rfq/' + encodeURIComponent(part.id)
  useEffect(() => {
    const request = new AbortController()
    const options = { signal: request.signal }
    productApi('sourcing/advisor/' + encodeURIComponent(part.id), options).then(setReport)
      .catch((failure) => { if (!request.signal.aborted) setError(failure.message) })
    productApi('profiles/materials/' + encodeURIComponent(part.id) + '/activity', options).then(setActivity)
      .catch((failure) => { if (!request.signal.aborted) setActivityError(failure.message) })
    return () => request.abort()
  }, [part.id, version])
  const hasCase = Boolean(rfq?.case_id)
  const scoutComplete = scout?.state === 'complete'
  useEffect(() => {
    if (!needsBackup || scoutComplete) return
    const request = new AbortController()
    const refresh = () => productApi('sourcing/scout/' + encodeURIComponent(part.id), { signal: request.signal })
      .then((result) => {
        if (!request.signal.aborted) {
          setScout(result)
          setScoutError(false)
        }
      }).catch(() => { if (!request.signal.aborted) setScoutError(true) })
    refresh()
    const timer = setInterval(refresh, 15000)
    return () => { request.abort(); clearInterval(timer) }
  }, [needsBackup, scoutComplete, part.id])
  useEffect(() => {
    if (launching) return
    const request = new AbortController()
    const refresh = () => productApi(rfqPath, { signal: request.signal }).then((result) => {
      if (!request.signal.aborted) {
        setRfq(result)
        setRfqError('')
      }
    }).catch((failure) => { if (!request.signal.aborted) setRfqError(failure.message) })
    refresh()
    const timer = hasCase ? setInterval(refresh, 15000) : null
    return () => { request.abort(); clearInterval(timer) }
  }, [rfqPath, launching, hasCase, version])
  const launch = async () => {
    setLaunching(true)
    setRfqError('')
    try { setRfq(await productApi(rfqPath, { body: {} })) }
    catch (failure) { setRfqError(failure.message) }
    finally { setLaunching(false) }
  }
  const supplierName = (id) => atlas.vendors.find((row) => row.id === id)?.name || id
  const text = (value) => readable(value, atlas)
  const proposal = report?.roadmap.alternatives.find((row) => row.changes.some((change) => change.part_id === part.id))
  const change = proposal?.changes.find((row) => row.part_id === part.id)
  const firstAction = report?.next_actions.find((action) => !['wait', 'margin', 'baseline', 'fx'].includes(action.reason))
  const inquiry = report?.roadmap.requests.find((row) => row.part_id === part.id)?.inquiry
  const comparisonReady = proposal?.status === 'buyer_review'
  const blockers = [...new Set([...(proposal?.blockers || []), ...(report?.option.blockers || [])].map(text))]
  const destination = change?.units_moved > 0 && change.receiving_supplier
    ? supplierName(change.receiving_supplier) : null
  const reductions = destination ? Object.entries(report.option.current).flatMap(([supplier, current]) => {
    const reduction = current - (change.allocation[supplier] || 0)
    return reduction > 0 ? [{ supplier: supplierName(supplier), reduction }] : []
  }) : []
  const missingRequests = rfq?.suppliers.some((supplier) => !supplier.status)
  const canLaunch = rfq && !rfq.assigned && (hasCase ? missingRequests : destination && inquiry && !comparisonReady)
  const showScout = needsBackup && !destination
  const leads = scout?.candidates || []
  const scoutTitle = scoutError ? 'Scout results unavailable' : !scoutComplete ? 'Scout is looking for a backup supplier'
    : leads.length ? 'Scout found potential backup suppliers' : 'Scout found no matches in the sources it checked'
  const switchTitle = destination ? 'Switch volume to ' + destination
    : showScout ? scoutTitle : comparisonReady ? 'Review revised terms' : 'No supplier switch proposed'
  const byAgent = new Map()
  for (const finding of activity?.findings || []) {
    const findings = byAgent.get(finding.agent) || []
    findings.push(finding)
    byAgent.set(finding.agent, findings)
  }
  if (!report) return error ? <LoadError title="Assessment unavailable" message={error}
    retry={() => { setError(''); setActivityError(''); retry(version + 1) }} /> : <AssessmentLoading />
  return <div className="sourcingReview">
    <section className="panel section sourcingRecommendation" aria-live="polite">
      <div className="eyebrow">{showScout ? 'Backup supplier search' : 'Supplier switch'}</div>
      <h2>{switchTitle}</h2>
      {report && <>
        {destination && <div className="sourcingSwitchMove">
          <strong>{units(change.units_moved)} units per year</strong>
          {reductions.length === 1 && <span>from {reductions[0].supplier}</span>}
          {reductions.length > 1 && <ul>{reductions.map(({ supplier, reduction }) =>
            <li key={supplier}>{units(reduction)} units from {supplier}</li>
          )}</ul>}
        </div>}
        {destination && <p>{comparisonReady ? 'Ready for buyer review.' : 'Verify the price, delivery dates and available capacity before switching.'}</p>}
        {!destination && !showScout && <p>{text(blockers[0] || firstAction?.action || 'The assessment found no supported change.')}</p>}
        {showScout && scoutComplete && <>
          <p>Scout checked {units(scout.internal_records_checked)} existing supplier records.
            {scout.external_status === 'searched' ? ' External sources were also searched.' : ' External search was unavailable.'}</p>
          {leads.length > 0 && <>
            <p>Confirm samples, capacity, and quality release before moving volume.</p>
            <ul className="sourcingScoutLeads">
              {leads.slice(0, 3).map((lead) => <li key={lead.supplier_id}>
                <b>{lead.name}</b> <span>{lead.country} · Unverified lead</span>
                <p>{text(lead.reasons[0])}</p>
                {/^(https:\/\/)/i.test(lead.source)
                  ? <a href={lead.source} target="_blank" rel="noreferrer">Manufacturer evidence</a>
                  : <Sources atlas={atlas} paths={[lead.source]} />}
              </li>)}
            </ul>
            {leads.length > 3 && <small>Showing 3 of {leads.length} leads</small>}
          </>}
        </>}
        {canLaunch && <div className="sourcingSwitchAction">
          <button className="primary" type="button" disabled={launching} onClick={launch}>
            {launching ? 'Starting review…' : 'Start switch review'}
          </button>
          <small>Chaser {rfq.delivery === 'automatic' ? 'contacts the suppliers' : 'drafts supplier requests'} to verify the proposed switch.</small>
        </div>}
        {rfq?.suppliers.length > 0 && <div>
          {rfq.assigned && <b>Assigned to Chaser</b>}
          <ul className="sourcingRfqStatus">{rfq.suppliers.map((supplier) => <li key={supplier.supplier_id}>
            <b>{supplierName(supplier.supplier_id)}</b><span>
              {supplier.status === 'draft' && rfq.delivery === 'offline' ? 'Draft saved' : supplier.next}
            </span>
          </li>)}</ul>
        </div>}
        {rfqError && <p role="status">{rfqError} <button className="secondary" onClick={() => { setRfqError(''); retry(version + 1) }}>Reload status</button></p>}
      </>}
    </section>
    <div className="seg sourcingDetailNav" role="group" aria-label="Recommendation details">
      {[['decision', 'Decision'], ['evidence', 'Agent evidence'], ['actions', 'Next actions']].map(([id, label]) =>
        <button key={id} className={tab === id ? 'active' : ''} aria-pressed={tab === id} onClick={() => setTab(id)}>
          {label}
        </button>)}
    </div>
    <div className="sourcingDetail">
      {tab === 'decision' && (
      <div className="stack">
        {report && <AllocationComparison {...{ atlas, part, report, change, comparisonReady, blockers }} />}
      </div>)}
      {tab === 'evidence' && (
        <section className="panel section">
          <h3>What agents found</h3>
          {activityError && <p role="status">{activityError}</p>}
          {!activity && !activityError && <Loading label="Loading agent evidence"><LoadingRows /></Loading>}
          {activity && !activity.findings.length && <p>No agent findings are recorded for this part.</p>}
          {[...byAgent].map(([agent, findings]) => <details className="sourcingAgentFinding sourcingAgentGroup" key={agent}>
            <summary>
            <div className="sourcingAgentName">
              {avatars['./agents/' + (agentImages[agent] || agent) + '.png'] &&
                <img alt="" src={avatars['./agents/' + (agentImages[agent] || agent) + '.png']} />}
              <b>{agentNames[agent] || agent.replaceAll('_', ' ')}</b>
              <small>{findings.length} {findings.length === 1 ? 'finding' : 'findings'}</small>
            </div>
            <p className="sourcingTakeaway">{text(findings[0].narrative)}</p>
            </summary>
            {findings.map((finding, i) => <div className="productFact" key={i}>
              <p>{text(finding.narrative)}</p><Sources atlas={atlas} paths={finding.sources || []} />
            </div>)}
          </details>)}
        </section>)}
      {tab === 'actions' && report && <ActionChecklist atlas={atlas} actions={report.next_actions} />}
    </div>
  </div>
}
