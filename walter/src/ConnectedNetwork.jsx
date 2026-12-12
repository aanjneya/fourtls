import { useEffect, useState } from 'react'
import { SupplyMap } from './SupplyMap'
import { Title, Modal } from './UI'
import { productApi, openOrder } from './product-data.mjs'
import { readable, supplierActionable } from './ProductFindings'
import { fmt, fmtDate } from './logic.mjs'

export function ConnectedNetwork(props) {
  const [state, setState] = useState(null)
  const [error, setError] = useState('')
  const [version, refresh] = useState(0)
  const [detail, show] = useState(null)
  useEffect(() => {
    const request = new AbortController()
    Promise.all([productApi('atlas', { signal: request.signal }),
      productApi('profiles/suppliers', { signal: request.signal }),
      productApi('sourcing/supplier-updates', { signal: request.signal })])
      .then(([atlas, profiles, updates]) => { if (!request.signal.aborted) { setState({ atlas, profiles, updates }); setError('') } })
      .catch((failure) => { if (!request.signal.aborted) setError(failure.message) })
    return () => request.abort()
  }, [version])
  if (!state) return <section className="panel section"><h2>Supply network</h2>
    <p>{error || 'Loading supplier records…'}</p><button className="secondary" onClick={() => refresh(version + 1)}>Retry</button></section>
  const { atlas, profiles, updates } = state
  const vendor = atlas.vendors.find((row) => row.id === props.s.id) || atlas.vendors[0]
  if (!vendor) return <p>No suppliers have been indexed.</p>
  const profile = profiles.find((row) => row.supplier_id === vendor.id)
  const parts = atlas.parts.filter((part) => part.suppliers.some((supplier) => supplier.id === vendor.id))
  const orders = parts.flatMap((part) => part.orders.filter((order) => order.supplier_id === vendor.id && openOrder(order)))
  const shipments = new Set(parts.flatMap((part) => part.inbound.filter((row) => row.supplier_id === vendor.id).map((row) => row.id)))
  const issues = atlas.issues.filter((issue) => issue.supplier_id === vendor.id && issue.status !== 'resolved' && supplierActionable(issue))
  const notices = updates.filter((row) => row.supplier_id === vendor.id && row.status !== 'aligned')
  const evidence = (paths) => [...new Set(paths.filter(Boolean))].flatMap((path) => {
    const source = atlas.sources.find((row) => row.path === path)
    return source ? [<a key={path} href={'/api/atlas/sources/' + source.id} download>{path.split('/').at(-1)}</a>] : []
  })
  return <>
    <Title sub={atlas.vendors.length + ' suppliers · ' + atlas.counts.shipments + ' recorded shipments'}
      side={<div className="titleActions buttons">
        <button className="primary" onClick={() => props.go('orders')}>New order</button>
        <button className="secondary" onClick={() => refresh(version + 1)}>Refresh</button>
      </div>}>Supply network</Title>
    {error && <p role="alert">{error}</p>}
    <div className="networkLayout">
      <SupplyMap {...props} atlas={atlas} s={vendor} onPlant={() => show({ title: atlas.customer,
        text: atlas.site, paths: atlas.products.map((product) => product.source) })} />
      <section className="panel section networkLivePanel">
        <h2>{vendor.name}</h2><p>{vendor.city} · {vendor.country}</p>
        <div className="numbers">
          <div><small>Open lines</small><h3>{orders.length}</h3></div>
          <div><small>Shipments</small><h3>{shipments.size}</h3></div>
          <div><small>Parts</small><h3>{parts.length}</h3></div>
        </div>
        <div className="productFact"><b>On-time delivery</b>
          <h3>{profile?.on_time_pct == null ? 'Insufficient history' : profile.on_time_pct.toFixed(1) + '%'}</h3>
          <p>Matched written confirmations and posted receipts.</p>
          {profile?.avg_slip_days != null && <p>Average slip {profile.avg_slip_days.toFixed(1)} days</p>}
        </div>
        <button className="secondary" onClick={() => { props.select(vendor.id); props.go('profiles') }}>
          Full supplier profile
        </button>
        {props.stress !== 'normal' && <div className="productFact">
          <b>Yantian outage <small className="integrationBadge">Not connected</small></b>
          <p>Backend shortage recalculation is unavailable.</p>
          <button className="secondary" onClick={() => props.setStress('normal')}>Reset scenario</button>
        </div>}
        <h3>Current findings</h3>
        <div className="findingCards">
          {issues.map((issue) => <button className="findingCard" key={issue.id} onClick={() => show({
            title: readable(issue.summary, atlas), text: readable(issue.reason, atlas),
            paths: issue.evidence.map((ref) => ref.path) })}>
            <b>{readable(issue.summary, atlas)}</b>
          </button>)}
          {notices.map((row) => <button className="findingCard" key={row.id} onClick={() => show({
            title: row.kind.replaceAll('_', ' '), text: row.action + ' ' + row.blockers.join(' '), paths: row.evidence })}>
            <b>{row.kind === 'revised_schedule' ? 'Delivery date changed' : 'Lead time notice'}</b>
            <small>{row.po_number && 'PO ' + row.po_number + ' · '}{fmtDate(row.confirmed_new || row.effective_from, true)}</small>
          </button>)}
          {!issues.length && !notices.length && <p>No unresolved findings for this supplier.</p>}
        </div>
        <details className="productFact"><summary>Open purchase orders</summary>
          {orders.map((order) => <p key={order.number + '/' + order.line}>PO {order.number}/{order.line} · {fmt(order.quantity)} units · {fmtDate(order.date, true)}
            {order.source === 'walter_order' && <> <small className="walterPoBadge">Walter</small></>}</p>)}
        </details>
        <details className="productFact"><summary>Sourcing assessments</summary>
          {parts.map((part) => <Advisor key={part.id} part={part} show={show} />)}
        </details>
        <p>Live shipment positions <small className="integrationBadge">Not connected</small></p>
        <p>Carrier booking &amp; rerouting <small className="integrationBadge">Not connected</small></p>
      </section>
    </div>
    <div className="roster">{atlas.vendors.map((row) => <button className={'rosterCard ' + (row.id === vendor.id ? 'chosenCard' : '')}
      key={row.id} onClick={() => { props.select(row.id); props.setStress('normal') }}>{row.name}</button>)}</div>
    {detail && <Modal close={() => show(null)} wide><h2>{detail.title}</h2>
      <p>{detail.text}</p><div className="productDraftField">{evidence(detail.paths || [])}</div></Modal>}
  </>
}

function Advisor({ part, show }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function load() {
    setBusy(true)
    setError('')
    try {
      const report = await productApi('sourcing/advisor/' + encodeURIComponent(part.id))
      show({ title: part.name, text: report.next_actions.map((row) => row.owner + ': ' + row.action).join('\n\n'),
        paths: report.option.sources })
    } catch (failure) { setError(failure.message) }
    finally { setBusy(false) }
  }
  return <div><button className="textbtn" disabled={busy} onClick={load}>{part.name}</button>{error && <p role="alert">{error}</p>}</div>
}
