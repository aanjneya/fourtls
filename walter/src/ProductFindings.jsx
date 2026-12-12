import { AgentAssignment } from './AgentAssignment'
const titles = {
  po_stuck_approval: 'Order approval pending',
  quality_hold_failed_aql: 'Quality inspection failed',
  quantity_jump: 'Receipt quantity needs checking',
  supplier_downtime: 'Supplier downtime',
  tracker_mismatch: 'Shipment status conflicts',
  missing_from_tracker: 'Shipment tracking missing',
  forecast_exposure: 'Stock shortage projected',
  rev_blocked: 'Drawing release required',
  single_source: 'Single supplier',
}
const supplierActions = {
  unconfirmed_po: 'Request written order confirmation',
  po_confirmation_mismatch: 'Clarify the order confirmation',
  missing_from_tracker: 'Request shipment tracking details',
  tracker_mismatch: 'Confirm the shipment’s actual status',
  supplier_downtime: 'Ask about delivery during downtime',
  contract_unilateral_notice: 'Challenge the proposed price increase',
  contract_unit_price_drift: 'Clarify the price against the contract',
  contract_confirmation_price_drift: 'Request a corrected price confirmation',
  contract_conditional_release: 'Request supplier qualification evidence',
}
export const supplierActionable = (issue) => Boolean(issue.supplier_id && supplierActions[issue.type])

export function readable(text, atlas) {
  let result = text || ''
  for (const supplier of atlas?.vendors || []) result = result.replaceAll(supplier.id, supplier.name)
  for (const part of atlas?.parts || []) result = result.replaceAll(part.id, part.name)
  return result
}

export function findingsFor(choice) {
  const rows = choice.issues.filter(supplierActionable).map((issue) => ({
    id: 'issue-' + issue.id,
    issueId: issue.id,
    title: supplierActions[issue.type],
    summary: issue.summary, reason: issue.reason,
    supplier: choice.part.suppliers.find((supplier) => supplier.id === issue.supplier_id)?.name,
    severity: issue.severity, evidence: issue.evidence,
    reference: [issue.po_number && 'PO ' + issue.po_number, issue.shipment_id].filter(Boolean).join(' · '),
  }))
  return rows.sort((a, b) => b.severity - a.severity)
}
export function FindingCards({ findings, onSelect }) {
  const severityLabels = { 1: 'Info', 2: 'Low', 3: 'Medium', 4: 'High', 5: 'Critical' }
  return <div className="findingCards">{findings.map((row) =>
    <div className="findingWithAgent" key={row.id}>
    <button className="findingCard" onClick={() => onSelect(row)}>
      <span className="findingMeta">
        <span className={'severityBadge severity' + row.severity}>
          {severityLabels[row.severity] || 'Unrated'}{severityLabels[row.severity] && ' · ' + row.severity + '/5'}
        </span>
        {row.reference && <small>{row.reference}</small>}
      {row.newlyRaised && <span className="badge">New from import</span>}
      </span>
      <b>{row.title}</b>
      {row.supplier && <small>{row.supplier}</small>}
    </button>
    <AgentAssignment issueId={row.issueId} />
    </div>,
  )}</div>
}
export function ProductFindings({ list, select, newFindings = [], importScoped }) {
  const rows = list.flatMap((choice) => findingsFor(choice).map((row) => ({
    ...row, id: choice.mid + '/' + row.id, mid: choice.mid, newlyRaised: newFindings.includes(row.issueId),
    title: choice.part.name + ' · ' + row.title,
  }))).sort((a, b) => Number(b.newlyRaised) - Number(a.newlyRaised) || b.severity - a.severity)
  return <div className="activity"><h2>{importScoped ? 'Import findings' : 'Product findings'}</h2>
    <p>{rows.length} supplier {rows.length === 1 ? 'finding' : 'findings'} {importScoped ? 'raised from imported evidence' : 'across this product'}</p>
    <FindingCards findings={rows} onSelect={(row) => select(row.mid)} />
    {!rows.length && <p>{importScoped ? 'This import did not raise a new supplier follow-up.' : 'No supplier follow-ups are needed for this product.'}</p>}
  </div>
}
