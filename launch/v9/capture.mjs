// See launch/PRODUCT.md for the two local services and private standalone build.
import assert from 'node:assert/strict'
import { accessSync, mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'

const [out, base, release] = process.argv.slice(2)
assert(
  out && /^http:\/\/127\.0\.0\.1:\d+$/.test(base) && release,
  'Usage: node launch/v9/capture.mjs STAGING_DIR http://127.0.0.1:5623 /path/to/private/Walter.html',
)
accessSync(release)
const { chromium } = createRequire(new URL('../../frontend/package.json', import.meta.url))(
  '@playwright/test',
)
async function local(path) {
  const res = await fetch(base + path, { redirect: 'error' })
  assert(res.ok, path + ' failed with HTTP ' + res.status)
  return res.json()
}
const { data: atlas } = await local('/api/atlas')
const state = await local('/api/state')
assert(atlas.offline && !state.archiveConnected && state.id === 3, 'Expected offline Acme and OS snapshot 3')
assert.equal(Object.keys(state.index).length, 432)
const roles = [
  ...state.suppliers.map((s) => [s.person, 'Supplier']),
  ...state.contacts.map((c) => [c.name, c.role]),
  ...atlas.employees.map((e) => [e.name, e.role]),
]

// Keep the app's typography and geometry. Mask personal details only during exposure.
function maskContacts(roles) {
  const undo = []
  function mask(node, key) {
    const original = node[key]
    let value = original
    for (const [name, role] of roles) if (name) value = value.replaceAll(name, role)
    value = value.replace(/\bRaj needs/g, 'Logistics needs').replace(/[\w.+-]+@[\w.-]+\.[a-z]+/gi, '••••')
    if (value !== original) {
      node[key] = value
      undo.push(() => {
        node[key] = original
      })
    }
  }
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (walk.nextNode()) mask(walk.currentNode, 'data')
  for (const field of document.querySelectorAll('textarea,input')) {
    mask(field, 'value')
    field.blur()
  }
  window.restoreContacts = () => undo.forEach((fn) => fn())
}

const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader', '--disable-background-networking'],
})
const frames = new Map()
const errors = []
async function capture(path, scale, sequence, width = 1536, height = 864) {
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: scale,
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  })
  page.setDefaultTimeout(20000)
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('response', (res) => {
    if (res.status() >= 400) errors.push([res.status(), res.url()])
  })
  await page.route('**/*', (route) => {
    const req = route.request()
    if (req.method() !== 'GET' || !req.url().startsWith(base + '/')) {
      errors.push([req.method(), req.url()])
      return route.abort()
    }
    // The standalone sourcing simulator references its Vite logo relative to the HTML.
    const pathname = new URL(req.url()).pathname
    if (pathname === '/Walter.html') return route.fulfill({ path: release, contentType: 'text/html' })
    if (/^\/acme-[\w-]+\.png$/.test(pathname)) return route.continue({ url: base + '/assets' + pathname })
    return route.continue()
  })
  const button = (name) => page.getByRole('button', { name, exact: true }).first()
  const center = (target) =>
    target.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  async function shot(key, target, expected) {
    await page.mouse.move(2, 2)
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(380)
    await page.evaluate(maskContacts, roles)
    // The film animates fixed crops. Flag layout drift before replacing any stills.
    const box = await target.boundingBox()
    assert(box, 'Missing target in ' + key)
    const bounds = [box.x, box.y, box.width, box.height].map((v) => Math.round(v * scale))
    assert(
      bounds.every((v, i) => Math.abs(v - expected[i]) <= 2),
      key + ' moved to ' + bounds.join(', '),
    )
    const png = await page.screenshot({ animations: 'disabled', caret: 'hide' })
    assert.equal(png.readUInt32BE(16), width * scale)
    assert.equal(png.readUInt32BE(20), height * scale)
    frames.set('os' + key + '.png', png)
    await page.evaluate(() => {
      window.restoreContacts()
      delete window.restoreContacts
    })
  }
  if (path.includes('#')) await page.goto('about:blank')
  await page.goto(base + path)
  await sequence({ page, button, center, shot })
  await page.close()
}

try {
  await capture(
    '/#paths/CMP-ECP-003',
    3.125,
    async ({ page, button, center, shot }) => {
      await page.waitForTimeout(1000) // Wait for the sourcing workspace to finish laying out its tabs.
      await button('Agent evidence').click()
      const guard = page.locator('.sourcingAgentGroup').filter({ hasText: 'Contract Guard' }).first()
      await guard.waitFor()
      await shot('nav', page.locator('header').first(), [0, 0, 3500, 234])
      await center(page.locator('.sourcingDetail').first())
      await guard.locator('summary').click()
      await guard.getByText('approval_policy_PP-07.pdf').waitFor()
      await center(guard)
      await shot('guard', guard, [1096, 1139, 2254, 472])
    },
    1120,
    880,
  )

  await capture('/?demo=1', 2.5, async ({ page, button, shot }) => {
    await button('Step 4').click()
    await button('Pause demo').click()
    await page.waitForTimeout(1000) // Allow the tour's automatic scroll to settle.
    const chart = page.locator('.flowChart').first()
    const decision = page.locator('.flowDecision')
    for (const [name, text] of [
      ['fourteen', '19,573 parts short'],
      ['seven', 'Covered by book stock'],
    ]) {
      if (name === 'seven') await button('7d').click()
      await decision.getByText(text).first().waitFor()
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await shot(name, chart, [545, 773, 2750, 600])
    }
  })

  for (const [key, scale, box] of [
    ['hold', 2.5, [1978, 707, 1645, 840]],
    ['split', 1.25, [989, 354, 822, 420]],
  ]) {
    await capture('/Walter.html#paths/paths', scale, async ({ page, button, shot }) => {
      await button('Move 20%').click()
      const impact = page.locator('.pathImpact').first()
      await impact.getByText('Hold the switch').waitFor()
      await impact
        .getByText(/ProRotor quoted rev B.*require rev C/)
        .first()
        .waitFor()
      await shot(key, impact, box)
      if (key === 'split') {
        await button('Review correction request').click()
        await shot('request', page.getByLabel('Quote request').first(), [645, 447, 631, 204])
      }
    })
  }

  await capture('/#assembly', 1.25, async ({ page, button, shot }) => {
    const impeller = button('Inspect Impeller')
    await impeller.waitFor()
    await page.waitForTimeout(2400) // Let WebGL finish the initial full pump view.
    await impeller.click()
    const finding = page.locator('.findingCard').filter({ hasText: 'PO 4500319000' })
    await finding.waitFor()
    await page.waitForTimeout(1200) // Finish the pump camera move before freezing the canvas.
    await shot('partfocus', finding, [1288, 473, 517, 128])
  })
  assert.deepEqual(errors, [])
  assert.equal(frames.size, 8)
  mkdirSync(out, { recursive: true })
  for (const [name, png] of frames) {
    const file = join(out, name)
    writeFileSync(file, png)
    console.log(file)
  }
} finally {
  await browser.close()
}
