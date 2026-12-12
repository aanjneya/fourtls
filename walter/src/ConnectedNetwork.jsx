import { useEffect, useState } from 'react'
import { SupplyMap } from './SupplyMap'
import { Title, Modal } from './UI'
import { productApi } from './product-data.mjs'
import { FindingCards, findingsFor, readable, supplierActionable } from './ProductFindings'
import { AgentAssignment } from './AgentAssignment'
import { LoadError, WorkspaceLoading } from './LoadingState'

export function ConnectedNetwork(props) {
  const [atlas, setAtlas] = useState(null)
  const [error, setError] = useState('')
  const [selected, select] = useState('')
  const [detail, show] = useState(null)
  const [version, refresh] = useState(0)
  useEffect(() => {
    const request = new AbortController()
    async function load() {
      try {
        const result = await productApi('atlas', { signal: request.signal })
        if (!request.signal.aborted) { setAtlas(result); setError('') }
      } catch (failure) { if (!request.signal.aborted) setError(failure.message) }
    }
    void load()
    const timer = setInterval(load, 15000)
    return () => { request.abort(); clearInterval(timer) }
  }, [version])
  if (!atlas) return error
    ? <LoadError title="Supplier risks unavailable" message={error} retry={() => { setError(''); refresh(version + 1) }} />
    : <WorkspaceLoading page="home" heading={!props.embedded} listOnly={props.listOnly} />
  const risks = atlas.parts.flatMap((part) => findingsFor({
    part, issues: atlas.issues.filter((issue) => issue.part_id === part.id && issue.status !== 'resolved'),
  }).map((row) => ({ ...row, part, supplierId: atlas.issues.find((issue) => issue.id === row.issueId)?.supplier_id })))
    .sort((a, b) => b.severity - a.severity)
  const supplierIds = new Set(risks.map((row) => row.supplierId))
  const selection = props.selectedSupplier || selected
  const vendor = atlas.vendors.find((row) => row.id === selection)
  const visible = selection ? risks.filter((row) => row.supplierId === selection) : risks
  const high = risks.filter((row) => row.severity >= 4).length
  const impacted = new Set(risks.map((row) => row.part.id))
  const forecasts = atlas.products.filter((product) => product.forecast &&
    impacted.has(product.forecast.limiting_part))
  function choose(id) { select(id); props.select(id); props.setStress('normal') }
  return <>
    {!props.embedded && <Title sub="Supply risks and supplier follow-ups"
      side={<div className="titleActions buttons">
        <button className="primary" onClick={() => props.go('orders')}>New order</button>
        <button className="secondary" onClick={() => refresh(version + 1)}>Refresh</button>
      </div>}>Supplier network</Title>}
    <div className="networkRiskSummary">
      <span><b>{high}</b> high-priority findings</span>
      <span><b>{supplierIds.size}</b> suppliers need attention</span>
      <span><b>{impacted.size}</b> affected parts</span>
    </div>
    {error && <p role="alert">{error}</p>}
    <div className={'networkLayout riskNetworkLayout' + (props.listOnly ? ' supplierListRisk' : '')}>
      {!props.listOnly && <SupplyMap {...props} atlas={{ ...atlas, issues: atlas.issues.filter(supplierActionable) }}
        s={{ id: selected }} select={choose} onPlant={() => select('')} />}
      <section className="panel section networkRiskPanel">
        <div className="between">
          <h2>{vendor?.name || 'Network risks'}</h2>
        </div>
        <p>{visible.length} supplier follow-ups · Highest severity first</p>
        {props.stress !== 'normal' && <div className="scenarioNotice">
          <b>Yantian outage <small className="integrationBadge">Simulation</small></b>
          <p>Port-closure impact recalculation is not connected.</p>
          <button className="textbtn" onClick={() => props.setStress('normal')}>Return to recorded risks</button>
        </div>}
        <div className="productPanelScroll">
          <FindingCards findings={visible.map((row) => ({ ...row,
            reference: row.part.name + (row.reference ? ' · ' + row.reference : '') }))}
            onSelect={(row) => { choose(row.supplierId); show(row) }} />
          {!visible.length && <p>No supplier follow-ups in the current indexed records.</p>}
        </div>
        <small className="networkRiskLegend">Orange and red routes indicate recorded high-priority findings.</small>
      </section>
    </div>
    {detail && <Modal close={() => show(null)} wide>
      <div className="eyebrow">{detail.supplier} · {detail.part.name}</div>
      <h2>{detail.title}</h2>
      <span className={'severityBadge severity' + detail.severity}>Severity {detail.severity}/5</span>
      <p>{readable(detail.summary, atlas)}</p><p>{readable(detail.reason, atlas)}</p>
      {forecasts.filter((product) => product.bom.some((line) => line.part === detail.part.id)).map((product) =>
        <div className="productFact" key={product.id}><b>{product.name}</b>
          <p>Current forecast: {product.forecast.shortfall} pumps short. Limiting component: {readable(product.forecast.limiting_part, atlas)}.</p>
          <small>This is the product forecast. Attribution to this supplier finding requires further analysis.</small>
        </div>)}
      <div className="productDraftField">{detail.evidence.map((ref) => {
        const source = atlas.sources.find((row) => row.path === ref.path && (!ref.sha256 || row.sha256 === ref.sha256))
        return source && <a key={source.id} href={'/api/atlas/sources/' + source.id} download>{source.path.split('/').at(-1)}</a>
      })}</div>
      <AgentAssignment issueId={detail.issueId} inline />
    </Modal>}
  </>
}
