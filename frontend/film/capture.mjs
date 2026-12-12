import { chromium } from '@playwright/test'
import { writeFileSync, readFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import { join } from 'node:path'
const [dir, host = 'http://127.0.0.1:5187'] = process.argv.slice(2)
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
  page.on('pageerror', console.error)
  await page.goto(host + '/?launch=1')
  const snap = async (id) => {
    await page.mouse.move(0, 0)
    await page.evaluate(async () => {
      await document.fonts.ready
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    })
    await page.waitForTimeout(210)
    await page.screenshot({ path: join(dir, id + '.png'), animations: 'disabled' })
  }
  const box = async () => await page.locator('.wl-action').boundingBox()
  const tab = async (name) => await page.getByRole('button', { name, exact: true }).click()
  await page.getByText('Trace the decision').waitFor()
  await snap('home')
  const boxes = { action: await box(), sheet: await page.locator('.wl-sheet').boundingBox() }
  await tab('Agent run')
  boxes.run = await box()
  await snap('ready')
  const response = page.waitForResponse((r) => r.url().endsWith('/api/launch/proof'))
  await tab('Run agents again')
  await page.getByText('Processing', { exact: true }).waitFor()
  await snap('process')
  const { data } = await (await response).json()
  const saved = JSON.parse(readFileSync(new URL('../src/launch/proof.json', import.meta.url)))
  if (!isDeepStrictEqual(data, saved)) throw new Error('Review changed Acme output before generating film.')
  await page.getByText('Run complete').waitFor()
  await snap('ran')
  boxes.ran = await page.locator('.wl-sheet').boundingBox()
  await tab('Decision')
  await snap('decision')
  boxes.review = await box()
  boxes.decision = await page.locator('.wl-sheet').boundingBox()
  await tab('Review draft')
  await snap('draft')
  boxes.draft = await page.locator('.wl-sheet').boundingBox()
  writeFileSync(join(dir, 'layout.json'), JSON.stringify(boxes))
  console.log(boxes, 'Fresh run and saved proof match.')
} finally {
  await browser.close()
}
