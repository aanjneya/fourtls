// Capture the buyer's actual planning and negotiation tools. Never save or transmit a draft.
import { chromium } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const [dir, host = 'http://127.0.0.1:5197'] = process.argv.slice(2)
assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(host))
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const scale = 1.5
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: scale,
    reducedMotion: 'reduce',
  })
  const boxes = {}
  // Redact the sandbox contacts without moving any controls.
  const redact = async () =>
    page.evaluate(() => {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
      while (walker.nextNode()) {
        const n = walker.currentNode
        const safe = n.data.replace(/Mei Lin|Paul Winter|Felix Bauer|Piotr Nowak|Felix Braun/g, 'Buyer')
        if (safe !== n.data) n.data = safe
      }
    })
  const snap = async (id, control) => {
    await page.mouse.move(2, 2)
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(580)
    if (control) {
      const box = await control.first().boundingBox()
      assert(box)
      boxes[id] = Object.fromEntries(Object.entries(box).map(([k, v]) => [k, v * scale]))
    }
    await redact()
    await page.screenshot({ path: join(dir, id + '.png'), animations: 'disabled' })
  }
  await page.route('**/*', (r) => {
    const req = r.request()
    return req.url().startsWith(host + '/') &&
      (req.method() === 'GET' || req.url().endsWith('/api/atlas/handoff'))
      ? r.continue()
      : r.abort()
  })
  const get = (text) => page.getByText(text, { exact: true }).first()
  await page.goto(host)
  await get('Review recovery plan').waitFor()
  await snap('plan', get('Review recovery plan'))
  await get('Review recovery plan').click()
  const adjust = page.getByText('Close gap', { exact: false })
  await snap('short', adjust)
  for (let i = 1; i <= 21; i++) {
    await page.locator('#extra').fill(String(Math.round((6873 * i) / 22)))
    await page.screenshot({ path: join(dir, 'step' + i + '.png'), animations: 'disabled' })
  }
  await adjust.click()
  await page.locator('.result').filter({ hasText: '24,000 / 24,000' }).waitFor()
  await snap('covered')
  await page.keyboard.press('Escape')
  await get('Test a negotiation').click()
  const action = page.locator('.wn-action')
  for (let i = 0; i < 4; i++) await action.click()
  await page.getByText('350,400 units counted twice', { exact: false }).first().waitFor()
  await snap('double', action)
  for (let i = 1; i <= 5; i++) {
    await page.getByLabel('ProRotor share').fill(String(60 - i))
    await redact()
    await page.screenshot({ path: join(dir, 'split' + i + '.png'), animations: 'disabled' })
  }
  await snap('allocate', action)
  await action.click()
  await get('Every unit is counted once.').waitFor()
  await snap('allocated', action)
  await action.click()
  await get('Try a vague reply').click()
  await snap('vague', get('Try a volume commitment'))
  await get('Try a volume commitment').click()
  await snap('volume')
  await page.goto(host + '/?launch=1')
  await get('Compare').click()
  await snap('profile', page.locator('.wl-sheet'))
  await get('Supplier').click()
  await snap('private', page.locator('.wl-sheet'))
  writeFileSync(join(dir, 'actions.json'), JSON.stringify(boxes))
} finally {
  await browser.close()
}
