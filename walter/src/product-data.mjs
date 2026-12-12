export async function productApi(path, { signal, body } = {}) {
  const response = await fetch('/api/' + path, {
    signal,
    cache: 'no-store',
    ...(body === undefined ? {} : {
      method: 'POST',
      ...(body instanceof FormData ? { body } : {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    }),
  })
  const result = await response.json().catch(() => null)
  if (!response.ok || !result?.ok) {
    const detail = result?.detail
    throw new Error(typeof detail === 'string' ? detail : 'Product data request failed (' + response.status + ').')
  }
  return result.data
}

export const openOrder = (order) => !['closed', 'delivered', 'cancelled', 'canceled', 'void', 'deleted']
  .includes(order.status.toLowerCase())

export function productParts(atlas, product, findingIds) {
  const parts = new Map(atlas.parts.map((part) => [part.id, part]))
  const forecast = new Map((product.forecast?.details.parts || []).map((row) => [row.part, row]))
  return product.bom.flatMap((line) => {
    const part = parts.get(line.part)
    if (!part || !part.suppliers.length) return []
    const issues = atlas.issues.filter((issue) => issue.part_id === part.id && issue.status !== 'resolved'
      && (!findingIds || findingIds.includes(issue.id)))
    const cover = forecast.get(part.id)?.days_of_cover
    const highest = issues.reduce((current, issue) => !current || issue.severity > current.severity ? issue : current, null)
    const low = cover != null && cover < 7
    return [{
      mid: part.id,
      part,
      bom: line,
      forecast: forecast.get(part.id),
      issues,
      tone: low || highest?.severity >= 4 ? 'red' : highest || cover == null ? 'amber' : 'green',
      status: low ? 'Under 7 days' : highest ? 'Review findings' : cover == null ? 'Check coverage' : 'On plan',
    }]
  })
}

export function revisedOrders(part, changes, notices) {
  const orders = part.orders.filter(openOrder)
  return orders.flatMap((order) => {
    const key = 'PO ' + order.number + '/' + order.line
    const change = changes.find((row) => row.table_name === 'purchase_orders' && row.entity_key === key &&
      row.field === 'promised_date' && row.old_value && row.new_value && row.old_value !== row.new_value)
    const replacements = [...new Set(order.confirmations.map((row) => row.date)
      .filter((date) => date && date !== order.date))]
    const reported = notices.filter((row) => row.kind === 'revised_schedule' && row.po_number === order.number &&
      row.po_line === order.line && row.supplier_id === order.supplier_id)
    if (!change && !replacements.length && !reported.length) return []
    return [{ order, change, replacements, reported }]
  })
}

export function noticeExposure(audits) {
  const lines = new Set()
  const totals = new Map()
  for (const audit of audits) {
    if (audit.kind !== 'unilateral_notice' || audit.exposure == null || !audit.currency) continue
    const line = [audit.supplier_id, audit.po_number, audit.po_line, audit.currency].join('/')
    if (lines.has(line)) continue
    lines.add(line)
    totals.set(audit.currency, (totals.get(audit.currency) || 0) + audit.exposure)
  }
  return [...totals]
}
