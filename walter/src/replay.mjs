import { contest, dong, fmt, imp, packet, seal } from './logic.mjs'
import { processPart } from './agents.mjs'

// Build only in memory. Seeking in the tour never touches the client's journal.
export async function replayLog(data, option, now) {
  const c = data.cases.find((x) => x.kind === 'schedule' && x.lines[0].mid === imp)
  const report = processPart({ ...data, mid: imp, manifest: data.root, snapshot: data.id })
  const terms = contest(data, dong, imp, option)
  const plan = packet(data, terms, now, 'DEMO-01')
  const all = []
  async function append(entry) {
    const payload = {
      ...entry,
      created: now,
      mid: imp,
      supplier: dong,
      snapshot: data.id,
      manifest: data.root,
      simulation: true,
    }
    all.push(await seal(all, payload))
  }
  await append({
    actor: 'Walter',
    type: 'handoff',
    topic: 'brief-' + imp,
    caseId: c.id,
    summary: 'Walter handoff',
    report,
    text: report.history.map((x) => x.line).join(' · '),
  })
  await append({ actor: 'Buyer', type: 'request', topic: c.id, summary: c.title, text: c.draft })
  await append({
    actor: 'Supplier',
    type: 'reply',
    topic: c.id,
    summary: c.title,
    text: 'Planning can review these two lines. Keep the revised dates for now. We have no earlier booking to confirm.',
  })
  await append({
    actor: 'Supplier',
    type: 'offer',
    topic: 'trial',
    plan,
    text:
      'Illustrative proposal · ' +
      fmt(terms.quantity) +
      ' extra impellers conditional on ' +
      terms.rate +
      '% on time, forecast sharing and a verified fallback route. Awaiting internal review.',
  })
  return all
}
