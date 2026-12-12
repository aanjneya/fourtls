import { chromium } from 'playwright'
import { resolve } from 'node:path'
const b = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--disable-background-networking'],
})
const errors = []
try {
  let p = await b.newPage({ viewport: { width: 1440, height: 900 } })
  p.on('pageerror', (err) => {
    errors.push(err.message)
    console.log(err.message)
  })
  p.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 200))
  })
  await p.goto(process.env.ROOM || 'http://127.0.0.1:5177/')
  await p.waitForTimeout(3200)
  console.log((await p.locator('body').innerText()).slice(0, 255))
  const grab = async (k) => {
    await p.screenshot({ path: resolve('../../work/live/' + k + '.png') })
    console.log(
      k,
      await p.evaluate(() => [innerWidth, document.documentElement.scrollWidth, document.body.scrollHeight]),
    )
  }
  await grab('assembly')
  await p.locator('.menu button').filter({ hasText: 'Network' }).click()
  await p.waitForTimeout(1400)
  await grab('network')
  if (process.argv.includes('all')) {
    for (let page of ['Inbox', 'Suppliers', 'Sourcing', 'Work', 'Clients', 'Evidence']) {
      if (page === 'Work') await p.getByRole('button', { name: 'Walter operator view' }).click()
      await p
        .locator('.menu button')
        .getByText(page, { exact: true })
        .or(p.locator('.menu button', { hasText: page }))
        .first()
        .click({ timeout: 2000 })
      await p.waitForTimeout(920)
      await grab(page.split(' ')[0])
      if (page === 'Sourcing') {
        await p.locator('button', { hasText: 'Open one-to-one' }).click()
        await p.waitForTimeout(460)
        await grab('Negotiation')
        await p.getByText('Test a fallback', { exact: true }).click()
        await p.waitForTimeout(360)
        await grab('MESO')
      }
    }
  }
  if (process.argv.includes('mobile')) {
    await p.locator('.brand').click()
    await p.waitForTimeout(1200)
    for (let [width, height] of [
      [1280, 720],
      [1024, 768],
      [390, 844],
    ]) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(850)
      await grab('size-' + width)
    }
  }
  if (errors.length) process.exitCode = 1
} finally {
  await b.close()
}
