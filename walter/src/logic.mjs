export const fmt = (n) => Math.round(n).toLocaleString('en-US')
export const pct = (n, d = 1) => (n == null ? '—' : (100 * n).toFixed(d) + '%')
export const names = {
  'SUP-0010': 'Hwaseong',
  'SUP-0011': 'Boise Semi',
  'SUP-0018': 'Pune Diecast',
  'SUP-0019': 'Dongguan',
  'SUP-0028': 'Karton Nowak',
  'SUP-0029': 'ProRotor',
}
export const partNames = {
  '001': 'MCB-48 board',
  '002': 'MCB-12 board',
  '003': 'Impeller',
  '004': 'Rotor assembly',
  '005': 'Pump housing',
  '006': 'Mounting bracket',
  '007': 'HV pump housing',
  '008': 'Type label',
  '009': 'Shipping carton',
  '010': 'Installation leaflet',
  '011': 'HV warning labels',
}
export const partName = (id) => partNames[id.slice(-3)] || id
export const imp = 'CMP-ECP-003'
export const dong = 'SUP-0019'
export const pr = 'SUP-0029'
export const fmtDate = (date, yr = false) =>
  date
    ? new Date(date.slice(0, 10) + 'T12:00:00Z').toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        ...(yr ? { year: '2-digit' } : {}),
      })
    : '—'
export const fmtTime = (date) =>
  date
    ? new Date(date).toLocaleTimeString('en-GB', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' })
    : '—'
export const money = (ccy, n) =>
  ccy + ' ' + n.toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2 })
export const short = (n) =>
  Math.abs(n) >= 1e6 ? (n / 1e6).toFixed(2) + 'm' : Math.abs(n) >= 1e4 ? (n / 1e3).toFixed(1) + 'k' : fmt(n)
