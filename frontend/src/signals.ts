import { active, day, num, stats, title, type Atlas, type AssemblyPart, type Issue } from './data'

export type Signal = {
  level: 'red' | 'amber'
  short: string
  headline: string
  why: string
  next: string
  issue?: Issue
}

// Shared inventory is tested once against all planned products, including packaging.
export function signal(data: Atlas, p: AssemblyPart, selected?: string): Signal | undefined {
  const cases = active(data).filter((i) => i.part_id === p.id)
  const find = (type: string) => cases.find((i) => i.type === type)
  const products = data.products.filter((x) => x.bom.some((line) => line.part === p.id))
  const row = products.map((x) => stats(x, p)).find(Boolean)
  const need = products.reduce(
    (sum, x) =>
      sum +
      (x.plan || 0) * x.bom.filter((line) => line.part === p.id).reduce((n, line) => n + line.quantity, 0),
    0,
  )
  const forecast =
    cases.find((i) => i.type === 'forecast_exposure' && i.product_id === selected) ||
    find('forecast_exposure')
  if (row && row.on_hand < need) {
    const gap = num(need - row.on_hand)
    const due = products.find((x) => x.forecast?.limiting_part === p.id)?.forecast?.details
      .first_shortage_date
    return {
      level: 'red',
      short: gap + ' short' + (due ? ' · ' + day(due) : ''),
      headline: gap + ' more needed' + (due ? ' by ' + day(due) : ' this week'),
      why:
        num(row.on_hand) +
        ' on hand for ' +
        num(need) +
        ' needed across ' +
        products.length +
        ' product plans. ' +
        (/carton/i.test(p.name) ? 'Packing could stop' : 'Production could stop') +
        ' if usable stock runs out. Check inbound orders before buying more.',
      next: forecast ? 'Open recovery plan' : 'Review incoming orders',
      issue: forecast,
    }
  }
  const alert = (
    issue: Issue,
    short: string,
    headline: string,
    next: string,
    why = issue.summary,
    level: Signal['level'] = 'amber',
  ): Signal => ({ level, short, headline, next, why, issue })
  const quality = find('quality_hold_failed_aql')
  if (quality)
    return alert(
      quality,
      'Failed inspection',
      'Stock needs inspection',
      'Review affected lot',
      quality.summary + '. Isolate the lot before releasing it.',
      'red',
    )
  const rev = find('rev_blocked')
  if (rev)
    return alert(
      rev,
      'Revision hold',
      'Check the drawing revision',
      'Inspect revision hold',
      rev.summary + '. Verify the affected batches with engineering before use.',
      'red',
    )
  const mismatch = find('tracker_mismatch')
  if (mismatch)
    return alert(
      mismatch,
      'Location conflict',
      'Where is this shipment?',
      'Compare shipment records',
      mismatch.summary + '. Confirm release and the pickup slot with logistics.',
    )
  const promise = find('po_confirmation_mismatch')
  if (promise) {
    const days = promise.summary.match(/slipped \+(\d+)d/)
    return alert(
      promise,
      days ? days[1] + ' days later' : 'Promise changed',
      'Supplier confirmation changed',
      'Check order and confirmation',
      promise.summary + '. Confirm the revised date before switching suppliers.',
    )
  }
  const approval = find('po_stuck_approval')
  const held = p.orders.filter((o) => o.status === 'awaiting_approval')
  if (approval && held.length) {
    const count = num(held.reduce((n, o) => n + (o.quantity || 0), 0))
    return alert(
      approval,
      count + ' pending',
      count + ' units need approval',
      'Review approval case',
      approval.summary + '. Compare terms and confirm availability before release.',
    )
  }
  const truck = find('missing_from_tracker')
  if (truck) return alert(truck, 'Missing in tracker', 'Check the arrival time', 'Review shipment')
  const first = cases.find((i) => i.type !== 'forecast_exposure' && i.severity >= 3)
  if (first) return alert(first, 'Check required', title(first), 'Review case')
}
