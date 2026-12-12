import { chromium } from 'playwright'
import { resolve } from 'node:path'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
const screen = { width: 1600, height: 1000 }
const b = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: [
    '--enable-unsafe-swiftshader',
    '--disable-background-networking',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
  ],
})
const errors = [],
  dir = resolve('../../work/live'),
  film = process.argv.includes('film')
const frozen = process.argv.includes('offline')
try {
  const ctx = await b.newContext({ viewport: screen, ...(film ? { recordVideo: { dir, size: screen } } : {}) })
  const p = await ctx.newPage()
  const file = film ? await p.video().path() : null
  const steps = []
  let start = Date.now()
  p.on('pageerror', (err) => {
    errors.push(err.message)
    console.log(err.message)
  })
  p.on('request', (req) => {
    if (req.method() !== 'GET') errors.push(req.method())
  })
  p.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 200))
  })
  const offlinePath = process.argv.find((arg) => arg.endsWith('.html')) || '../Walter.html'
  await p.goto(frozen ? 'file://' + resolve(offlinePath) : process.env.ROOM || 'http://127.0.0.1:5177/')
  await p.locator('.play').waitFor({ timeout: 5000 })
  await p.evaluate(() => document.fonts.ready)
  await p.waitForTimeout(380)
  await p.locator('.play').click()
  const count = await p.locator('.tourTrack button').count()
  assert.equal(count, 16)
  await p.evaluate(() => {
    window.timings = []
    const a = document.querySelector('audio')
    a.addEventListener('playing', () =>
      window.timings.push({ time: Date.now(), step: document.querySelector('.stepnum')?.textContent }),
    )
  })
  console.log('Recording', count, 'steps')
  for (let i = 0; i < count; i++) {
    if (!film && i) await p.locator('.tourTrack button').nth(i).click({ timeout: 5000 })
    await p.waitForFunction(
      (n) => Number(document.querySelector('.stepnum')?.textContent.split('/')[0]) === n,
      i + 1,
      { timeout: 11500 },
    )
    let time = Date.now()
    await p.waitForTimeout(film ? 2050 : 960)
    let item = await p.evaluate(() => {
      const node = document.querySelector('.spot') || document.querySelector('.ending')
      const r = node?.getBoundingClientRect(),
        a = document.querySelector('audio')
      return {
        title: document.querySelector('.tourCopy b').innerText,
        slot: [r?.top, r?.bottom, document.querySelector('.tour').getBoundingClientRect().top].map(Math.round),
        voice: [a.readyState, a.paused, a.currentTime.toFixed(2)],
        time: Date.now(),
        url: document.querySelector('.menu .current').innerText,
      }
    })
    item.time = time
    steps.push(item)
    console.log(i, item.title, item.slot, item.voice)
    if (
      item.slot[0] == null ||
      Number.isNaN(item.slot[0]) ||
      item.voice[1] ||
      item.voice[0] !== 4 ||
      Number(item.voice[2]) < 0.25
    )
      errors.push(i)
    if (i === 11) assert((await p.locator('.offerNumber').innerText()).includes('60,552'))
    if (i === 12) assert((await p.locator('.offerNumber').innerText()).includes('2.04m'))
    if (i === 7 && film) {
      await p.getByText('Planning can review these two lines.', { exact: false }).waitFor({ timeout: 3800 })
      await p.waitForTimeout(300)
    }
    await p.screenshot({ path: dir + '/t' + String(i).padStart(2, '0') + '.png' })
  }
  if (film) await p.waitForTimeout(6100)
  const timings = await p.evaluate(() => window.timings)
  if (!film) {
    await p.getByRole('button', { name: 'Pause demo' }).click()
    await p.waitForTimeout(130)
    assert(await p.locator('audio').evaluate((a) => a.paused))
    await p.getByRole('button', { name: 'Close demo' }).click()
    assert.equal(await p.locator('.tour').count(), 0)
  }
  await ctx.close()
  if (film) {
    await fs.writeFile(
      dir + '/timeline.json',
      JSON.stringify({ file, start, end: Date.now(), steps, timings }, null, 2),
    )
    console.log(file)
  }
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
