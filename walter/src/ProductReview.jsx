import { useEffect, useState } from 'react'
import { ArrowRight, ChevronRight, Download, FileText, RotateCcw } from 'lucide-react'
import { Modal } from './UI'
import { download } from './Evidence'
import { fmt, fmtDate, money } from './logic.mjs'
import { noticeExposure, openOrder, productApi, revisedOrders } from './product-data.mjs'
import { FindingCards, findingsFor, readable } from './ProductFindings'
import { AgentAssignment } from './AgentAssignment'

function EvidenceLinks({ atlas, records = [] }) {
  const links = new Map()
  for (const record of records) {
    const ref = typeof record === 'string' ? { path: record } : record
    if (!ref?.path) continue
    const source = atlas.sources.find((row) => row.path === ref.path && (!ref.sha256 || row.sha256 === ref.sha256))
    if (source) links.set(source.id, { source, locator: ref.locator })
  }
  if (!links.size) return null
  return <div className="buttons wrap productEvidence">
    {[...links.values()].map(({ source, locator }) => (
      <a className="textbtn" key={source.id} href={'/api/atlas/sources/' + source.id} download title={source.path}>
        <FileText size={14} /> {source.path.split('/').at(-1)}{locator && ' · ' + locator}
      </a>
    ))}
  </div>
}

function Orders({ atlas, part, checks, revisions }) {
  const orders = part.orders.filter(openOrder)
  const unmatched = (checks.updates || []).filter((row) => row.part_id === part.id && row.kind === 'revised_schedule' && row.po_line == null)
  return <>
    {checks.errors?.orders && <p role="status">{checks.errors.orders}</p>}
    {revisions.map(({ order, change, replacements, reported }) => (
      <div className="productFact" key={order.number + '/' + order.line}>
        <b>PO {order.number}/{order.line} · {fmt(order.quantity)} units</b>
        {change && <p>PO promise changed from {fmtDate(change.old_value, true)} to {fmtDate(change.new_value, true)}.</p>}
        {replacements.length > 0 && <p>PO promise {fmtDate(order.date, true)}. Written dates differ: {replacements.map((date) => fmtDate(date, true)).join(', ')}.</p>}
        {reported.map((row) => <p key={row.id}>
          Supplier schedule {fmtDate(row.confirmed_old, true)} → {fmtDate(row.confirmed_new, true)}. {row.action}
        </p>)}
        <EvidenceLinks atlas={atlas} records={[order.source, change?.source,
          ...order.confirmations.map((row) => row.source), ...reported.flatMap((row) => row.evidence)]} />
      </div>
    ))}
    {unmatched.map((row) => <div className="productFact" key={row.id}>
      <b>Supplier schedule · PO {row.po_number}, item {row.supplier_item}</b>
      <p>{fmtDate(row.confirmed_old, true)} → {fmtDate(row.confirmed_new, true)}. {row.blockers.join(' ')}</p>
      <EvidenceLinks atlas={atlas} records={row.evidence} />
    </div>)}
    <h3>{orders.length} open order lines</h3>
    {orders.map((order) => <details className="productFact" key={order.number + '/' + order.line}>
      <summary>PO {order.number}/{order.line} · {order.supplier} · {fmt(order.quantity)} units</summary>
      <p>PO promise {fmtDate(order.date, true)}. Status {order.status}.</p>
      {order.confirmations.length ? order.confirmations.map((row, i) => <p key={row.id + '/' + i}>
        Written confirmation {row.id} · {fmt(row.quantity)} units · {fmtDate(row.date, true)}
      </p>) : <p>No linked written confirmation.</p>}
      {order.receipts.length ? order.receipts.map((row, i) => <p key={row.id + '/' + i}>
        Posted receipt {row.id} · {fmt(row.quantity)} units · {fmtDate(row.date, true)}
      </p>) : <p>No linked posted receipt.</p>}
      <EvidenceLinks atlas={atlas} records={[order.source, ...order.confirmations.map((row) => row.source),
        ...order.receipts.map((row) => row.source)]} />
    </details>)}
  </>
}

function Contracts({ atlas, audits, advisor, error }) {
  const option = advisor?.option
  return <>
    {error && <p role="status">{error}</p>}
    {option?.revision_checks.map((row) => <div className="productFact" key={row.supplier_id + row.quote}>
      <b>Quote revision review · {row.supplier_id}</b>
      <p>{row.warning}</p>
      <EvidenceLinks atlas={atlas} records={[row.quote, row.change]} />
    </div>)}
    {option?.release_checks.map((row) => <div className="productFact" key={row.supplier_id + row.change_id}>
      <b>{row.change_id} · Rev {row.revision} · {row.supplier_id}</b>
      <p>Release {row.status.replaceAll('_', ' ')} · Effective {fmtDate(row.effective_from, true)}</p>
      <EvidenceLinks atlas={atlas} records={row.evidence} />
    </div>)}
    {!audits.length && !error && <p>No contract audits are indexed for this part.</p>}
    {audits.map((row) => <details className="productFact" key={row.key}>
      <summary>PO {row.po_number}/{row.po_line} · {row.kind.replaceAll('_', ' ')}</summary>
      <p>{row.reason}</p>
      <p>{row.exposure != null && row.currency && <>Exposure {money(row.currency, row.exposure)} · </>}{row.approver || 'Approval route requires review'}</p>
      <EvidenceLinks atlas={atlas} records={row.evidence} />
    </details>)}
  </>
}

