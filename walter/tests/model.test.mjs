import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { contest, twin, dong, imp, pr, packet, seal, verify } from '../src/logic.mjs'
import { position, priorityLines, draftOptions, requestPriority } from '../src/bargaining.mjs'
import { classify } from '../src/Coach.mjs'
import { watch } from '../src/trial.mjs'
const d = JSON.parse(readFileSync(new URL('../src/recording.json', import.meta.url)))
const supplier = d.suppliers.find((s) => s.id === dong)
const result = position(d, { simulate: true }),
  chosen = result.offers.find((o) => o.rate === 95),
  c = contest(d, dong, imp, chosen)
const plan = packet(d, c, '2026-12-12', 'T-01')
test('archive keeps 11 revisions distinct from the 505 receipts', () => {
  assert.equal(Object.keys(d.index).length, 424)
  assert.equal(
    d.suppliers.reduce((a, s) => a + s.stats.n, 0),
    505,
  )
  assert.equal(supplier.revisions.length, 11)
  assert.equal(
    supplier.revisions.reduce((a, r) => a + r.qty, 0),
    552400,
  )
  assert.equal(
    priorityLines(supplier).reduce((a, r) => a + r.qty, 0),
    89500,
  )
  const msg = requestPriority(supplier)
  assert.match(msg, /4500318971, supplier item 10, Acme line 1/)
  assert.match(msg, /4500318984, supplier item 10, Acme line 1/)
})
test('common port outage affects both sources while single supplier outage does not', () => {
  const loss = (id) => twin(d, id, 14).parts.find((p) => p.mid === imp)
  assert.equal(loss('yantian').shortage, 19573)
  assert.equal(loss(dong).shortage, 0)
  assert.equal(loss(pr).shortage, 0)
})
test('BATNA requires evidence, outages override assumed fallback and weak deals are rejected', () => {
  assert.equal(position(d).state, 'evidence')
  assert.equal(position(d).ceiling, null)
  assert.equal(position(d, { outage: true, simulate: true }).state, 'outage')
  assert.equal(position(d, { simulate: true, floor: 6.01 }).state, 'noDeal')
  assert.equal(position(d, { simulate: true, floor: 6.0 }).offers.length, 0)
  assert.equal(position(d, { simulate: true, id: 'SUP-0018', mid: 'CMP-ECP-007' }).state, 'blocked')
})
test('weighted Nash and equivalent offers hold across floor/weight grid', () => {
  assert.deepEqual(
    result.offers.map((o) => o.price),
    [5.75, 5.83, 5.91],
  )
  for (let i = 510; i <= 610; i += 3)
    for (let w = 20; w <= 80; w += 5) {
      const x = position(d, { simulate: true, weight: w / 100, floor: i / 100 })
      if (x.state === 'noDeal') {
        assert(x.ceiling <= x.floor + 0.01 + 1e-8)
        continue
      }
      assert(Math.abs(x.price - ((1 - x.weight) * x.ceiling + x.weight * x.floor)) <= 0.010001)
      assert(x.edge > 0 && x.gain > 0)
      const costs = x.offers.map((o) => o.cost)
      assert(Math.max(...costs) - Math.min(...costs) <= 0.01000001)
      for (const opt of x.offers) {
        assert(opt.price > x.floor)
        assert(contest(d, dong, imp, opt).wins)
      }
    }
  const msg = draftOptions(result)
  assert.doesNotMatch(msg, /ProRotor|5\.65|5\.95|reservation|350,400|Nash|market/)
  assert.match(msg, /change/)
})
test('allocation preserves open commitments and does not turn estimates into sales', () => {
  assert.equal(c.p.samples.on, 21)
  assert.equal(c.p.samples.n, 32)
  assert.equal(c.b.samples.on, 28)
  assert.equal(c.b.samples.n, 34)
  assert.equal(c.quantity, 350400)
  assert.equal(c.target, 6)
  assert.equal(c.priceOnly, 5.53)
  assert.equal(plan.trial.required, 19)
  assert.equal(plan.modeled_incremental_sales, 2042832)
  assert.equal(Math.round(c.saving), 60552)
  assert.equal(plan.scenario_share, 0.8)
  assert(plan.new_units_after_open >= 0)
  assert(c.b.qty <= c.p.annual * (1 - plan.scenario_share))
  const start = contest(d, dong, imp)
  assert.equal(start.revenue, 0)
  assert.throws(() => packet(d, start), /eligible/)
  assert.equal(contest(d, dong, imp, { price: -0.01, rate: 99 }).wins, false)
  assert.equal(contest(d, 'SUP-0010', 'CMP-ECP-001', { price: 8, rate: 99 }).wins, false)
})
test('training is chronological and labels can be corrected locally', () => {
  assert.equal(d.model.train + d.model.excluded + d.model.test, d.stats.delivered)
  assert.equal(d.model.partitions['SUP-0018'], undefined)
  assert(d.model.brier < d.model.base)
  const text = 'xenolith iridium'
  assert.equal(classify(text).tag, null)
  assert.equal(classify(text, [{ text, tag: 'Qualification' }]).tag, 'Qualification')
})
test('receipt watch includes unresolved orders and never cherry-picks later deliveries', () => {
  const s = {
    trialLines: Array.from({ length: 21 }, (_, i) => ({
      mid: imp,
      ordered: '2027-01-03',
      original: '2027-01-30',
      po: String(i + 100),
      line: '1',
      complete: i !== 0,
      received: i === 1 ? '2027-01-31' : '2027-01-30',
    })),
  }
  const check = (day) => watch(s, plan, '2027-01-01', day)
  const blocked = check('2027-03-01')
  assert.equal(blocked.waiting, 1)
  assert.equal(blocked.review, false)
  assert.equal(blocked.met, 18)
  s.trialLines[0].complete = true
  assert.equal(check('2027-02-01').review, false)
  assert.equal(check('2027-03-01').passed, true)
  s.trialLines[4].received = '2027-02-02'
  assert.equal(check('2027-03-01').passed, false)
})
test('handoff log detects content changes, broken parent link and missing predecessor', async () => {
  const log = [await seal([], { actor: 'Supplier', plan })]
  log.push(await seal(log, { actor: 'Buyer', text: 'Pending' }))
  assert(await verify(log))
  assert(!(await verify(log.slice(1))))
  log[0].payload.plan.price = 12
  assert(!(await verify(log)))
})
import { transition } from '../src/paths.mjs'
import { processPart } from '../src/agents.mjs'
test('work queue preserves supplier item IDs and signed price differences', () => {
  const work = processPart({ ...d, mid: imp })
  assert.equal(work.totals.CNY, 8794500)
  assert.equal(work.manual, 34)
  assert.equal(work.actions.length, 5)
  assert.match(work.actions[0].text, /your item 10/)
  assert.equal(d.cases.filter((c) => c.kind === 'receipt').length, 28)
  assert.equal(d.cases.filter((c) => c.kind === 'approval').length, 6)
  assert.equal(d.stats.cancelled, 6)
  assert.equal(d.cases.filter((c) => c.kind === 'contract').length, 30)
  assert.equal(d.suppliers.find((x) => x.id === 'SUP-0018').reliability.rate, null)
  assert.equal(new Set(d.cases.map((c) => c.id)).size, d.cases.length)
})
test('sourcing compares two bounded moves, explicit overhead, mixed terms and QA holds', () => {
  const v = transition(d, [], imp)
  assert.equal(v.units, 175200)
  assert.equal(v.risk, 'High')
  assert.equal(v.lead, 14)
  assert.equal(Math.round(v.net), 89352)
  assert.equal(
    Math.round(transition(d, [], imp, { points: 20, cost: 3000, hours: 10, rate: 100, monthly: 1 }).net),
    175904,
  )
  assert.equal(transition(d, [], 'CMP-ECP-001').net, null)
  assert.equal(transition(d, [], 'CMP-ECP-007').net, null)
  assert.equal(transition(d, [], imp, { points: 0 }).units, 0)
})
import { replayLog } from '../src/replay.mjs'
test('Walkthrough keeps the buyer decision distinct from agent preparation', async () => {
  const v = position(d, { simulate: true }).offers.find((o) => o.rate === 95)
  const log = await replayLog(d, v, '2026-12-12T12:00:00Z')
  assert(await verify(log))
  assert.deepEqual(
    log.map((e) => e.payload.actor),
    ['Walter', 'Buyer', 'Supplier', 'Supplier'],
  )
  assert(log.every((e) => e.payload.simulation && e.payload.manifest === d.root))
  assert.equal(log[1].payload.topic, log[2].payload.topic)
  assert.equal(log[3].payload.plan.trial.required, 19)
})
import { quoteAt } from '../src/quotes.mjs'
const current = JSON.parse(readFileSync(new URL('../src/current.json', import.meta.url)))
test('A dated B drawing quote never clears a C order or fills a missing tier', () => {
  const half = transition(current, [], imp, { points: 10 })
  const sixty = transition(current, [], imp, { points: 20 })
  assert.equal(half.net, null)
  assert.equal(half.priceAtShare, null)
  assert.equal(sixty.priceAtShare, 5.8)
  assert.equal(sixty.net, null)
  assert.equal(sixty.risk, 'Blocked')
  assert.equal(quoteAt({ ...half.quote, expired: true }, 0.6), null)
  assert.equal(quoteAt({ ...half.quote, reviewed: false }, 0.6), null)
  const result = processPart({ ...current, mid: imp })
  assert(result.history[1].detail.includes('rev C'))
  const draft = result.actions.find((a) => a.title === 'Request corrected terms')
  assert.equal(draft.supplier, pr)
  assert(draft.text.includes('rev C'))
  assert.equal(processPart({ ...d, mid: imp }).quote, undefined)
})
test('Part-specific inspection and confirmation evidence does not spill onto other items', () => {
  const run = (mid) => processPart({ ...current, mid })
  assert.match(run('CMP-ECP-004').history[0].line, /42,000 rotors released/)
  assert.match(run('CMP-ECP-001').history[0].line, /19,500 boards confirmed/)
  assert.equal(run('CMP-ECP-002').evidence, undefined)
  assert.equal(run('CMP-ECP-006').quote, undefined)
})
