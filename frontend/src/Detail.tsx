import { useState, useRef, useEffect } from 'react'
import { Ink } from './cinema/Ink'
import { ArrowRight, ChevronRight, Copy, FileCheck2, Truck } from 'lucide-react'
import {
  caseView,
  active,
  clean,
  code,
  day,
  getPart,
  label,
  num,
  partView,
  stats,
  title,
  type Atlas,
  type Open,
  type AssemblyPart,
  type Assembly,
  type Issue,
} from './data'
import { signal } from './signals'
import { Evidence, Finding } from './Workspace'
type Props = { data: Atlas; open: Open; id: string }
type Order = AssemblyPart['orders'][number]
const orderKey = (o: Order) => o.number + '/' + o.line
function OpenOrder({ o, open }: { o: Order; open: Open }) {
  return (
    <button className="listing" onClick={() => open({ kind: 'order', id: orderKey(o) })}>
      <span className="grow">
        <b>PO {orderKey(o)}</b>
        <small>
          {o.supplier} · {day(o.date)}
        </small>
      </span>
      <b>{num(o.quantity)}</b>
      <ChevronRight size={16} />
    </button>
  )
}
function SupplierOptions({ p, data, open }: { p: AssemblyPart; data: Atlas; open: Open }) {
  const [target, setTarget] = useState('')
  const [copied, setCopied] = useState(false)
  const pending = p.orders.find((o) => o.status === 'awaiting_approval')
  const ask = pending?.quantity
  return (
    <>
      <h3>{p.suppliers.length > 1 ? 'Compare suppliers' : 'Supplier terms'}</h3>
      <p>
        Prices come from order records and dated price lists. Confirm availability and a fresh quote before
        buying.
      </p>
      {p.suppliers.map((s) => {
        const orders = p.orders.filter((o) => o.supplier_id === s.id)
        const latest = orders.find((o) => o.unit_price != null)
        const held = orders.find((o) => o.status === 'awaiting_approval')
        const price = s.notice
        const request =
          'Hello ' +
          s.name +
          ',\n\nPlease confirm current unit price, quote validity and earliest delivery to ' +
          data.site +
          ' for ' +
          (ask ? num(ask) + ' units of ' : '') +
          p.name +
          ' (' +
          p.id +
          (p.rev ? ', revision ' + p.rev : '') +
          '). ' +
          (held ? 'Please reference PO ' + orderKey(held) + '. ' : '') +
          'This is a request for information only.\n\nThank you,\n' +
          data.buyer
        return (
          <section className="vendorCard" key={s.id}>
            <div className="row pair">
              <button onClick={() => open({ kind: 'vendor', id: s.id })}>
                <b>{s.name}</b>
                <ChevronRight size={14} />
              </button>
              <small>{s.days != null ? num(s.days) + ' days lead time' : 'Lead time unknown'}</small>
            </div>
            {latest && (
              <div className="priceMove">
                <small>Last order · {day(latest.order_date)}</small>
                <b>
                  {latest.currency} {latest.unit_price?.toFixed(2)}
                </b>
              </div>
            )}
            {price && (
              <>
                <div className="priceMove">
                  <small>
                    Price list · {day(price.from)} {price.from.slice(0, 4)}
                  </small>
                  <b className={price.price > price.previous ? 'up' : ''}>
                    {price.currency} {price.previous.toFixed(2)} → {price.price.toFixed(2)}
                  </b>
                </div>
                <details>
                  <summary>Price evidence</summary>
                  <Evidence data={data} open={open} path={price.source} />
                </details>
              </>
            )}
            {held && (
              <>
                <p>Awaiting approval · {data.buyer === held.buyer ? 'Your order' : held.buyer}</p>
                <OpenOrder o={held} open={open} />
              </>
            )}
            {s.note && <p>{s.note}</p>}
            <button
              className="subtle"
              onClick={() => {
                setTarget(target === s.id ? '' : s.id)
                setCopied(false)
              }}
            >
              {target === s.id ? 'Hide draft' : 'Review quote request'}
              <ArrowRight size={14} />
            </button>
            {target === s.id && (
              <>
                <p>{request}</p>
                <button
                  className="subtle"
                  onClick={async () => {
                    await navigator.clipboard.writeText(request)
                    setCopied(true)
                  }}
                >
                  <Copy size={14} />
                  {copied ? 'Copied' : 'Copy request'}
                </button>{' '}
                <small>Draft only · Unsent</small>
              </>
            )}
          </section>
        )
      })}
    </>
  )
}
export function PartDetail({ data, open, id }: Props) {
  const [limit, setLimit] = useState(5)
  const p = getPart(data, id)!
  const products = data.products.filter((x) => x.bom.some((b) => b.part === id))
  const warning = signal(data, p, [...products].sort((a, b) => (b.plan || 0) - (a.plan || 0))[0]?.id)
  const pass = [data.handoff?.focus, data.handoff?.priority].find((x) => x?.part === id)
  const row = products.map((x) => stats(x, p)).find(Boolean)
  const issues = active(data).filter((x) => x.part_id === id)
  const sources = new Set([p.source, ...p.lots.map((l) => l.source), ...p.suppliers.map((s) => s.source)])
  return (
    <>
      <div className="eyebrow">
        {p.category} · Rev {p.rev || '—'}
      </div>
      <h2>{p.name}</h2>
      <p className="mono">{p.id}</p>
      {warning && (
        <section className={'decisionFocus ' + warning.level}>
          <div className="eyebrow">{warning.level === 'red' ? 'Action needed' : 'Check before release'}</div>
          <h3>{warning.headline}</h3>
          <p>{warning.why}</p>
          {pass && (
            <p>
              <b>
                {pass.supplier} · {num(pass.confirmed)} confirmed
              </b>
              <br />
              {pass.posted ? num(pass.posted) + ' posted' : 'No posted receipt'} · {pass.reference}
            </p>
          )}
          {pass ? (
            <button className="primary wide" onClick={() => open({ kind: 'handoff' })}>
              Review receiving handoff <ArrowRight size={15} />
            </button>
          ) : warning.issue ? (
            <button className="primary wide" onClick={() => open(caseView(warning.issue!))}>
              {warning.next}
              <ArrowRight size={15} />
            </button>
          ) : null}
        </section>
      )}
      {row && (
        <div className="miniStats">
          {[
            ['On hand', row.on_hand],
            ['Daily usage', row.daily_demand],
            ['Days of cover', row.days_of_cover],
          ].map(([k, n]) => (
            <div key={k}>
              <small>{k}</small>
              <b>{num(Number(n))}</b>
            </div>
          ))}
        </div>
      )}
      {!!p.suppliers.length && <SupplierOptions p={p} data={data} open={open} />}
      <h3>Used in</h3>
      {products.map((prod) => (
        <div className="row pair" key={prod.id}>
          <b>{code(prod)}</b>
          <span>
            {prod.bom.find((x) => x.part === id)?.quantity} per unit · {num(prod.plan)} planned
          </span>
        </div>
      ))}
      {!!issues.length && (
        <>
          <h3>Open cases</h3>
          {issues.map((i) => (
            <Finding issue={i} open={open} key={i.id} />
          ))}
        </>
      )}
      {!!p.inbound.length && (
        <>
          <h3>Shipment observations</h3>
          {p.inbound.map((x, i) => (
            <Evidence
              key={i}
              path={x.source}
              open={open}
              data={data}
              caption={x.id + ' · ' + clean(x.status) + ' · ' + day(x.eta)}
            />
          ))}
        </>
      )}
      {!!p.orders.length && (
        <>
          <h3>Purchase orders · {p.orders.length}</h3>
          {p.orders.slice(0, limit).map((o) => (
            <OpenOrder key={orderKey(o)} o={o} open={open} />
          ))}
          {p.orders.length > limit && (
            <button className="more" onClick={() => setLimit(limit + 10)}>
              Show older orders
            </button>
          )}
        </>
      )}
      <h3>Sources</h3>
      {[...sources].map((path) => (
        <Evidence key={path} path={path} data={data} open={open} />
      ))}
    </>
  )
}
function Proof({ data, open, order }: { data: Atlas; open: Open; order: Order }) {
  return (
    <div className="proof">
      <Evidence
        data={data}
        open={open}
        path={order.source}
        caption={`Ordered · ${num(order.quantity)} · ${day(order.date)}`}
      />
      {order.confirmations.length ? (
        order.confirmations.map((x, i) => (
          <Evidence
            key={i}
            data={data}
            open={open}
            path={x.source}
            caption={`Supplier confirmation · ${num(x.quantity)} · ${day(x.date)}`}
          />
        ))
      ) : (
        <p>No matching written confirmation.</p>
      )}
      {order.receipts.length ? (
        order.receipts.map((x, i) => (
          <Evidence
            key={i}
            data={data}
            open={open}
            path={x.source}
            caption={`Received · ${num(x.quantity)} · ${day(x.date)}`}
          />
        ))
      ) : (
        <p>
          <FileCheck2 size={16} />
          No posted receipt for this order line.
        </p>
      )}
    </div>
  )
}
export function OrderDetail({ data, open, id }: Props) {
  const part = data.parts.find((p) => p.orders.some((o) => orderKey(o) === id))!
  const order = part.orders.find((o) => orderKey(o) === id)!
  return (
    <>
      <h2>PO {id}</h2>
      <p>
        {order.supplier} · {clean(order.status)}
      </p>
      <Proof data={data} open={open} order={order} />
      <button className="listing" onClick={() => open(partView(part))}>
        {part.name}
        <ChevronRight size={16} />
      </button>
      {part.inbound
        .filter((x) => x.orders.includes(order.number))
        .map((s, i) => (
          <Evidence
            key={i}
            data={data}
            open={open}
            path={s.source}
            caption={s.id + ' · ' + clean(s.status) + ' · ' + day(s.eta)}
          />
        ))}
    </>
  )
}
function Scenario({
  product,
  part,
  data,
  open,
}: {
  product: Assembly
  part: AssemblyPart
  data: Atlas
  open: Open
}) {
  const f = product.forecast!,
    row = stats(product, part)!
  const need = Math.ceil(row.daily_demand * 5 - row.on_hand)
  const inbound = part.inbound
    .filter(
      (s) =>
        s.eta &&
        s.eta >= f.details.as_of &&
        s.eta <= f.details.first_shortage_date &&
        s.status !== 'cancelled',
    )
    .sort((a, b) => a.eta!.localeCompare(b.eta!))[0]
  const matches = part.orders.filter(
    (o) => inbound?.orders.includes(o.number) && o.status !== 'cancelled' && !o.receipts.length,
  )
  const order = matches.length === 1 ? matches[0] : undefined
  const [extra, setExtra] = useState(0)
  const frame = useRef(0)
  useEffect(() => () => cancelAnimationFrame(frame.current), [])
  const simulate = () => {
    cancelAnimationFrame(frame.current)
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || window.self === window.top) {
      setExtra(need)
      return
    }
    const start = performance.now()
    const play = (ms: number) => {
      const t = Math.max(0, Math.min(1, (ms - start) / 800))
      setExtra(Math.round(extra + (need - extra) * t * t * (3 - 2 * t)))
      if (t < 1) frame.current = requestAnimationFrame(play)
    }
    frame.current = requestAnimationFrame(play)
  }
  const fraction = Math.min(
    1,
    ...f.details.parts.map((s) => (s.on_hand + (s.part === part.id ? extra : 0)) / (s.daily_demand * 5)),
  )
  const projected = Math.round((product.plan || 0) * fraction)
  return (
    <>
      <div className="decision">
        <div className="eyebrow">
          {code(product)} · {day(f.details.first_shortage_date)}
        </div>
        <h2>{num(f.shortfall)} pumps at risk</h2>
        <p>
          {num(row.on_hand)} units on hand against {num(row.daily_demand * 5)} needed across{' '}
          {data.products.filter((p) => p.bom.some((b) => b.part === part.id)).length} products this week.
        </p>
        <div className="simMeter">
          <div className="simCases" aria-hidden="true">
            {Array.from({ length: 10 }, (_, i) => (
              <span className={i < Math.round((10 * extra) / Math.max(need, 1)) ? 'supplied' : ''} key={i}>
                <Ink name="parcel" />
              </span>
            ))}
          </div>
          <label htmlFor="extra" className="row">
            <b>Additional usable units</b>
            <b>{num(extra)}</b>
          </label>
          <input
            id="extra"
            type="range"
            min="0"
            max={need}
            value={extra}
            onChange={(e) => setExtra(Number(e.target.value))}
          />
          <div className="row">
            <small>0</small>
            <button data-tour="simulate" onClick={simulate}>
              Close gap · {num(need)}
            </button>
          </div>
          <div className="row result" data-produced={projected} data-planned={product.plan}>
            Projected coverage{' '}
            <strong>
              {num(projected)} / {num(product.plan)}
            </strong>
          </div>
        </div>
        <small>
          Scenario only. Shared stock is allocated by planned demand. Quality and revision holds may reduce
          usable stock.
        </small>
      </div>
      <h3>Recommended action</h3>
      <p>
        {inbound
          ? `Verify ${inbound.id} with ${inbound.supplier}. Confirm the quantity and dock time before requesting a second shipment.`
          : `Check availability of ${num(need)} additional units with the supplier before the shortage.`}
      </p>
      {inbound && (
        <button
          className="listing"
          onClick={() => {
            const s = data.sources.find((v) => v.path === inbound.source.split('#')[0])
            if (s) open({ kind: 'source', id: String(s.id) })
          }}
        >
          <Truck size={18} />
          <span className="grow">
            {inbound.id}
            <small>
              {clean(inbound.status)} · ETA {day(inbound.eta)}
            </small>
          </span>
          <ChevronRight size={16} />
        </button>
      )}
      {order && (
        <>
          <h3>PO {orderKey(order)}</h3>
          <Proof order={order} data={data} open={open} />
        </>
      )}
    </>
  )
}
function Draft({
  issue,
  part,
  product,
  data,
}: {
  issue: Issue
  part?: AssemblyPart
  product?: Assembly
  data: Atlas
}) {
  const saved = data.drafts.find((x) => x.issue_id === issue.id)
  const first = part?.inbound
    .filter((s) => s.eta && s.eta >= (product?.forecast?.details.as_of || '') && s.status !== 'cancelled')
    .sort((a, b) => a.eta!.localeCompare(b.eta!))[0]
  const po = part?.orders.find(
    (o) =>
      o.number === issue.po_number && o.supplier_id === issue.supplier_id && o.confirmations.length === 1,
  )
  const contact =
    data.vendors.find((s) => s.id === issue.supplier_id)?.contact ||
    part?.suppliers.find((s) => s.id === issue.supplier_id)?.name ||
    first?.supplier ||
    part?.suppliers[0]?.name
  const action =
    issue.type === 'forecast_exposure' && part
      ? `Please confirm the quantity and arrival time for ${label(part)} (${part.id})${first ? ' on ' + first.id : ''}. We need to verify availability before ${day(product?.forecast?.details.first_shortage_date)}. Please include the delivery reference and any change to the original schedule.`
      : issue.type === 'po_confirmation_mismatch' && po && po.date && po.confirmations[0].date
        ? `Our order ${orderKey(po)} for ${num(po.quantity)} units of ${part?.id} shows ${day(po.date)} ${po.date.slice(0, 4)}. Your confirmation ${po.confirmations[0].id} shows ${day(po.confirmations[0].date)} ${po.confirmations[0].date.slice(0, 4)}. Can you meet the original date, or confirm the earliest partial quantity and delivery date?`
        : issue.suggested_actions[0]?.label || issue.summary
  const key = 'walter:' + issue.fingerprint
  const [text, setText] = useState(
    () =>
      localStorage.getItem(key) ??
      localStorage.getItem('lineguard:' + issue.fingerprint) ??
      (saved?.body || `Hello ${contact || 'team'},\n\n${action}\n\nThank you,\n${po?.buyer || data.buyer}`),
  )
  const [copied, setCopied] = useState(false)
  return (
    <>
      <h3>Buyer draft</h3>
      <textarea
        aria-label="Buyer draft"
        rows={7}
        value={text}
        onChange={(e) => {
          setCopied(false)
          setText(e.target.value)
          localStorage.setItem(key, e.target.value)
        }}
      />
      <div className="row draftStatus">
        <small>
          <Ink name="mail" />
          Unsent draft
        </small>
        <button
          className="subtle"
          disabled={!text}
          onClick={async () => {
            await navigator.clipboard.writeText(text)
            setCopied(true)
          }}
        >
          <Copy size={14} />
          {copied ? 'Copied' : 'Copy draft'}
        </button>
      </div>
    </>
  )
}
export function CaseDetail({ data, open, id }: Props) {
  const issue = data.issues.find((i) => i.id === Number(id))!
  const part = getPart(data, issue.part_id),
    product = data.products.find((p) => p.id === issue.product_id)
  const discrepancy =
    issue.type === 'po_confirmation_mismatch' &&
    part?.orders.find(
      (o) =>
        o.number === issue.po_number && o.supplier_id === issue.supplier_id && o.confirmations.length === 1,
    )
  const supplier = data.vendors.find((v) => v.id === issue.supplier_id)
  const scenario =
    issue.type === 'forecast_exposure' &&
    issue.status !== 'resolved' &&
    product?.forecast?.limiting_part === part?.id &&
    product &&
    part
  return (
    <>
      <div className="row">
        <div className="eyebrow">
          Case {String(issue.id).padStart(3, '0')} · {clean(issue.raised_by)}
        </div>
        <span className={'badge ' + (issue.status === 'resolved' ? 'green' : 'amber')}>
          {issue.status === 'resolved' ? 'Closed' : 'Open'}
        </span>
      </div>
      <h2>{scenario ? label(part!) + ' shortage' : title(issue)}</h2>
      {discrepancy ? (
        <div className="promiseReview">
          <p>
            PO {orderKey(discrepancy)} · {discrepancy.buyer} · {num(discrepancy.quantity)} units
          </p>
          <Proof data={data} open={open} order={discrepancy} />
          {supplier && (
            <button
              className="listing"
              data-tour="supplier"
              onClick={() => open({ kind: 'vendor', id: supplier.id })}
            >
              <span className="grow">
                {supplier.contact}
                <small>{supplier.name} · Supplier profile</small>
              </span>
              <ChevronRight size={15} />
            </button>
          )}
        </div>
      ) : scenario ? (
        <Scenario data={data} open={open} part={part!} product={product!} />
      ) : (
        <>
          <p>{issue.summary}</p>
          {issue.reason && <p>{issue.reason}</p>}
          {issue.status !== 'resolved' && issue.suggested_actions.length > 0 && (
            <div className="decision">
              <div className="eyebrow">Recommended action</div>
              {issue.suggested_actions.map((a, i) => (
                <p key={i}>{a.label}</p>
              ))}
            </div>
          )}
        </>
      )}
      {part && (
        <button className="listing" onClick={() => open(partView(part))}>
          <span className="grow">
            {part.name}
            <small>{part.id}</small>
          </span>
          <ArrowRight size={16} />
        </button>
      )}
      {issue.status !== 'resolved' &&
        (scenario ||
          data.drafts.some((d) => d.issue_id === issue.id) ||
          issue.suggested_actions.some((a) => a.type === 'email')) && (
          <Draft issue={issue} part={part} product={product} data={data} />
        )}
      <h3>Evidence</h3>
      {issue.evidence.map((e, i) => (
        <Evidence key={i} data={data} open={open} path={e.path} caption={e.locator || undefined} />
      ))}
      {scenario &&
        [product!.source, product!.bom.find((b) => b.part === part!.id)!.source].map((path) => (
          <Evidence key={path} data={data} open={open} path={path} />
        ))}
    </>
  )
}
