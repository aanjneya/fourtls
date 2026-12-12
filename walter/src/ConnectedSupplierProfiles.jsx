import { useEffect, useState } from 'react'
import { Info } from 'lucide-react'
import { Modal } from './UI'
import { productApi } from './product-data.mjs'
import { fmtDate } from './logic.mjs'
import { LoadError, PerformanceLoading, Skeleton, WorkspaceLoading } from './LoadingState'

const tabs = [
  ['profile', 'Performance'],
  ['lines', 'Delivery history'],
]

function Sources({ atlas, records }) {
  const paths = [...new Set(records.map((record) => typeof record === 'string' ? record : record?.path).filter(Boolean))]
  return <div className="buttons wrap">{paths.map((path) => {
    const source = atlas.sources.find((row) => row.path === path)
    return source && <a key={path} href={'/api/atlas/sources/' + source.id} download>{path.split('/').at(-1)}</a>
  })}</div>
}

function RiskFactor({ atlas, reason }) {
  const label = reason.factor?.replaceAll('_', ' ') || 'Risk factor'
  const points = reason.points
  const [level, tone] = !Number.isFinite(points) ? ['Unrated', 'neutral']
    : points >= 15 ? ['High risk', 'high']
    : points >= 5 ? ['Moderate risk', 'moderate']
    : points > 0 ? ['Low risk', 'low']
    : points < 0 ? ['Reduces risk', 'low'] : ['No added risk', 'neutral']
  return <div className="supplierRiskFactor">
    <div className="between supplierRiskFactorHeading">
      <b>{label}</b>
      <span className={'riskFactorPoints ' + tone}>{level}</span>
    </div>
    <p>{reason.text}</p>
    <Sources atlas={atlas} records={Array.isArray(reason.evidence) ? reason.evidence : []} />
  </div>
}

function deliveryStatus(order) {
  const agreed = order.confirmations.length === 1 ? order.confirmations[0].date : null
  const receipts = order.receipts
  const knownQuantity = receipts.every((row) => row.quantity != null)
  const posted = knownQuantity ? receipts.reduce((total, row) => total + row.quantity, 0) : null
  let running = 0
  const datedReceipts = receipts.filter((row) => row.date).sort((a, b) => a.date.localeCompare(b.date))
  const complete = order.quantity > 0 && knownQuantity && posted >= order.quantity &&
    datedReceipts.length === receipts.length && receipts.every((row) => row.quantity >= 0)
    ? datedReceipts.find((row) => (running += row.quantity) >= order.quantity)?.date : null
  const late = complete && agreed ? complete > agreed : null
  return { agreed, complete, late, posted, latest: datedReceipts.at(-1)?.date }
}

function DeliveryOrder({ atlas, order, part }) {
  const { agreed, complete, late, posted, latest } = deliveryStatus(order)
  const timing = late != null ? (late ? 'Late' : 'On time')
    : posted != null && order.quantity != null && posted < order.quantity ? 'Partially received' : 'Timing unverified'
  const units = (quantity) => quantity?.toLocaleString() ?? 'Unavailable'
  return <article className="deliveryOrder">
    <div className="between deliveryOrderHead">
      <div><h4>{part.name.replace(/\s*\([^)]*\)$/, '')}</h4>
        <small>PO {order.number} · Line {order.line}</small></div>
      <span className={'deliveryOrderStatus ' + (late === false ? 'onTime' : late === true ? 'late' : '')}>{timing}</span>
    </div>
    <dl className="deliveryOrderFacts">
      <div><dt>{agreed ? 'Confirmed date' : 'PO promise'}</dt><dd>{fmtDate(agreed || order.date, true)}</dd></div>
      <div><dt>{complete ? 'Fully received' : 'Latest receipt'}</dt><dd>{fmtDate(complete || latest, true)}</dd></div>
      <div><dt>Received / ordered</dt><dd>{units(posted)} / {units(order.quantity)}</dd></div>
    </dl>
    <details className="deliveryOrderSources">
      <summary>Source records</summary>
      {order.confirmations.map((row, i) => <p key={i}>Confirmation {row.id} · {fmtDate(row.date, true)} · {units(row.quantity)} units</p>)}
      {order.receipts.map((row, i) => <p key={i}>Receipt {row.id} · {fmtDate(row.date, true)} · {units(row.quantity)} units</p>)}
      <Sources atlas={atlas} records={[order.source, ...order.confirmations.map((row) => row.source), ...order.receipts.map((row) => row.source)]} />
    </details>
  </article>
}

