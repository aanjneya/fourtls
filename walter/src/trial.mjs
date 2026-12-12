// Take the first consecutive lines, including unresolved ones, to avoid survivor bias.
export function watch(s, plan, start, asOf) {
  const pool = (s.trialLines || []).filter(
    (r) => r.mid === plan.material && r.ordered > start && r.ordered <= asOf,
  )
  const next = pool
    .sort(
      (a, b) => a.ordered.localeCompare(b.ordered) || a.po.localeCompare(b.po) || Number(a.line) - Number(b.line),
    )
    .slice(0, plan.trial.lines)
  const settled = next.filter((r) => r.complete && r.original && r.received && r.received <= asOf)
  const met = settled.filter((r) => r.received <= r.original).length
  const days = Math.max(0, Math.floor((Date.parse(asOf) - Date.parse(start)) / 86400000))
  const review = days >= 56 && settled.length === plan.trial.lines
  return {
    met,
    settled: settled.length,
    waiting: next.length - settled.length,
    days,
    review,
    passed: review ? met >= plan.trial.required : null,
  }
}
