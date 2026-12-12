import type { NegotiationCase as Case, Atlas } from '../../../API_CONTRACT'
import { day, num } from '../data'

export type { Case }
export const days = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000)
export const plus = (from: string, n: number) =>
  new Date(Date.parse(from) + n * 86400000).toISOString().slice(0, 10)
export const partName = (s: string) => s.split(' (')[0].replace(' with Cooling Jacket', '')
export const money = (cents: number) =>
  (cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export function context(c: Case, data: Atlas) {
  const vendor = (id: string) => data.vendors.find((v) => v.id === id)!
  const short = (id: string) =>
    vendor(id)
      ?.name.replace('Guangzhou ', '')
      .replace(' Precision Housings', '')
      .replace(' Electronics', '') || id
  const head = data.employees.find((e) => e.role === 'Head of Procurement')?.name ?? 'Head of Procurement'
  const buyer = (id: string) =>
    data.parts.flatMap((p) => p.orders).find((o) => o.supplier_id === id)?.buyer || 'Procurement'
  const owner = buyer(c.supplier),
    otherOwner = buyer(c.alternate)
  const focus = c.components.find((p) => p.id === c.focus)!
  const primary = short(c.supplier),
    other = short(c.alternate)
  const matched = c.exposure.filter((x) => x.confirmation)
  const delta = matched.reduce((n, r) => n + r.difference, 0)
  const total = c.exposure.reduce((n, r) => n + r.difference, 0)
  const prior = c.prior.filter(
    (x) => c.change?.useUp && x.revision === c.change.previous && x.placed < c.change.from,
  )
  const usable = prior.reduce((n, r) => n + r.quantity, 0)
  const one = c.components.filter((p) => !p.alternatives.length)
  const conditional = c.components.filter(
    (p) => p.alternatives.length && !p.alternatives.some((v) => v.status === 'qualified'),
  )
  const routes = c.routes
  const shared =
    routes.length &&
    new Set(routes.map((s) => s.supplier)).size === 2 &&
    routes.every((s) => s.origin && s.origin === routes[0].origin)
      ? routes[0].origin
      : null
  const port = shared ? data.locations.find((p) => p.id === shared)?.name.split(' (')[0] || shared : ''
  const mismatch = /aluminium/i.test(c.drivers) && /PPS GF40/.test(focus.name)
  const own = 100 - c.originalShare
  const target = Math.min(100 - c.floor, Math.max(c.floor, c.originalShare + 20))
  const reviewDays = days(c.issued, c.respond)
  const lastDay = Math.max(
    reviewDays + 1,
    c.renewal ? days(c.issued, c.renewal.expires) + 1 : days(c.issued, c.effective),
  )
  return {
    vendor,
    short,
    head,
    buyer,
    owner,
    otherOwner,
    focus,
    primary,
    other,
    matched,
    delta,
    total,
    usable,
    one,
    conditional,
    shared,
    port,
    mismatch,
    own,
    target,
    reviewDays,
    lastDay,
  }
}
export type Evidence = ReturnType<typeof context>
export type Inputs = {
  primary: number
  alternate: number
  offset: number
  closed: boolean
  reply: string
  sample: boolean
}
export function initial(e: Evidence): Inputs {
  return { primary: e.own, alternate: e.target, offset: 0, closed: false, reply: '', sample: false }
}
export function allocate(c: Case, i: Inputs) {
  const pct = i.primary + i.alternate
  const units = (p: number) => Math.round((c.volume * p) / 100)
  const quantity = units(i.alternate)
  const first = pct === 100 ? c.volume - quantity : units(i.primary)
  const gap = first + quantity - c.volume
  const valid = pct === 100 && Math.min(i.primary, i.alternate) >= c.floor
  return { pct, quantity, first, gap, valid, extra: quantity - units(c.originalShare) }
}

// Candidate facts only. A pasted sentence cannot release a part, certify a route or make an award.
export function readReply(c: Case, e: Evidence, i: Inputs) {
  const { quantity } = allocate(c, i)
  const text = i.reply.replace(/\s+/g, ' ').trim()
  const soft =
    /\b(try|trying|hope|subject to|might|maybe|cannot|can.t|unable|pending|possible|possibly|could|plan to|expect|estimate|up to|no|not|without|won.t|unconfirmed|tentative|approximately)\b|\?/i.test(
      text,
    )
  const caps = [...text.matchAll(/\b(\d{1,3}(?:,\d{3})+|\d+)\s*(?:pieces|units|pcs|impellers)\b/gi)]
  const revs = [...text.matchAll(/\brev(?:ision)?\.?\s*[:=]?\s*([A-Z])\b/gi)]
  const ports = [...text.matchAll(/\b(?:via|port\s*[:=]|FOB)\s+([A-Za-z-]{3,})\b/gi)]
  const amount =
    !soft &&
    caps.length === 1 &&
    /\b(annual|annually|per year)\b/i.test(text) &&
    text.includes(String(c.year))
      ? Number(caps[0][1].replaceAll(',', ''))
      : 0
  const revision = !soft && revs.length === 1 ? revs[0][1].toUpperCase() : ''
  const candidate = !soft && ports.length === 1 ? ports[0][1] : ''
  const independent =
    !!candidate &&
    !!e.shared &&
    ![e.port, e.shared, 'Shenzhen', 'TBD', 'another', 'different', 'other', 'the', 'alternate'].some(
      (s) => s.toLowerCase() === candidate.toLowerCase(),
    )
  const tests = [
    {
      label: 'Drawing',
      ok: !!c.change && revision === c.change.revision,
      detail: revision ? 'Rev ' + revision : 'Unconfirmed',
      ask: c.change
        ? 'Can you confirm revision ' +
          c.change.revision +
          ' in writing for new ' +
          c.focus +
          ' orders from ' +
          day(c.change.from) +
          '?'
        : 'Which released drawing applies to new orders for ' + c.focus + '?',
    },
    {
      label: 'Annual capacity',
      ok: amount >= quantity && amount > 0,
      detail: amount ? num(amount) + ' units' : 'Unconfirmed',
      ask:
        'Can you commit to ' +
        num(quantity) +
        ' units of ' +
        c.focus +
        ' for ' +
        c.year +
        ' in writing, including existing orders?',
    },
    {
      label: 'Origin',
      ok: independent,
      detail: candidate || 'Unconfirmed',
      ask: e.port
        ? 'Which departure port can you commit to if ' + e.port + ' becomes unavailable?'
        : 'Which departure port and routing can you confirm in writing?',
    },
  ]
  const next =
    tests.find((t) => !t.ok)?.ask ||
    'What is your delivered cost to Hamburg, including freight, duty and lead time?'
  return { soft, tests, next }
}

export function timeline(c: Case, i: Inputs) {
  const date = plus(c.issued, i.offset)
  const expired = c.renewal && date > c.renewal.expires
  const missed = c.renewal && date > c.renewal.deadline
  const left = days(date, c.respond)
  return { date, expired, missed, left }
}

export function drafts(c: Case, e: Evidence, i: Inputs) {
  const { valid, quantity } = allocate(c, i)
  const { missed, expired, left } = timeline(c, i)
  const tiers = Array.from(
    new Set([
      c.floor,
      c.originalShare,
      100 - c.originalShare,
      100 - c.floor,
      ...(valid ? [i.primary, i.alternate] : []),
    ]),
  ).sort((a, b) => a - b)
  const questions =
    'Please provide non-binding ' +
    c.year +
    ' quotes for ' +
    c.focus +
    ' at ' +
    tiers.map((t) => t + '%').join(', ') +
    ' of ' +
    num(c.volume) +
    ' annual units. Include freight, duties, delivery terms to Hamburg, capacity and lead time. No volume is awarded by this request.'
  const before =
    left < 0
      ? 'Our response window has passed. Please reconfirm the status of our production slots and the terms you can hold.'
      : 'Please protect existing prices and production slots on all confirmed orders, and confirm this in writing by ' +
        day(c.respond) +
        '.'
  const primary = {
    title: e.primary,
    owner: e.owner,
    recipient: e.vendor(c.supplier)?.name,
    body:
      before +
      ' We are reviewing your ' +
      c.increase +
      '% request effective ' +
      day(c.effective) +
      '. ' +
      (e.mismatch
        ? 'Please separate the energy and material costs behind the ' +
          c.currency +
          ' ' +
          (e.focus.requested - e.focus.current).toFixed(2) +
          ' change for the PPS GF40 impeller.'
        : 'Please break out the material and energy costs for each part.') +
      '\n\n' +
      questions,
  }
  const alternate = {
    title: e.other,
    owner: e.otherOwner,
    recipient: e.vendor(c.alternate)?.name,
    body:
      readReply(c, e, i).next +
      '\n\n' +
      questions +
      ' ' +
      (valid
        ? 'For the ' +
          i.alternate +
          '% scenario, please document capacity for ' +
          num(quantity) +
          ' units including open orders. '
        : '') +
      (c.change ? 'Confirm drawing ' + c.change.revision + ' for new orders. ' : '') +
      (e.port ? 'Identify a route independent of ' + e.port + '.' : 'Confirm the dispatch port.'),
  }
  const letters = [primary, alternate]
  const r = c.renewal
  if (r)
    letters.push({
      title: e.short(r.supplier),
      owner: e.buyer(r.supplier),
      recipient: e.vendor(r.supplier)?.name,
      body:
        (missed
          ? 'Please confirm whether a renewal was signed by ' +
            day(r.deadline) +
            '. If none was signed, please propose a written extension and confirm available capacity.'
          : 'Please propose a short written extension preserving our existing prices, ' +
            r.current +
            ' terms and reserved capacity. We need a signed amendment by ' +
            day(r.deadline) +
            '.') +
        '\n\nThis covers ' +
        r.parts.join(' and ') +
        '. ' +
        (expired
          ? 'Please confirm current list prices and availability for deliveries after ' +
            day(r.expires) +
            '. '
          : '') +
        'Our request is subject to internal approval.',
    })
  return letters
}