function DeliveryStrip({ history }) {
  const [selected, setSelected] = useState(null)
  const deliveries = history.flatMap(({ order }) => {
    const { agreed, complete, late } = deliveryStatus(order)
    if (late == null) return []
    return [{ id: order.number + '/' + order.line, agreed, posted: complete, late }]
  }).sort((a, b) => a.posted.localeCompare(b.posted)).slice(-48)
  if (!deliveries.length) return <p>No deliveries have both a single written confirmation and a full posted receipt.</p>
  const detail = deliveries.find((row) => row.id === selected)
  return <div className="supplierDeliveryHistory">
    <div className="between"><b>Recent deliveries</b><small>{deliveries.length} order lines</small></div>
    <div className="supplierDeliveryBars" aria-label="Recent delivery outcomes">
      {deliveries.map((row) => <button key={row.id} type="button" className={row.late ? 'late' : 'onTime'}
        aria-pressed={selected === row.id}
        aria-label={`PO ${row.id}, ${row.late ? 'late' : 'on time'}, posted ${fmtDate(row.posted, true)}`}
        title={`PO ${row.id} · ${row.late ? 'Late' : 'On time'}`}
        onClick={() => setSelected(row.id)} />)}
    </div>
    <div className="between supplierHistoryDates"><small>{fmtDate(deliveries[0].posted, true)}</small>
      <small>{fmtDate(deliveries.at(-1).posted, true)}</small></div>
    {detail && <p><b>PO {detail.id}</b> · {detail.late ? 'Late' : 'On time'} · Confirmed {fmtDate(detail.agreed, true)} · Posted {fmtDate(detail.posted, true)}</p>}
  </div>
}

export function ConnectedSupplierProfiles({ s, select, view, go }) {
  const [atlas, setAtlas] = useState(null)
  const [error, setError] = useState('')
  const [scores, setScores] = useState(null)
  const [scoresError, setScoresError] = useState(false)
  const [version, refresh] = useState(0)
  const [selectedId, setSelectedId] = useState(s.id)
  useEffect(() => {
    const request = new AbortController()
    productApi('atlas', { signal: request.signal })
      .then(setAtlas)
      .catch((failure) => { if (!request.signal.aborted) setError(failure.message) })
    productApi('profiles/suppliers', { signal: request.signal })
      .then((rows) => { if (!request.signal.aborted) setScores(new Map(rows.map((row) => [row.supplier_id, row.reliability_score]))) })
      .catch(() => { if (!request.signal.aborted) setScoresError(true) })
    return () => request.abort()
  }, [version])
  if (!atlas) return error
    ? <LoadError title="Supplier profiles unavailable" message={error}
      retry={() => { setError(''); setScoresError(false); refresh(version + 1) }} />
    : <WorkspaceLoading page="profiles" heading={false} />
  const vendor = atlas.vendors.find((row) => row.id === selectedId) || atlas.vendors[0]
  if (!vendor) return <p>No suppliers have been indexed.</p>
  const rankedVendors = [...atlas.vendors].sort((a, b) =>
    (scores?.get(b.id) ?? -1) - (scores?.get(a.id) ?? -1) || a.name.localeCompare(b.name))
  return <div className="supplierCombinedLayout">
    <aside className="panel supplierPicker" aria-label="Suppliers">
      <small className="supplierRankingLabel">
        {scoresError ? 'Reliability scores unavailable' : scores ? 'Ranked by reliability' : 'Suppliers'}
      </small>
      {rankedVendors.map((row) => <button key={row.id}
        className={row.id === vendor.id ? 'selectedSupplier' : ''} aria-pressed={row.id === vendor.id}
        onClick={() => { setSelectedId(row.id); select(row.id) }}>
        <span className="supplierInitial">{row.name.slice(0, 1)}</span>
        <span className="supplierPickerName"><b>{row.name}</b><small>{[row.city, row.country].filter(Boolean).join(' · ')}</small></span>
        {scores && <span className="supplierScoreBadge"
          title={scores.get(row.id) == null ? 'No reliability score' : 'Reliability out of 100'}>
          {scores.get(row.id)?.toFixed(1) ?? '—'}
        </span>}
        {!scores && !scoresError && <Skeleton width={34} height={19} />}
      </button>)}
    </aside>
    <SupplierDetails key={vendor.id} {...{ atlas, vendor, view, go }} />
  </div>
}