export function twin(data, disrupt, shifts) {
  const suppliers = data.suppliers.filter((s) => (disrupt === 'yantian' ? s.ports.CNYTN : s.id === disrupt))
  const affected = new Set(suppliers.map((s) => s.id))
  const parts = [...new Set(suppliers.flatMap((s) => s.parts.map((p) => p.mid)))]
    .map((mid) => {
      const assigned = data.suppliers.filter((s) => s.parts.some((p) => p.mid === mid))
      const part = assigned[0].parts.find((p) => p.mid === mid)
      const all = assigned.every((s) => affected.has(s.id))
      const atRisk = assigned.reduce(
        (n, s) => n + (affected.has(s.id) ? s.parts.find((p) => p.mid === mid).share : 0),
        0,
      )
      const deficitPerDay = part.daily * atRisk
      const days = deficitPerDay ? part.stock / deficitPerDay : Infinity
      return {
        ...part,
        all,
        atRisk,
        days,
        shortage: Math.max(0, Math.round(deficitPerDay * shifts - part.stock)),
        assigned: assigned.map((s) => names[s.id]),
      }
    })
    .sort((a, b) => a.days - b.days)
  return {
    parts,
    suppliers,
    common: parts.filter((p) => p.all).length,
    shortages: parts.filter((p) => p.shortage > 0).length,
    shipments: suppliers.reduce((n, s) => n + (disrupt === 'yantian' ? s.ports.CNYTN : s.shipments), 0),
  }
}
export function other(suppliers, id, mid) {
  return suppliers.find((s) => s.id !== id && s.parts.some((p) => p.mid === mid))
}
export function contest(data, id, mid, choice = {}) {
  const s = data.suppliers.find((s) => s.id === id)
  const p = s.parts.find((part) => part.mid === mid)
  const rival = other(data.suppliers, id, mid)
  if (!p || !rival || !p.annual) return null
  const b = rival.parts.find((part) => part.mid === mid)
  const blocked =
    s.qualification !== 'qualified' ||
    rival.qualification !== 'qualified' ||
    p.currency !== b.currency ||
    p.price == null ||
    b.price == null ||
    p.samples.n < 5 ||
    b.samples.n < 5
  const different = p.basis !== b.basis
  const penalty = choice.penalty ?? 0.5
  const price = choice.price ?? p.price
  const rate = choice.rate ?? p.samples.rate * 100
  const exact = choice.rate == null
  const refAdj = choice.refAdj ?? 0,
    ownAdj = choice.ownAdj ?? 0
  const cost = price + ownAdj + penalty * (exact ? p.samples.delay : p.samples.lateDays * (1 - rate / 100))
  const ref = b.price + refAdj + penalty * b.samples.delay
  const original = p.price + ownAdj + penalty * p.samples.delay
  // Test a marginal tranche, not a contractual award. No already ordered unit can move.
  const quantity = Math.max(
    0,
    Math.floor(
      Math.min(0.2 * p.annual, (0.8 - p.share) * p.annual + 1e-6, (1 - p.share) * p.annual - b.qty) + 1e-6,
    ),
  )
  const goalRate = Math.max(95, Math.ceil(p.samples.rate * 100))
  const breakEven = (r) =>
    Math.floor((ref - ownAdj - penalty * p.samples.lateDays * (1 - r / 100) - 0.0000001) * 100) / 100
  const target = Math.min(p.price, breakEven(goalRate))
  const priceOnly = Math.min(p.price, breakEven(p.samples.rate * 100))
  const gap = cost - ref
  const wins =
    gap < -0.0000001 &&
    !blocked &&
    quantity > 0 &&
    price >= 0.01 &&
    rate >= 0 &&
    rate <= 100 &&
    (!different || choice.landed === true)
  return {
    s,
    p,
    b,
    rival,
    penalty,
    blocked,
    different,
    ownAdj,
    refAdj,
    landed: choice.landed === true,
    rate,
    price,
    cost,
    ref,
    gap,
    quantity,
    wins,
    original,
    target,
    goalRate,
    priceOnly,
    priceCap: breakEven(rate),
    baseWins: original < ref && !blocked && quantity > 0,
    improved: wins && cost < original - 0.000001,
    step: p.annual ? quantity / p.annual : 0,
    potential: quantity * target,
    revenue: wins ? quantity * price : 0,
    saving: (ref - cost) * quantity,
    residual: Math.round(p.share * p.annual + (wins ? quantity : 0) - p.qty),
  }
}
export function packet(d, c, now, ticket) {
  if (!c || c.blocked || !c.wins) throw Error('No eligible scenario')
  const { s, p, quantity, rate, price } = c
  const trial = Math.ceil((rate / 100) * 20 - 1e-8)
  const releaseChecks = [
    'Written price, lead time and capacity at two annual shares',
    'Confirm the drawing revision and PP-07 release',
    'Validate delivered costs, duty, freight, delivery terms and lateness cost',
    'Check alternate routes and plant delivery slots',
    'Procurement approval by Dr. Maren Vogt',
  ]
  return {
    id: ticket,
    created: now,
    kind: 'Internal conditional sourcing review • no commitment',
    snapshot: d.id,
    manifest: d.root,
    supplier: s.name,
    supplier_id: s.id,
    material: p.mid,
    annual_plan: p.annual,
    preserved_open_units: p.qty,
    prior_share: p.share,
    scenario_share: +(p.share + c.step).toFixed(4),
    incremental_units: quantity,
    new_units_after_open: c.residual,
    price,
    currency: p.currency,
    modeled_incremental_sales: +c.revenue.toFixed(2),
    delivery_goal_pct: +rate.toFixed(3),
    assumption: {
      cost_per_unit_day: c.penalty,
      own_adjustment: c.ownAdj,
      comparison_adjustment: c.refAdj,
      landed_cost_reviewed: c.landed,
      modeled_edge_over_other_source: +c.saving.toFixed(2),
      cost_per_unit: +c.cost.toFixed(5),
      comparison_per_unit: +c.ref.toFixed(5),
      delivery_terms_differ: c.different,
      reference_order: p.po,
      prior_line_count: p.samples.n,
    },
    gates: releaseChecks,
    trial: {
      lines: 20,
      required: trial,
      baseline_snapshot: d.id,
      minimum_days: 56,
      rule: 'First 20 new PO lines for this part ordered after the trial starts. Compare complete, reconciled receipts to the first archived promises over at least eight weeks. Buyer verifies exceptions.',
    },
    request: `Please quote ${partName(p.mid)} (${p.mid}) at ${pct(p.share, 0)} and ${pct(p.share + c.step, 0)} of our ${fmt(p.annual)}-unit 2027 planning volume. Please confirm whether you can offer ${money(p.currency, price)} per unit and meet at least ${trial} of the next 20 original delivery promises. Provide written weekly capacity, applicable drawing revision, delivery terms and an independent fallback route. This is a request for information only. Any change requires written approval.`,
  }
}
export async function hash(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map((n) => n.toString(16).padStart(2, '0')).join('')
}
export async function seal(entries, payload) {
  const parent = entries.at(-1)?.hash || '0'.repeat(64)
  return { payload, parent, hash: await hash(JSON.stringify({ parent, payload })) }
}
export async function verify(entries) {
  let parent = '0'.repeat(64)
  for (const entry of entries) {
    if (entry.parent !== parent || (await hash(JSON.stringify({ parent, payload: entry.payload }))) !== entry.hash)
      return false
    parent = entry.hash
  }
  return true
}
