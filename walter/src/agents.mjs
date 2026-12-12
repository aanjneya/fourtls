import { fmt, fmtDate, partName, names, money } from './logic.mjs'
import { askForTerms } from './quotes.mjs'
export function processPart({ suppliers, cases, mid, manifest, snapshot }, emit = () => {}) {
  const sellers = suppliers.filter((s) => s.parts.some((p) => p.mid === mid))
  const p = sellers[0].parts.find((p) => p.mid === mid)
  const open = sellers.flatMap((s) => s.open.filter((o) => o.mid === mid))
  const items = cases.filter((x) => x.lines[0].mid === mid)
  const revisions = items.filter((c) => c.kind === 'schedule').flatMap((c) => c.lines)
  const receipts = items.filter((c) => c.kind === 'receipt')
  const review = items.filter((c) => c.kind === 'contract')
  const approval = items.filter((c) => c.kind === 'approval')
  const history = [],
    actions = []
  const step = (title, line, detail, refs, minutes) => {
    const task = { title, line, detail, refs, minutes }
    history.push(task)
    emit(task)
  }
  const impact = revisions.reduce((n, r) => n + r.qty, 0)
  const refs = (rows) => rows.map((r) => r.po + ' / ' + r.line)
  step(
    'Orders',
    impact ? fmt(impact) + ' units rescheduled' : fmt(open.length) + ' open order lines',
    revisions.length
      ? revisions
          .map(
            (r) =>
              'PO ' +
              r.po +
              ' · Acme ' +
              r.line +
              (r.vendor ? ' / supplier ' + r.vendor : '') +
              ' · ' +
              fmtDate(r.old, true) +
              ' → ' +
              fmtDate(r.new, true),
          )
          .join('\n')
      : receipts.length + ' quantity differences require reconciliation.',
    refs(revisions.length ? revisions : open),
    5,
  )
  const totals = {}
  for (const c of review) {
    const l = c.lines[0]
    if (l.delta == null) continue
    const signed = l.notice ? l.delta : -l.delta
    if (signed > 0) totals[l.currency] = (totals[l.currency] || 0) + Math.round(signed * l.qty * 100)
  }
  const exposure = Object.entries(totals)
    .map(([ccy, value]) => ccy + ' ' + fmt(value / 100))
    .join(' + ')
  const notices = review.filter((c) => c.lines[0].notice)
  step(
    'Contracts',
    review.length
      ? review.length + ' prices flagged'
      : approval.length
        ? approval.length + ' releases pending'
        : 'No matching price flags',
    review.length
      ? review
          .map(
            ({ lines: [l] }) =>
              'PO ' +
              l.po +
              ' · ' +
              money(l.currency, l.price) +
              ' vs ' +
              money(l.referenceCurrency, l.benchmark) +
              (l.notice ? ' requested' : ' in annex'),
          )
          .join('\n')
      : 'Only checked documents with a verified digest count. Missing terms require manual review.',
    review.map((c) => c.source),
    review.length ? 10 : 3,
  )
  const details = sellers.map((s) => s.parts.find((x) => x.mid === mid))
  const quote = details.find((p) => p.quoteReview)?.quoteReview
  const evidence = details.find((p) => p.evidence)?.evidence
  if (quote?.held) {
    history[1].line =
      (review.length ? review.length + ' flagged · ' : '') +
      (quote.reviewed ? 'Rev ' + quote.quoted + ' → ' + quote.required : 'Recheck quote')
    history[1].detail = quote.reason + '\n' + history[1].detail
    history[1].refs.push(quote.path, quote.change)
  }
  if (evidence) {
    history[0].line = evidence.title
    history[0].detail = evidence.detail + '\n' + history[0].detail
    history[0].refs.push(evidence.source)
  }
  const shared = sellers.length > 1 && sellers.every((s) => s.ports.CNYTN)
  const coverage = p.stock / p.daily
  step(
    'Continuity',
    shared
      ? 'Both routes use Yantian'
      : coverage < 7
        ? coverage.toFixed(1) + ' days of book stock'
        : sellers.length === 1
          ? 'Only one listed source'
          : 'Verify backup capacity',
    fmt(p.stock) +
      ' in book inventory ÷ ' +
      fmt(p.daily) +
      ' used per day. ' +
      (shared ? 'Get a confirmed independent route.' : 'Verify usable stock and incoming shipments.'),
    sellers.map((x) => names[x.id]),
    4,
  )
  const order = items.find((c) => c.kind === 'schedule') || approval[0] || review[0] || receipts[0]
  if (order)
    actions.push({
      supplier: order.supplier,
      topic: order.id,
      text: order.draft,
      title: order.title,
      owner: order.owner,
    })
  const sorted = [...sellers].sort((a, b) => (a.id === order?.supplier ? -1 : 1))
  for (const s of sorted) {
    const r = s.open.find((l) => l.mid === mid)
    const shipment = s.transit.find((t) => r && t.po_numbers.includes(r.po) && t.material_ids.includes(mid))
    const common = 'Hi ' + s.person + ', '
    if (r && !revisions.some((x) => x.po === r.po))
      actions.push({
        supplier: s.id,
        topic: r.po + '-' + r.line,
        title: 'Check dispatch',
        text:
          common +
          'has PO ' +
          r.po +
          ' (Acme line ' +
          r.line +
          ', ' +
          mid +
          ') shipped? ' +
          (shipment ? 'We have reference ' + shipment.reference + '. ' : '') +
          'Please confirm actual quantity, dispatch date, carrier reference and dock ETA, or the earliest available slot.',
      })
    const material = s.parts.find((x) => x.mid === mid)
    if (material.quoteReview?.held) {
      actions.push({
        supplier: s.id,
        topic: 'quote-' + mid,
        title: 'Request corrected terms',
        text: askForTerms(s, material),
      })
      continue
    }
    actions.push({
      supplier: s.id,
      topic: 'quote-' + mid,
      title: 'Request a quote',
      text:
        common +
        'could you quote ' +
        partName(mid) +
        ' (' +
        mid +
        ') for delivery to Hamburg? Please include currency, unit price, freight basis, lead time, spare capacity, revision and expiry. This is a request for information only.',
    })
  }
  step(
    'Follow-up',
    actions.length + ' drafts prepared',
    actions.map((a) => names[a.supplier] + ' · ' + a.title).join('\n'),
    actions.map((a) => a.topic),
    3 * actions.length,
  )
  return {
    mid,
    manifest,
    quote,
    evidence,
    snapshot,
    history,
    actions,
    exposure,
    totals,
    description: notices.length ? 'Price increase at stake' : 'Price gap for review',
    manual: history.reduce((a, x) => a + x.minutes, 0),
  }
}