function SupplierDetails({ atlas, vendor, view, go }) {
  const tab = tabs.some(([id]) => id === view) ? view : 'profile'
  const [results, setResults] = useState(null)
  const [limit, setLimit] = useState(20)
  const [showReliability, setShowReliability] = useState(false)
  useEffect(() => {
    const request = new AbortController()
    const options = { signal: request.signal }
    Promise.allSettled([
      productApi('profiles/suppliers/' + encodeURIComponent(vendor.id), options),
      productApi('risk?current=true', options),
    ]).then((rows) => { if (!request.signal.aborted) setResults(rows) })
    return () => request.abort()
  }, [vendor.id])
  const [profile, risks] = results || []
  const metrics = profile?.value
  const risk = risks?.value?.find((row) => row.entity_type === 'supplier' && row.entity_id === vendor.id)
  const parts = atlas.parts.filter((part) => part.suppliers.some((supplier) => supplier.id === vendor.id))
  const history = parts.flatMap((part) => part.orders.filter((order) => order.supplier_id === vendor.id && order.receipts.length)
    .map((order) => ({ part, order }))).sort((a, b) => String(b.order.order_date).localeCompare(String(a.order.order_date)))
  const contacts = metrics?.contacts?.length ? metrics.contacts : [{ name: vendor.contact, email: vendor.email }]
  const score = (value) => typeof value === 'number' ? value.toFixed(1) : 'Unavailable'
  const timedLines = metrics?.metrics.timed_lines ?? 0
  const onTimeRate = metrics?.on_time_pct
  const onTimeLines = onTimeRate == null ? null : Math.round(timedLines * onTimeRate / 100)
  const reliability = metrics?.reliability_score
  const outcomes = metrics?.metrics.scored_outcomes
  const failures = metrics?.metrics.fault_outcomes
  const riskScore = risk?.reasons?.find((reason) => typeof reason.score_0_100 === 'number')?.score_0_100
  const riskFactors = (risk?.reasons || []).filter((reason) => reason.text).sort((a, b) => (b.points || 0) - (a.points || 0))
  return <div className="stack">
    <section className="panel profileHead">
      <div className="supplierHeaderIdentity">
      <div className="identity"><div><h2>{vendor.name}</h2>
        <p>{[vendor.city, vendor.country, vendor.category, vendor.qualification].filter(Boolean).join(' · ')}</p>
      </div></div>
      {contacts.some((contact) => contact.name || contact.email) && <div className="supplierHeaderContacts">
        {contacts.filter((contact) => contact.name || contact.email).map((contact) =>
          <span key={contact.email || contact.name}>
            {contact.name && <b>{contact.name}</b>}
            {contact.email && <a href={'mailto:' + contact.email}>{contact.email}</a>}
          </span>)}
      </div>}
      </div>
      <nav className="tabs" aria-label="Profile sections">
        {tabs.map(([id, label]) => <button key={id} className={tab === id ? 'active' : ''}
          aria-pressed={tab === id} onClick={() => go('profiles', id)}>{label}</button>)}
      </nav>
    </section>
    {tab === 'profile' && (!results ? <PerformanceLoading /> : <div className="supplierScorecards">
      <section className="panel section supplierRiskCard">
        <h3>Supply risk</h3>
        <div className="supplierRiskHeadline">
          <strong className={'supplierGrade grade' + risk?.grade}>{risk?.rating || '—'}</strong>
          <div><small>Risk score</small><p><b>{score(riskScore)}</b>{riskScore != null && ' / 100'}</p></div>
        </div>
        {riskScore != null && <>
          <div className="supplierRiskScale" role="meter" aria-label="Supply risk score" aria-valuemin={0} aria-valuemax={100} aria-valuenow={riskScore}>
            {[20, 15, 15, 15, 15, 20].map((width, index) => <span key={index} style={{ flex: width }} />)}
            <i style={{ left: Math.max(0, Math.min(100, riskScore)) + '%' }} />
          </div>
          <div className="between supplierScaleLabels"><span>Lower risk · AAA</span><span>Higher risk · CCC</span></div>
        </>}
        {risks?.reason && <p role="status">{risks.reason.message}</p>}
        {risk && <details className="productFact" open><summary>Risk factors · {fmtDate(risk.computed_at, true)}</summary>
          <div className="supplierRiskFactors">
            {riskFactors.slice(0, 3).map((reason, i) => <RiskFactor key={i} atlas={atlas} reason={reason} />)}
          </div>
          {riskFactors.length > 3 && <details><summary>More risk factors</summary>
            <div className="supplierRiskFactors">
              {riskFactors.slice(3).map((reason, i) => <RiskFactor key={i} {...{ atlas, reason }} />)}
            </div>
          </details>}
        </details>}
      </section>
      <section className="panel section supplierPerformanceCard">
      <h3>Delivery performance</h3>
      {profile?.reason && <p role="status">{profile.reason.message}</p>}
      {metrics && <>
        <div className="supplierDeliveryHeadline">
          <strong>{score(onTimeRate)}{onTimeRate != null && '%'}</strong>
          <div><b>On-time delivery</b><small>{timedLines} matched delivery lines</small></div>
        </div>
        {onTimeLines != null && timedLines > 0 && <>
          <div className="supplierDeliveryLegend">
            <span><i /><b>{onTimeLines}</b> on time</span>
            <span><i /><b>{timedLines - onTimeLines}</b> late</span>
          </div>
        </>}
        <DeliveryStrip history={history} />
        <div className="supplierReliability">
          <div><b>Reliability</b>{' '}
            <button type="button" className="iconbtn reliabilityInfo" aria-label="How reliability is calculated"
              onClick={() => setShowReliability(true)}><Info size={15} /></button>
            <small>Based on verified outcomes and failures attributed to the supplier.</small>
          </div>
          <strong>{score(reliability)}{reliability != null && <small> / 100</small>}</strong>
        </div>
        {showReliability && <Modal close={() => setShowReliability(false)}>
          <h2>How reliability is calculated</h2>
          <p>Reliability measures verified successes and failures attributed to this supplier. The calculation adds one success and one failure to smooth out small samples.</p>
          {Number.isFinite(outcomes) && outcomes > 0 && Number.isFinite(failures) && reliability != null &&
            <p><b>{outcomes}</b> scored outcomes, including <b>{failures}</b> attributed failures.
              {' '}({outcomes - failures} + 1) ÷ ({outcomes} + 2) × 100 = <b>{reliability.toFixed(2)}/100</b>.</p>}
          <p>On-time delivery measures timing against written confirmations across matched deliveries.</p>
        </Modal>}
      </>}
      </section>
    </div>)}
    {tab === 'lines' && <section className="panel section">
      <h3>Orders with posted receipts</h3>
      {!history.length && <p>No posted receipts are linked to this supplier’s purchase orders.</p>}
      <div className="deliveryOrderList">
        {history.slice(0, limit).map(({ order, part }) =>
          <DeliveryOrder key={order.number + '/' + order.line + '/' + part.id} {...{ atlas, order, part }} />)}
      </div>
      {history.length > limit && <button className="secondary" onClick={() => setLimit(limit + 20)}>Show more orders</button>}
    </section>}
  </div>
}
