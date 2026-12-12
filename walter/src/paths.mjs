import { other, names, imp } from './logic.mjs'
import { quoteAt } from './quotes.mjs'
export function transition(
  data,
  events,
  mid = imp,
  { points = 10, cost = 0, hours = 0, rate = 0, monthly = 0, freight = null } = {},
) {
  const sources = data.suppliers
    .filter((x) => x.parts.some((p) => p.mid === mid))
    .map((x) => ({ s: x, p: x.parts.find((p) => p.mid === mid) }))
    .sort((a, b) => b.p.share - a.p.share)
  const [{ s, p }, next] = sources
  if (!next || !p.annual) return { s, p, blocked: 'No priced second source with planning volume.' }
  const { s: r, p: b } = next
  const share = Math.min(points / 100, p.share - 0.2, Math.max(0, p.share - p.qty / p.annual))
  const units = Math.floor(share * p.annual + 0.000001)
  const port = Object.keys(s.ports).find((k) => r.ports[k])
  const flags = events.filter(
    (e) =>
      e.payload.supplier === r.id &&
      e.payload.mid === mid &&
      e.payload.type === 'resolve' &&
      e.payload.cause === 'Supplier' &&
      events.findLast((x) => x.payload.topic === e.payload.topic) === e,
  ).length
  const quote = b.quoteReview
  const priceAtShare = quoteAt(quote, b.share + share)
  const blocked = quote?.held
    ? quote.reason
    : s.qualification !== 'qualified' ||
        r.qualification !== 'qualified' ||
        p.currency !== b.currency ||
        b.samples.n < 5
      ? 'Written qualification, compatible currencies and delivery history required.'
      : p.basis !== b.basis && freight == null
        ? 'Delivery terms differ. Enter the net freight and duty adjustment first.'
        : !units
          ? 'Open orders leave no transferable volume.'
          : null
  const oneOff = cost + hours * rate
  const ongoing = monthly * 12 * rate
  const gross = (p.price - b.price - (freight || 0)) * units
  const net = blocked ? null : gross + ongoing - oneOff
  const risk = blocked ? 'Blocked' : port || flags || b.samples.rate < 0.8 ? 'High' : 'Moderate'
  const lead = p.rateDays - b.rateDays
  const reason =
    blocked ||
    (port
      ? 'Both sources use ' + (port === 'CNYTN' ? 'Yantian' : port) + '. A switch cannot eliminate this risk.'
      : flags
        ? 'Check the supplier-attributed cases first.'
        : b.samples.rate < 0.8
          ? 'Historical delivery for this part is below 80%.'
          : 'Available capacity has not been verified.')
  return {
    s,
    p,
    r,
    b,
    mid,
    share,
    units,
    quote,
    priceAtShare,
    blocked,
    reason,
    port,
    flags,
    risk,
    lead,
    oneOff,
    ongoing,
    gross,
    net,
  }
}
