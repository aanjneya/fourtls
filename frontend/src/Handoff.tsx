import { Ink } from './cinema/Ink'
import { useState } from 'react'
import { ArrowRight, ChevronRight, Download, FileCheck2, Radar } from 'lucide-react'
import type { DockPass, Handoff } from '../../API_CONTRACT'
import { clean, day, filename, num, type Atlas, type Open } from './data'
import { Evidence } from './Workspace'

export function Mark() {
  return (
    <svg viewBox="0 0 42 36" width="38" height="33" fill="currentColor" aria-hidden="true">
      <path d="M1 6a2 2 0 0 1 2-2h6l6 19 5-15a5 5 0 0 1 5-4h3l-9 26a4 4 0 0 1-4 3h-4z" />
      <path d="M22 25l4-12 3 10 5-17a3 3 0 0 1 3-2h5l-9 26a4 4 0 0 1-4 3h-4z" />
    </svg>
  )
}

function passes(h: Handoff): DockPass[] {
  return h.priority ? [h.priority, h.focus] : [h.focus]
}

export function exportPacket(h: Handoff) {
  // Plain text prints cleanly at the dock and cannot run markup from supplier documents.
  const text = [
    'WALTER   /   INBOUND HANDOFF     •     ' + h.as_of,
    'For receiving review   |   Never post from a supplier promise.',
    ...passes(h).flatMap((p, i) => [
      '',
      '──────────────────────────────────────────────────────────',
      '0' + (i + 1) + '    ' + p.name + '    /    ' + p.part,
      'Shipment ' + p.shipment + '    /    ' + p.reference,
      p.supplier + (p.alias ? '    /    Supplier part ' + p.alias : ''),
      'PO ' + p.order + '    /    Item ' + p.line + '    /    Buyer ' + p.owner,
      'Supplier confirmation ' + p.confirmation + '    /    ' + num(p.confirmed) + ' ordered and confirmed',
      'Posted receipts ' + num(p.posted) + '    /    Outstanding ' + num(p.remaining),
      ...p.observations.map(
        (o) => filename(o.source) + '    ' + clean(o.status) + (o.note ? '    ' + o.note : ''),
      ),
      p.slot ? 'Truck slot ' + p.slot : 'Estimated arrival ' + (p.eta || 'to verify'),
      'Weekly need ' +
        num(p.need) +
        '    /    Book stock ' +
        num(p.stock) +
        (p.gap ? '    /    Gap ' + num(p.gap) + ' by ' + p.due : ''),
      p.action,
      ...(p === h.focus
        ? h.intake.checks.map((check) => '[ ] ' + clean(check))
        : ['[ ] Validate delivery note, count and quality release']),
      'Physical count __________  Usable __________  Receipt ID __________',
      'Inspector ____________________   Time ________________',
      'Evidence   ' + p.evidence.map(filename).join('   /   '),
    ]),
  ].join('\n')
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'Walter-receiving-' + h.as_of + '.txt'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

const reviewed = (h: Handoff) => localStorage.getItem('walter.reviewed') === JSON.stringify(h)
export function Brief({ data, open }: { data: Atlas; open: Open }) {
  const h = data.handoff
  if (!h) return null
  const p = h.priority
  const seen = reviewed(h)
  return (
    <section className="daily panel">
      <div className="agentOrb">
        <Mark />
      </div>
      <div className="grow">
        <div className="eyebrow">
          {seen ? 'Walter is monitoring receipts' : 'Walter’s brief'} · {passes(h).length}{' '}
          {p ? 'deliveries' : 'delivery'} matched
        </div>
        <h3>
          {p
            ? p.posted
              ? 'Check accepted stock before buying more.'
              : 'Verify the incoming ' +
                (p.name.toLowerCase().includes('carton') ? 'cartons' : 'delivery') +
                ' before buying more.'
            : 'Receiving has a match for ' + h.focus.reference + '.'}
        </h3>
        <p>
          {p
            ? num(p.gap) +
              ' more needed by ' +
              day(p.due) +
              '. ' +
              p.supplier +
              ' confirmed ' +
              num(p.confirmed) +
              '. ' +
              (p.posted ? num(p.posted) + ' posted so far.' : 'No receipt posted yet.')
            : h.focus.action}
        </p>
      </div>
      <button className="primary" onClick={() => open({ kind: 'handoff' })}>
        {seen ? 'View handoff' : 'Review handoff'} <ArrowRight size={15} />
      </button>
    </section>
  )
}

export function Receiving({ data, open }: { data: Atlas; open: Open }) {
  const h = data.handoff
  const [, redraw] = useState(false)
  if (!h) return <p>Records changed. Rechecking the receiving plan.</p>
  const seen = reviewed(h)
  return (
    <>
      <div className="eyebrow">
        <Radar size={15} /> Watching receipts · {day(h.as_of)} stock
      </div>
      <h2>{h.priority ? 'Check the delivery before buying more' : 'Verify the pickup with receiving'}</h2>
      <div className="receivingGraphic">
        {passes(h).map((p) => (
          <button
            key={p.shipment}
            className="dockFlow"
            onClick={() => open({ kind: 'order', id: p.order + '/' + p.line })}
          >
            <span>
              <Ink name={p.mode === 'sea' ? 'sea' : 'parcel'} />
              <b>{p.reference}</b>
            </span>
            <i />
            <span>
              <Ink name="sheet" />
              <b>
                {p.order} / {p.line}
              </b>
            </span>
            <i />
            <span>
              <Ink name={p.remaining ? 'clock' : 'check'} />
              <b>{p.posted ? num(p.posted) + ' posted' : 'Awaiting count'}</b>
            </span>
          </button>
        ))}
      </div>
      <p>Receipts update the order balance. A new stock count updates coverage.</p>
      <button
        className="primary wide"
        onClick={() => {
          localStorage.setItem('walter.reviewed', JSON.stringify(h))
          redraw(true)
          exportPacket(h)
        }}
      >
        {seen ? <Download size={16} /> : <FileCheck2 size={16} />}
        {seen ? 'Download handoff again' : 'Mark reviewed & download handoff'}
      </button>
      <small>{seen ? 'Reviewed locally. ' : ''}No orders placed or messages sent.</small>
      {passes(h).map((p, i) => (
        <section className="dockReview" key={p.shipment}>
          <div className="eyebrow">
            0{i + 1} · {p.slot ? 'Pickup ' + p.slot.slice(-5) : 'ETA ' + day(p.eta)} · {p.reference}
          </div>
          <h3>{p.name}</h3>
          <p>
            {p.supplier} · {p.part} {p.alias && ' / ' + p.alias}
          </p>
          <p>
            <b>{p.action}</b>
          </p>
          <button className="listing" onClick={() => open({ kind: 'order', id: p.order + '/' + p.line })}>
            <span className="grow">
              PO {p.order} / {p.line}
              <small>
                {p.owner} · {num(p.confirmed)} confirmed
              </small>
            </span>
            {num(p.posted)} posted <ChevronRight size={15} />
          </button>
          {p === h.focus && (
            <ul>
              {h.intake.checks.map((c) => (
                <li key={c}>{clean(c)}</li>
              ))}
            </ul>
          )}
          <details>
            <summary>View {p.evidence.length} source files</summary>
            {p.evidence.map((path) => (
              <Evidence key={path} path={path} open={open} data={data} />
            ))}
          </details>
        </section>
      ))}
      <details className="intake">
        <summary>
          {h.intake.author} · {h.intake.role}
        </summary>
        <p>{h.intake.text}</p>
        <small>
          {h.intake.source} · {h.intake.engine}
        </small>
      </details>
    </>
  )
}
