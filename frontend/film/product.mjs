// Capture the pinned Walter OS with an offline Product API. See launch/PRODUCT.md.
import { chromium } from '@playwright/test'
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
  async function shot(key, targets = {}) {
    await p.mouse.move(2, 2)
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
  await shot('evidence', { learning: button('Learning model') })
  await button('Learning model').click()
  await shot('learning')
  await button('Work').click()
  await steps.nth(0).click()
  await shot('inbox', { lines: p.locator('.caseLines'), draft: p.getByLabel('Case message') })
  await button('Suppliers').click()
  await shot('profile', { history: button('Delivery history'), negotiation: button('Negotiation') })
  await button('Delivery history').click()
  await shot('history')
  await p.goto(base + '/Walter.html#home/map')
  await button('Acme Corporation').click()
  await center(p.getByText('Buyer commitments by relationship'))
  await shot('buyer')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
