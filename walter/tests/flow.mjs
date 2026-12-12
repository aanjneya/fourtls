import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
const test = spawn('python3', ['-u', 'tests/isolated.py'])
test.stderr.on('data', (d) => console.log(d.toString().slice(-240)))
let browser
try {
  await Promise.race([
    once(test.stdout, 'data'),
    once(test, 'exit').then(() => {
      throw Error('test server unavailable')
    }),
  ])
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-unsafe-swiftshader', '--disable-background-networking'],
  })
  const errors = []
  const base = 'http://127.0.0.1:5196/'
  const open = async (hash) => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    page.setDefaultTimeout(7500)
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push([r.status(), r.url()])
    })
    await page.goto(base + hash)
    await page.locator('.brand').waitFor()
    return page
  }
  const a = await open('#ops'),
    b = await open('#inbox')
  const click = (p, t) => p.getByRole('button', { name: t, exact: true }).first().click()
  const wait = (p, t) => p.getByText(t, { exact: false }).first().waitFor()
  await click(a, 'Queue for Acme')
  await wait(a, 'Sent to client workspace')
  await click(a, 'See client view')
  await wait(a, 'Walter review')
  await wait(a, 'CNY 87,945')
  await a.getByRole('button', { name: /Review \d+ drafts/ }).click()
  assert((await a.getByLabel('Prepared draft').inputValue()).includes('your item 10'))
  await click(a, 'Pass to Dongguan')
  await wait(a, 'Awaiting Chen Jie')
  await wait(b, 'Awaiting Chen Jie')
  await click(b, 'Open supplier view')
  await b.getByLabel('Case message').fill('Review from the other browser. Confirming revised date only.')
  await click(b, 'Reply to Acme')
  await wait(a, 'Review the response')
  await click(a, 'Close review')
  await a.getByLabel('Cause').selectOption('Unclear')
  await a.getByLabel('Evidence for decision').fill('Local test W50')
  await click(a, 'Record decision')
  await wait(a, 'Review complete')
  await a.reload()
  await wait(a, 'Review complete')
  await click(a, 'Reopen case')
  await wait(a, 'Reopened')
  console.log(
    'Operator to client to separate supplier session to evidence-backed closure, reload and reopen passed.',
  )
  await click(a, 'Suppliers')
  await click(a, 'People & replies')
  await a.getByLabel('Outcome note').fill('Verification example')
  await click(a, 'Save result')
  await wait(a, 'Verification example')
  await click(a, 'Sourcing')
  const live = await (await a.request.get(base + 'api/state')).json()
  if (live.suppliers.some((s) => s.parts.some((p) => p.quoteReview?.held))) {
    await wait(a, 'Hold the switch')
    await wait(a, 'No quoted tier')
    await click(a, 'Move 20%')
    await wait(a, 'CNY 5.80')
    await wait(a, 'Needs a fresh quote')
    await click(a, 'Review correction request')
    const request = a.getByLabel('Quote request')
    assert((await request.inputValue()).includes('rev C'))
    assert((await request.inputValue()).includes('1,051,200'))
    await click(a, 'Pass to ProRotor')
    await wait(a, 'a corrected quotation')
    await click(a, 'Sourcing')
    console.log('Revision C correction prepared and passed to ProRotor in the test journal.')
  } else {
    await wait(a, 'CNY 89,352')
    await click(a, 'Move 20%')
    await wait(a, 'CNY 178,704')
  }
  await a.getByText('Open one-to-one negotiation').click()
  await click(a, 'Test a fallback')
  await a.locator('.bundleGrid .central').click()
  await wait(a, 'CNY 60,552')
  await click(a, 'Supplier · Dongguan')
  await wait(a, 'CNY 2.04m')
  await click(a, 'Client · Acme')
  await click(a, 'Propose trial')
  await wait(a, '350,400 additional')
  await click(a, 'Client · Acme')
  await click(a, 'Track future receipts locally')
  await wait(a, 'Observation in progress')
  await click(a, 'Walter operator view')
  await click(a, 'Evidence')
  await click(a, 'Decision log')
  await wait(a, 'Chain intact')
  await wait(a, 'Download internal review')
  console.log('Strategy, bargaining, quote transfer, future receipt monitor and decision log passed.')
  await click(a, 'Acme client view')
  await click(a, 'Network')
  await click(a, 'Test port closure')
  await wait(a, '19,573 parts short')
  await click(a, '7d')
  await wait(a, 'Covered by book stock')
  await click(a, 'Product')
  await click(a, 'Inspect Board')
  await wait(a, 'MCB-48 board')
  await click(a, 'ECP-HV')
  await click(a, 'Inspect Housing')
  await wait(a, 'HV pump housing')
  await click(a, 'Walter operator view')
  await wait(a, 'HV pump housing')
  assert.equal(await a.locator('.queueRow.active b').innerText(), 'HV pump housing')
  await click(a, 'Acme client view')
  await wait(a, 'HV pump housing')
  await click(a, 'Network')
  assert.equal(await a.getByLabel('Trace a part').inputValue(), 'CMP-ECP-007')
  await a.reload()
  assert.equal(await a.getByLabel('Trace a part').inputValue(), 'CMP-ECP-007')
  console.log('Same component in product, operator and network views, including refresh.')
  await click(a, 'Sourcing')
  await a.getByLabel('Source part').selectOption('CMP-ECP-009')
  await wait(a, 'only listed source')
  await click(a, 'Prepare quote request')
  await wait(a, 'Shipping carton quote')
  const log = await (await a.request.get(base + 'api/events')).json()
  console.log('Persisted event count', log.length)
  assert(log.length >= 8)
  assert.equal(log[0].payload.actor, 'Walter')
  assert.equal(log[1].payload.actor, 'Buyer')
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  test.kill('SIGTERM')
}
