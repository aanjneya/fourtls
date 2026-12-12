// Capture the pinned Walter OS with an offline Product API. See launch/PRODUCT.md.
import { chromium } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const [dir, base = 'http://127.0.0.1:5623', release = 'Walter.html'] = process.argv.slice(2)
assert(dir && /^http:\/\/127\.0\.0\.1:\d+$/.test(base))
mkdirSync(dir, { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader', '--disable-background-networking'],
})
try {
  const scale = 1.25
  const p = await browser.newPage({
    viewport: { width: 1536, height: 864 },
    deviceScaleFactor: scale,
    reducedMotion: 'reduce',
  })
  p.setDefaultTimeout(12000)
  const errors = []
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push([r.status(), r.url()])
  })
  p.on('pageerror', (err) => errors.push(err.message))
  await p.route('**/*', (r) => {
    const req = r.request()
    if (!req.url().startsWith(base + '/') || req.method() !== 'GET') {
      errors.push([req.method(), req.url()])
      return r.abort()
    }
    // The pinned standalone build has the local By part simulator. The connected map has supplier evidence.
    if (req.url() === base + '/Walter.html') return r.fulfill({ path: release, contentType: 'text/html' })
    return r.continue()
  })
  const atlas = (await (await p.request.get(base + '/api/atlas')).json()).data
  const state = await (await p.request.get(base + '/api/state')).json()
  assert(
    atlas.offline && !state.archiveConnected && state.id === 3,
    'Expected Acme API offline and Walter OS snapshot 3',
  )
  assert.equal(atlas.sources.length, 408)
  assert.equal(Object.keys(state.index).length, 432)
  const names = [
    ...state.suppliers.map((x) => [x.person, 'Supplier']),
    ...state.contacts.map((x) => [x.name, x.role]),
    ...atlas.employees.map((x) => [x.name, x.role]),
  ]
  const layout = {}
  const button = (name) => p.getByRole('button', { name, exact: true }).first()
  const item = (name) => p.locator('.taskItem').filter({ hasText: name })
  const close = () => button('Close dialog').click()
  const shown = async (text) => p.getByText(text).first().waitFor()
  const aim = async (loc) => {
    const box = await loc.first().boundingBox()
    if (!box) throw Error('Missing target ' + loc)
    return Object.fromEntries(Object.entries(box).map(([k, v]) => [k, Math.round(v * scale)]))
  }
  async function shot(key, targets = {}, hover) {
    if (hover) await hover.hover()
    else await p.mouse.move(2, 2)
    await p.evaluate(() => document.fonts.ready)
    await p.waitForTimeout(380)
    // Keep the actual product layout. Suppress individual contact details only in the captured frame.
    await p.evaluate((names) => {
      const clean = (value) => {
        for (const [name, role] of names) if (name) value = value.replaceAll(name, role)
        return value.replace(/\bRaj needs/g, 'Logistics needs').replace(/[\w.+-]+@[\w.-]+\.[a-z]+/gi, '••••')
      }
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
      window.undoRedaction = []
      while (walk.nextNode()) {
        const n = walk.currentNode,
          value = n.data
        const safe = clean(value)
        if (safe !== value) {
          n.data = safe
          window.undoRedaction.push(() => {
            n.data = value
          })
        }
      }
      for (const field of document.querySelectorAll('textarea,input')) {
        const value = field.value,
          safe = clean(value)
        if (value !== safe) {
          field.value = safe
          window.undoRedaction.push(() => {
            field.value = value
          })
        }
        field.blur()
      }
    }, names)
    const boxes = {}
    for (const [name, target] of Object.entries(targets)) boxes[name] = await aim(target)
    layout[key] = boxes
    await p.screenshot({ path: join(dir, 'os' + key + '.png'), animations: 'disabled', caret: 'hide' })
    await p.evaluate(() => {
      window.undoRedaction.forEach((fn) => fn())
      delete window.undoRedaction
    })
    writeFileSync(join(dir, 'oslayout.json'), JSON.stringify(layout, null, 2))
    console.log(key, JSON.stringify(boxes))
  }
  const center = (el) => el.evaluate((n) => n.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const dialog = { modal: p.locator('dialog'), close: button('Close dialog') }
  const machine = {
    impeller: button('Inspect Impeller'),
    rotor: button('Inspect Rotor'),
    network: button('Network'),
    assembly: p.locator('.machine'),
    review: p.locator('.partInfo'),
    sourcing: button('Sourcing'),
  }
  const checks = button('Checks & impact')
  const productTargets = {
    ...machine,
    checks,
    orders: item('Orders'),
    contracts: item('Contracts'),
    continuity: item('Continuity'),
    follow: item('Follow-up'),
    impact: p.locator('.effect'),
  }
  await p.goto(base + '/#home/map')
  await shown('Current findings')
  const connected = {
    map: p.locator('.supplyMap'),
    profile: p.locator('.networkLivePanel'),
    pro: p.locator('.mapNode button').filter({ hasText: 'ProRotor' }),
    dong: p.locator('.mapNode button').filter({ hasText: 'Dongguan' }),
    findings: p.locator('.networkLivePanel .findingCards'),
  }
  const finding = (term) => p.locator('.findingCard').filter({ hasText: term }).first()
  const orderIssue = finding('4500319000/2')
  const mismatch = finding('SHP-2026-04234')
  await shot('connected', { ...connected, order: orderIssue })
  await orderIssue.click()
  await shot('connectedorder', dialog)
  await close()
  await connected.pro.click()
  await shot('connectedpro', { ...connected, mismatch })
  await mismatch.click()
  await shot('connectedfinding', dialog)
  await close()
  await button('Product').click()
  await button('All product findings').click()
  await p.getByRole('heading', { name: 'Product findings' }).waitFor()
  await p.waitForTimeout(1300)
  await shot('overview', { ...machine, list: p.locator('.findingCards') })
  await machine.impeller.click()
  await shown('CMP-ECP-003 · Drawing')
  await p.waitForTimeout(850)
  await shot('findings', { ...machine, checks, order: finding('PO 4500319000') })
  await checks.click()
  await shown('CNY 87,945.00')
  await shot('start', productTargets)
  await machine.rotor.click()
  await shown('CMP-ECP-004 · Drawing')
  await center(mismatch)
  await p.waitForTimeout(800)
  await shot('rotorfindings', { ...machine, checks, mismatch })
  await mismatch.click()
  await shown('Ready to prepare request')
  await shot('assignment', {
    ...dialog,
    timeline: p.locator('.agentTimeline'),
    prepare: button('Prepare supplier request'),
  })
  await close()
  await p.goto(base + '/Walter.html#home/map')
  await shown('Yantian outage')
  assert.equal(await p.evaluate(() => window.__WALTER__.id), state.id)
  const mapTargets = {
    part: button('By part'),
    outage: p.locator('[data-tour=stress]'),
    map: p.locator('.supplyMap'),
    profile: p.locator('.detailPanel'),
    pro: p.locator('.mapNode button').filter({ hasText: 'ProRotor' }),
    dong: p.locator('.mapNode button').filter({ hasText: 'Dongguan' }),
  }
  await shot('map', mapTargets)
  await mapTargets.pro.click()
  await shot('pro', mapTargets)
  await mapTargets.dong.click()
  await mapTargets.outage.click()
  await shot('stress', { part: button('By part'), profile: p.locator('.detailPanel') })
  await mapTargets.outage.click()
  await button('By part').click()
  await shown('Two suppliers. One port.')
  const networkTargets = {
    chart: p.locator('.flowChart'),
    supplier: p.locator('.sourceNode'),
    hub: p.locator('.hubNode'),
    buyer: p.locator('.endNode'),
    test: p.locator('.routeTest'),
    decision: p.locator('.flowDecision'),
    backup: button('Check backup route'),
  }
  await shot('part', networkTargets)
  await button('Test port closure').click()
  const stressTargets = {
    ...networkTargets,
    seven: button('7d'),
    fourteen: button('14d'),
    twentyone: button('21d'),
  }
  await shown('19,573 parts short')
  await shot('fourteen', stressTargets)
  await button('7d').click()
  await shown('Covered by book stock')
  await shot('seven', stressTargets)
  await button('21d').click()
  await shown('70,673 parts short')
  await shot('twentyone', stressTargets)
  await button('14d').click()
  await button('Check backup route').click()
  await shown('One route, five checks')
  const deskTargets = {
    draft: button('Draft request'),
    fields: p.locator('.routeFields'),
    body: p.getByLabel('Shared note'),
    supplier: button('Supplier · Dongguan'),
  }
  await shot('backup', deskTargets)
  await button('Draft request').click()
  await shot('draft', deskTargets)
  await button('Supplier · Dongguan').click()
  await shot('supplier')
  await p.goto(base + '/#assembly')
  await shown('Product findings')
  await p.waitForTimeout(1100)
  await button('Inspect Rotor').click()
  await shown('CMP-ECP-004 · Drawing')
  await checks.click()
  await item('Follow-up').waitFor()
  await p.waitForTimeout(840)
  await shot('rotor', productTargets)
  await item('Follow-up').click()
  const conflict = p.locator('.productFact').filter({ hasText: 'SHP-2026-04234' }).first()
  const approval = p.locator('.productFact').filter({ hasText: '37,000' }).first()
  await center(conflict)
  await shot('dispute', { ...dialog, conflict, approval })
  await center(approval)
  await shot('approval', { ...dialog, conflict, approval })
  await close()
  await item('Orders').click()
  const summary = (po) => p.locator('dialog summary').filter({ hasText: po }).first()
  const rotorOrder = summary('4500318944')
  await rotorOrder.click()
  await center(rotorOrder)
  await shot('rotororder', { ...dialog, order: rotorOrder })
  await close()
  await button('Inspect Impeller').click()
  await checks.click()
  await shown('CNY 87,945.00')
  await item('Orders').click()
  const po = summary('4500319000/2')
  await po.click()
  await center(po)
  await shot('orders', { ...dialog, order: po })
  await close()
  await item('Contracts').click()
  const notice = summary(/4500319000\/2.*unilateral/)
  await notice.click()
  await center(notice)
  await shot('contracts', { ...dialog, notice })
  await close()
  for (const action of ['Continuity', 'Follow-up']) {
    await item(action).click()
    await shot(action === 'Continuity' ? 'cover' : 'follow', dialog)
    await close()
  }
  await button('Sourcing').click()
  await shown('Hold the switch')
  const paths = {
    move: button('Move 20%'),
    request: button('Review correction request'),
    impact: p.locator('.pathImpact'),
    allocation: p.locator('.pathColumns'),
    negotiation: button('Open one-to-one negotiation'),
  }
  await shot('sourcing', paths)
  await paths.move.click()
  await shot('split', paths)
  await paths.request.click()
  assert.match(await p.getByLabel('Quote request').inputValue(), /rev C/)
  await shot('request', { ...dialog, body: p.getByLabel('Quote request') })
  await close()
  await paths.negotiation.click()
  await shot('negotiation', {
    fallback: button('Test a fallback'),
    alternative: p.locator('[data-tour=batna]'),
    urgency: p.locator('[data-tour=priority]'),
  })
  await button('Test a fallback').click()
  await shot('fallback', { model: p.locator('[data-tour=game]'), offers: p.locator('[data-tour=options]') })
  await button('Port outage').click()
  await shot('outage', { model: p.locator('[data-tour=game]'), offers: p.locator('[data-tour=options]') })
  await button('Walter operator view').click()
  await shown('Queue for Acme')
  const steps = p.locator('.processChain button')
  await shot('work', {
    queue: button('Queue for Acme'),
    evidence: button('Evidence'),
    orders: steps.nth(0),
    contracts: steps.nth(1),
    continuity: steps.nth(2),
    follow: steps.nth(3),
  })
  await button('Evidence').click()
  const search = p.getByLabel('Search files')
  await shot('evidence', { learning: button('Learning model'), search })
  await search.fill('4500318907')
  const pdf = button('OA26238409_4500318907.pdf')
  await shot('files', { search, pdf })
  await pdf.click()
  await shot('filesource', { ...dialog, file: p.locator('.fileName'), digest: p.locator('.digest').last() })
  await close()
  await search.fill('')
  await button('Learning model').click()
  const model = {
    plot: p.locator('.modelPlot'),
    scores: p.locator('.modelPlot + .numbers'),
    validation: p.locator('section').filter({ hasText: 'Temporal validation' }),
  }
  await shot('learning', model)
  await center(model.validation)
  await shot('prediction', model)
  await button('Work').click()
  await steps.nth(0).click()
  await shot('inbox', { lines: p.locator('.caseLines'), draft: p.getByLabel('Case message') })
  await p.goto(base + '/Walter.html#home/map')
  await button('Acme Corporation').click()
  await center(p.getByText('Buyer commitments by relationship'))
  await shot('buyer')

  // Follow one delivered impeller line from the performance strip to the underlying ERP export.
  await p.goto(base + '/#profiles/profile?partner=SUP-0019')
  await shown('Dongguan Precision Housings')
  const directory = (name) => p.locator('.directory button').filter({ hasText: name })
  const supplierTargets = {
    dong: directory('Dongguan'),
    pro: directory('ProRotor'),
    pune: directory('Pune Diecast'),
    performance: button('Performance'),
    people: button('People & replies'),
    negotiation: button('Negotiation'),
    history: button('Delivery history'),
  }
  const row = (content) => p.locator('tbody tr').filter({ hasText: content }).first()
  const impeller = row('CMP-ECP-003')
  const commercial = {
    impeller,
    model: impeller.getByRole('button', { name: 'Model' }),
    revisions: p.getByRole('button', { name: /moved delivery dates/ }),
  }
  const performance = {
    ...supplierTargets,
    rate: p.locator('.performance .numeral'),
    strip: p.locator('.performance .stripes'),
    deliveries: button('See individual deliveries'),
    terms: button('Review terms'),
  }
  const recent = state.suppliers.find((s) => s.id === 'SUP-0019').trail.slice(-48)
  const index = recent.findIndex((r) => r.po === '4500318916' && r.line === '1')
  assert.equal(recent[index].delay, 3)
  const point = performance.strip.locator('span').nth(index)
  const onTimeIndex = recent.findIndex((r) => r.po === '4500318907' && r.line === '1')
  assert.equal(recent[onTimeIndex].delay, 0)
  const onTime = performance.strip.locator('span').nth(onTimeIndex)
  await shot('profile', { ...performance, point, onTime })
  await shot('ontime', { ...performance, onTime, tip: performance.strip.locator('aside') }, onTime)
  await shot('late', { ...performance, point, tip: performance.strip.locator('aside') }, point)
  await performance.deliveries.click()
  const line = row('4500318916 · 1')
  const matched = row('4500318907 · 1')
  await shown('Delivered order lines')
  await shot('history', { ...supplierTargets, line, source: button('ERP export') })
  // Scroll just the table. Preserve the active supplier, metric headers and navigation in frame.
  await matched.evaluate((tr) => {
    tr.closest('.scroll').scrollTop = tr.getBoundingClientRect().height * 3
  })
  await shot('delivery', {
    line,
    promise: line.locator('td').nth(3),
    actual: line.locator('td').nth(4),
    matched,
    quantity: matched.locator('td').nth(2),
    confirmed: matched.locator('td').nth(3),
    received: matched.locator('td').nth(4),
    status: matched.locator('td').nth(5),
    source: button('ERP export'),
  })
  await button('ERP export').click()
  await shot('erp', { ...dialog, file: p.locator('.fileName'), digest: p.locator('.digest').last() })
  await close()
  await supplierTargets.people.click()
  const relationship = {
    ...supplierTargets,
    contact: p.locator('.factRows').first(),
    reliability: p.locator('.factRows').last(),
    receipt: button('Check receipt evidence'),
    feedback: button('Draft performance feedback'),
  }
  await shot('relationship', relationship)
  await relationship.receipt.click()
  await shot('receipt', {
    lines: p.locator('.caseLines'),
    body: p.getByLabel('Case message'),
    source: button('Source document'),
  })
  await button('Source document').click()
  await shot('receiptsource', { ...dialog, file: p.locator('.fileName') })
  await close()
  await button('Suppliers').click()
  await supplierTargets.dong.click()
  await supplierTargets.negotiation.click()
  const terms = {
    ...supplierTargets,
    quote: p.locator('blockquote'),
    source: button('Open supporting document'),
    draft: p.getByLabel('Buyer reply'),
  }
  await shot('terms', terms)
  await terms.source.click()
  await shot('letter', { ...dialog, file: p.locator('.fileName'), digest: p.locator('.digest').last() })
  await close()
  const example = p.getByLabel('Negotiation example')
  await center(example)
  await shot('coach', { example, label: p.getByLabel('Training label'), similarity: p.getByText(/TF-IDF/) })
  await supplierTargets.performance.click()
  await center(commercial.revisions)
  await shot('commercial', commercial)
  await commercial.revisions.click()
  await shot('revisions', {
    ...dialog,
    impeller: row('4500318971 · 1'),
    schedule: button('Revised schedule'),
    review: button('Review the change'),
  })
  await close()
  await commercial.model.click()
  const decision = {
    price: p.getByLabel('Unit price', { exact: true }),
    rate: p.getByLabel('On-time delivery', { exact: true }),
    impact: p.locator('.offerNumber'),
    allocation: p.locator('.allocation'),
    terms: p.locator('.strategy'),
    math: button('See math'),
  }
  await shown('Sourcing decision')
  await shot('award', decision)
  await center(decision.terms)
  await shot('assumptions', { ...decision, apply: button('Apply target terms') })
  await decision.math.click()
  await shot('math', {
    ...dialog,
    volumes: p.locator('dialog .factRows').first(),
    costs: p.locator('dialog .factRows').last(),
  })
  await close()
  await button('Apply target terms').click()
  await shown('Ready for a performance trial')
  await shot('trial', decision)
  await button('Suppliers').click()
  await supplierTargets.pro.click()
  await shot('proprofile', performance)
  await supplierTargets.negotiation.click()
  await shot('proterms', terms)
  await terms.source.click()
  await shot('leadtime', { ...dialog, file: p.locator('.fileName') })
  await close()
  await supplierTargets.performance.click()
  await supplierTargets.pune.click()
  await shot('limited', performance)
  await button('Model').click()
  await shown('Qualification required')
  await shot('qualification', { policy: button('Review PP-07 change effective 14 Dec') })
  // Record the actual written confirmation, plus a whitelist of fields from the two original ERP exports.
  // The invoice, buyer name and receipt inspector never enter the exported data.
  async function original(filename) {
    const source = atlas.sources.find((s) => s.path.endsWith('/' + filename))
    const response = await p.request.get(base + '/api/atlas/sources/' + source.id)
    assert(response.ok(), filename)
    const bytes = await response.body()
    assert.equal(createHash('sha256').update(bytes).digest('hex'), source.sha256)
    return bytes
  }
  async function excerpt(filename, line, columns) {
    const rows = (await original(filename)).toString('utf8').split(/\r?\n/)
    const header = rows[0].split(',')
    const cells = rows[line - 1].split(',')
    // Both selected lines have simple, unquoted values. Stop if the archived format changes.
    assert(!rows[line - 1].includes('"') && cells.length === header.length)
    const values = Object.fromEntries(columns.map((key) => [key, cells[header.indexOf(key)]]))
    assert(Object.values(values).every(Boolean))
    assert.equal(values.po_number, '4500318907')
    assert.equal(values.po_line, '1')
    return { filename, line, values }
  }
  const fields = ['po_number', 'po_line', 'material_id']
  const order = await excerpt('purchase_orders_2025H2-2026.csv', 435, [
    ...fields,
    'quantity',
    'requested_date',
    'promised_date',
  ])
  const receipt = await excerpt('goods_receipts.csv', 849, [
    ...fields,
    'gr_number',
    'qty_received',
    'gr_date',
  ])
  const confirmation = 'OA26238409_4500318907.pdf'
  const matchingOrder = atlas.parts
    .find((part) => part.id === order.values.material_id)
    .orders.find((o) => o.number === order.values.po_number && o.line === Number(order.values.po_line))
  assert.equal(order.values.quantity, receipt.values.qty_received)
  assert.equal(order.values.promised_date, receipt.values.gr_date)
  assert.equal(matchingOrder.receipts[0].id, receipt.values.gr_number)
  assert.equal(matchingOrder.confirmations[0].date, order.values.promised_date)
  assert(matchingOrder.confirmations[0].source.endsWith(confirmation))
  const bytes = await original(confirmation)
  execFileSync(
    'pdftoppm',
    [
      '-f',
      '1',
      '-l',
      '1',
      '-singlefile',
      '-png',
      '-scale-to-x',
      '2114',
      '-scale-to-y',
      '-1',
      '-x',
      '97',
      '-y',
      '0',
      '-W',
      '1920',
      '-H',
      '1080',
      '-',
      join(dir, 'osconfirmation'),
    ],
    { input: bytes },
  )
  layout.confirmation = {
    line: { x: 106, y: 466, width: 1708, height: 92 },
    quantity: { x: 850, y: 472, width: 118, height: 46 },
    date: { x: 1579, y: 472, width: 190, height: 46 },
  }
  writeFileSync(join(dir, 'osrecords.json'), JSON.stringify({ order, confirmation, receipt }, null, 2))
  writeFileSync(join(dir, 'oslayout.json'), JSON.stringify(layout, null, 2))
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