function Continuity({ atlas, choice, product, advisor, go }) {
  const { part, forecast, bom, mid } = choice
  const routes = [...new Set(part.inbound.map((row) => row.origin).filter(Boolean))]
  const stock = part.lots.reduce((total, lot) => total + lot.quantity, 0)
  const stockDate = part.lots.map((lot) => lot.as_of).filter(Boolean).sort().at(-1)
  return <>
    <div className="factRows">
      <div><span>Book stock</span><b>{part.lots.length ? fmt(stock) + ' units' : 'Unavailable'}</b></div>
      <div><span>Latest lot date</span><b>{fmtDate(stockDate, true)}</b></div>
      <div><span>Projected book coverage</span><b>{forecast?.days_of_cover == null ? 'Unavailable' : forecast.days_of_cover + ' days'}</b></div>
      <div><span>Forecast date</span><b>{fmtDate(product.forecast?.details.as_of, true)}</b></div>
      <div><span>Units per pump</span><b>{bom.quantity}</b></div>
      <div><span>Recorded shipment origins</span><b>{routes.join(', ') || 'Unavailable'}</b></div>
    </div>
    <p>Book stock requires physical confirmation. An order or shipment does not count as a posted receipt.</p>
    <EvidenceLinks atlas={atlas} records={[bom.source, ...part.lots.map((row) => row.source)]} />
    {part.suppliers.map((supplier) => (
      <div key={supplier.id} className="productFact">
        <b>{supplier.name}</b>
        <p>{supplier.days == null ? 'Lead time unavailable' : supplier.days + ' listed lead days'} · {atlas.vendors.find((row) => row.id === supplier.id)?.qualification || 'Qualification unavailable'}</p>
        <EvidenceLinks atlas={atlas} records={[supplier.source]} />
      </div>
    ))}
    {part.inbound.length > 0 && <details className="productFact">
      <summary>{part.inbound.length} shipment observations</summary>
      {part.inbound.map((row, i) => <div key={row.id + '/' + i}>
        <p>{row.id} · {row.origin || 'Origin unavailable'} · {row.status} · ETA {fmtDate(row.eta, true)}</p>
        <EvidenceLinks atlas={atlas} records={[row.source]} />
      </div>)}
    </details>}
    {advisor?.option.blockers.map((blocker) => <p key={blocker}>{blocker}</p>)}
    <button className="secondary" onClick={() => go('home', 'map')}>Supplier network <ArrowRight size={14} /></button>
  </>
}

