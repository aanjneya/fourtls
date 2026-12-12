import { contest, dong, imp, fmt, money, fmtDate, partName } from './logic.mjs'

// A status quo is available. A price ceiling from an unverified extra slot is not.
export function position(
  data,
  { id = dong, mid = imp, outage = false, simulate = false, floor = 5.65, weight = 0.5 } = {},
) {
  const c = contest(data, id, mid)
  const base = { c, offers: [], price: null, floor, weight, ceiling: null }
  if (!c || c.blocked || c.different || !c.quantity) return { ...base, state: 'blocked' }
  if (outage && c.s.ports.CNYTN && c.rival.ports.CNYTN) return { ...base, state: 'outage' }
  if (!simulate) return { ...base, state: 'evidence' }
  const delay = (rate) => c.penalty * c.p.samples.lateDays * (1 - rate / 100)
  const ceiling = c.ref - delay(95)
  // Strictly positive utility at a cent grid. The floor is hypothetical.
  let price = null,
    best = -Infinity
  for (let n = Math.floor(floor * 100 + 1e-8) + 1; n / 100 < ceiling - 1e-8; n++) {
    const p = n / 100
    const score = weight * Math.log(ceiling - p) + (1 - weight) * Math.log(p - floor)
    if (score > best) {
      price = p
      best = score
    }
  }
  if (price === null) return { ...base, ceiling, state: 'noDeal' }
  const cost = price + delay(95)
  const options = [90, 95, 100]
    .map((rate) => {
      const unit = Math.round((cost - delay(rate)) * 100) / 100
      return { rate, price: unit, cost: unit + delay(rate), lines: rate / 5 }
    })
    .filter((o) => o.price > floor + 1e-8 && o.cost < c.ref - 1e-8)
  return { ...base, state: 'model', price, ceiling, offers: options, edge: ceiling - price, gain: price - floor }
}
export const priorityLines = (s) =>
  s.revisions
    .filter((r) => r.mid === imp && r.days > 0)
    .sort((a, b) => a.requested.localeCompare(b.requested))
    .slice(0, 2)
export function requestPriority(s) {
  const lines = priorityLines(s)
  if (!lines.length) return ''
  return (
    'Thank you for offering a planning review. Could you check these ' +
    partName(imp).toLowerCase() +
    ' lines for priority?\n' +
    lines
      .map(
        (r) =>
          'PO ' +
          r.po +
          (r.vendor ? ', supplier item ' + r.vendor : '') +
          ', Acme line ' +
          r.line +
          ' · ' +
          fmt(r.qty) +
          ' units · revised to ' +
          fmtDate(r.new, true),
      )
      .join('\n') +
    '\nWhich quantities can ship earlier? Please confirm the earliest feasible dates, allocation and any impact on other orders in writing. If neither can move, please say so. No booking or order change is authorized.'
  )
}
export function draftOptions(model) {
  if (!model.offers.length) return ''
  const { c } = model
  return (
    'Could we test ' +
    partName(c.p.mid).toLowerCase() +
    ' delivery over at least eight weeks? Acme proposes weekly forecast updates and a response within two working days.\n' +
    model.offers
      .map(
        (o) =>
          money(c.p.currency, o.price) +
          ' per unit · ' +
          o.lines +
          ' of the next 20 original delivery promises met.',
      )
      .join('\n') +
    '\nWhich option is feasible, or what would you change? Please specify the forecast visibility you need and the available capacity in writing. This is exploratory. Existing orders remain unchanged.'
  )
}