export function ProductReview({ atlas, choice, product, refresh, refreshError, go }) {
  const { part, mid, forecast, issues } = choice
  const [detail, show] = useState('')
  const [finding, setFinding] = useState(null)
  const [tab, setTab] = useState('findings')
  const [checks, setChecks] = useState(null)
  const [revision, revise] = useState(0)
  const [manual, setManual] = useState('')
  useEffect(() => {
    const request = new AbortController()
    const partId = encodeURIComponent(mid)
    const options = { signal: request.signal }
    Promise.allSettled([
      productApi('changes?table=purchase_orders', options),
      productApi('sourcing/supplier-updates', options),
      productApi('contracts/audits', options),
      productApi('sourcing/advisor/' + partId, options),
      productApi('profiles/materials/' + partId + '/activity', options),
    ]).then(([changes, updates, audits, advisor, activity]) => {
      if (request.signal.aborted) return
      setChecks({
        changes: changes.value || [], updates: updates.value || [],
        audits: (audits.value || []).filter((row) => row.part_id === mid),
        advisor: advisor.value, activity: activity.value,
        errors: {
          orders: changes.reason?.message || updates.reason?.message,
          contracts: audits.reason?.message || advisor.reason?.message,
          follow: activity.reason?.message,
        },
      })
    })
    return () => request.abort()
  }, [mid, atlas, revision])
  const revisions = revisedOrders(part, checks?.changes || [], checks?.updates || [])
  const open = part.orders.filter(openOrder)
  const reported = checks?.updates.filter((row) => row.part_id === mid && row.kind === 'revised_schedule') || []
  const exposure = noticeExposure(checks?.audits || [])
  const hasRevisionCheck = Boolean(checks?.advisor?.option.revision_checks.length)
  const tasks = [
    ['Orders', checks?.errors.orders ? 'Partial order data' : revisions.length || reported.length
      ? revisions.length + ' linked lines for date review' : open.length + ' open order lines'],
    ['Contracts', checks?.errors.contracts ? 'Partial contract data' : hasRevisionCheck
      ? 'Review quote revision' : (checks?.audits.length || 0) + ' contract audit records'],
    ['Continuity', forecast?.days_of_cover == null ? 'Coverage unavailable' : forecast.days_of_cover + ' days of book cover'],
    ['Follow-up', checks?.errors.follow ? 'Partial follow-up data' : (checks?.advisor?.next_actions.length || 0) + ' recommended actions'],
  ]
  return <div className="activity">
    <div className="between">
      <div><h2>{part.name}</h2><p>{mid} · Drawing rev {part.rev || 'unavailable'}</p></div>
      <button className="iconbtn" title="Refresh product data" onClick={() => { refresh(); revise(revision + 1) }}>
        <RotateCcw size={15} />
      </button>
    </div>
    {refreshError && <p role="status">{refreshError}</p>}
    <div className="seg productTabs" aria-label="Part details">
      <button className={tab === 'findings' ? 'active' : ''} onClick={() => setTab('findings')}>
        Findings · {findingsFor(choice).length}
      </button>
      <button className={tab === 'checks' ? 'active' : ''} onClick={() => setTab('checks')}>Checks &amp; impact</button>
    </div>
    {tab === 'findings' && <div className="productPanelScroll">
      <FindingCards findings={findingsFor(choice)} onSelect={setFinding} />
      {!findingsFor(choice).length && <p>No unresolved findings for this component.</p>}
    </div>}
    {finding && <Modal close={() => setFinding(null)} wide>
      <div className="eyebrow">{mid} · {finding.reference}</div>
      <h2>{finding.title}</h2>
      <p>{readable(finding.summary, atlas)}</p>
      <p>{readable(finding.reason, atlas)}</p>
      <EvidenceLinks atlas={atlas} records={finding.evidence} />
      <AgentAssignment issueId={finding.issueId} inline />
    </Modal>}
    {tab === 'checks' && <div className="productPanelScroll">
    {!checks ? <p role="status">Loading checks…</p> : <>
      <div className="taskList">
        {tasks.map(([name, line]) => <button className="taskItem" key={name} onClick={() => show(name)}>
          <span><FileText size={12} /></span><div><small>{name}</small><b>{line}</b></div><ChevronRight size={14} />
        </button>)}
      </div>
      <button className="effect" onClick={() => show('Impact')}>
        <div><small>Proposed price exposure</small><b>{exposure.length ? exposure.map(([ccy, value]) => money(ccy, value)).join(' · ') : 'Not available'}</b></div>
        <ChevronRight size={16} />
      </button>
      {hasRevisionCheck && <button className="textbtn" onClick={() => show('Contracts')}>Review blocked quote <ArrowRight size={14} /></button>}
    </>}
    </div>}
    {detail && checks && <Modal close={() => show('')} wide>
      <div className="eyebrow">{mid} · {part.name}</div>
      <h2>{detail}</h2>
      {detail === 'Orders' && <Orders atlas={atlas} part={part} checks={checks} revisions={revisions} />}
      {detail === 'Contracts' && <Contracts atlas={atlas} audits={checks.audits} advisor={checks.advisor} error={checks.errors.contracts} />}
      {detail === 'Continuity' && <Continuity atlas={atlas} choice={choice} product={product} advisor={checks.advisor} go={go} />}
      {detail === 'Follow-up' && <>
        {checks.errors.follow && <p role="status">{checks.errors.follow}</p>}
        {issues.map((issue) => <div className="productFact" key={issue.id}><b>{issue.summary}</b><p>{issue.reason}</p><EvidenceLinks atlas={atlas} records={issue.evidence} /></div>)}
        {(checks.advisor?.next_actions || []).map((action, i) => <div className="productFact" key={i}>
          <b>{action.owner}{action.due_on && ' · ' + fmtDate(action.due_on, true)}</b>
          <p>{action.action}</p><EvidenceLinks atlas={atlas} records={action.evidence} />
        </div>)}
        {checks.activity?.timeline.length > 0 && <details className="productFact"><summary>Recorded agent activity</summary>
          {[...checks.activity.timeline].reverse().map((entry, i) => <p key={i}>
            {fmtDate(entry.at, true)} · {entry.narrative}{/^\/api\/atlas\/sources\/\d+$/.test(entry.href) &&
              <> <a href={entry.href} download>Source</a></>}
          </p>)}
        </details>}
      </>}
      {detail === 'Impact' && <>
        {exposure.map(([ccy, value]) => <p key={ccy}>{money(ccy, value)} proposed exposure from indexed open-order audits.</p>)}
        {!exposure.length && <p>No supported price exposure is available for this part.</p>}
        {exposure.length > 0 && <button className="textbtn" onClick={() => show('Contracts')}>Inspect audited lines <ArrowRight size={14} /></button>}
        <p>This review has no measured manual preparation baseline.</p>
        <label className="between">Your manual baseline estimate in minutes
          <input type="number" min="0" max="480" value={manual} onChange={(event) => setManual(event.target.value)} />
        </label>
        <button className="secondary" onClick={() => download('Walter-' + mid + '.json', JSON.stringify({
          part: mid, forecast, manualBaselineEstimate: manual === '' ? null : Number(manual),
          exposure, audits: checks.audits, revisedOrders: revisions, actions: checks.advisor?.next_actions,
        }, null, 2))}><Download size={15} /> Export work record</button>
      </>}
    </Modal>}
  </div>
}
