import { expect, test, type Page } from '@playwright/test'
import { existsSync, readFileSync } from 'node:fs'
import type { LaunchProof } from '../../API_CONTRACT'

const saved: LaunchProof = JSON.parse(
  readFileSync(new URL('../src/launch/proof.json', import.meta.url), 'utf8'),
)
const mobile = { width: 390, height: 844 }
const desktop = { width: 1280, height: 720 }
const launch = '/?launch=1'
const proofPath = '/api/launch/proof'

async function fits(page: Page) {
  await page.evaluate(() => document.fonts.ready)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize()!.width)
}

test('workspace to a fresh Acme run, buyer decision and unsent question', async ({ page }) => {
  test.setTimeout(115_000)
  await page.setViewportSize(desktop)
  const writes: string[] = []
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname
    if (request.method() !== 'GET' && path !== '/api/atlas/handoff') writes.push(path)
  })
  await page.goto('/')
  await page.getByRole('link', { name: 'Walter launch film' }).click()
  await expect(page.getByRole('heading', { name: /switch suppliers/i })).toBeVisible()
  await expect(page.locator('.wl-sheet')).toContainText('CNY 6.85')
  await fits(page)
  await page.getByRole('button', { name: 'Inspect agent run' }).click()
  const sheet = page.locator('.wl-sheet')
  await expect(sheet).toContainText('Saved run')
  const response = page.waitForResponse((r) => r.url().endsWith(proofPath), { timeout: 100_000 })
  await page.getByRole('button', { name: 'Run agents again' }).click()
  await expect(page.getByRole('button', { name: /Running agents/ })).toBeDisabled()
  const result = await response
  expect(result.ok()).toBe(true)
  expect(result.request().postData()).toBeNull()
  const { data } = await result.json()
  expect(data.order).toEqual(saved.order)
  expect(data.letter.sha256).toBe(saved.letter.sha256)
  await expect(sheet).toContainText('Run complete')
  await expect(sheet).toContainText(saved.letter.file)
  await expect(sheet).toContainText('4500319000 / 2 unchanged')
  if (data.portal) await expect(sheet).toContainText('Withdrawn advice')
  await page.getByRole('button', { name: 'See decision' }).click()
  await expect(sheet).toContainText(data.portal ? 'Revision mismatch' : 'Price under review')
  await expect(sheet).toContainText('CNY 6.46 each')
  await expect(sheet).toContainText('Nothing sent')
  await page.getByRole('button', { name: 'Review draft' }).click()
  await expect(sheet).toContainText(saved.draft)
  await expect(sheet).toContainText('Unsent')
  await page.getByRole('link', { name: 'Open negotiation workspace' }).click()
  await expect(page.getByRole('dialog', { name: 'Walter negotiation' })).toBeVisible()
  expect(writes).toEqual([proofPath])
})

test('mobile snapshot without the later portal file cannot claim a revision check', async ({ page }) => {
  await page.setViewportSize(mobile)
  await page.route('**' + proofPath, (route) =>
    route.fulfill({ json: { ok: true, data: { ...saved, portal: null } } }),
  )
  await page.goto('/')
  await page.getByRole('link', { name: 'Walter launch film' }).click()
  await page.getByRole('button', { name: 'Agent run', exact: true }).click()
  await page.getByRole('button', { name: 'Run agents again' }).click()
  await expect(page.locator('.wl-sheet')).toContainText('Later portal file absent')
  await fits(page)
  await page.getByRole('button', { name: 'Compare' }).click()
  await page.getByRole('button', { name: 'Supplier', exact: true }).click()
  await expect(page.locator('.wl-sheet')).toContainText(saved.draft)
  await expect(page.locator('.wl-sheet')).not.toContainText(/revision [BC]|CNY|Guangzhou/)
  await fits(page)
  await page.getByRole('button', { name: 'Review decision' }).click()
  await expect(page.locator('.wl-sheet')).toContainText('Price under review')
  await expect(page.locator('.wl-sheet')).not.toContainText('ECN-2026-118')
  await fits(page)
  await page.getByRole('link', { name: 'Workspace', exact: true }).click()
  await expect(page.locator('nav')).toBeVisible()
  await fits(page)
})

test('failed replay and missing video leave saved evidence accessible', async ({ page }) => {
  await page.setViewportSize(mobile)
  await page.route('**' + proofPath, (route) =>
    route.fulfill({ status: 503, json: { detail: 'Unavailable' } }),
  )
  await page.route('**/launch/Walter.mp4', (route) => route.abort())
  await page.goto(launch)
  await page.getByRole('button', { name: /Play full film/ }).click()
  await expect(page.getByRole('alert')).toContainText('Film unavailable')
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.getByRole('button', { name: 'Inspect agent run' }).click()
  await page.getByRole('button', { name: 'Run agents again' }).click()
  await expect(page.getByRole('alert')).toContainText('Showing saved evidence')
  await expect(page.locator('.wl-sheet')).toContainText('Saved run')
  await expect(page.getByRole('button', { name: 'Run agents again' })).toBeEnabled()
  await page.getByRole('button', { name: 'See decision' }).click()
  await expect(page.locator('.wl-sheet')).toContainText('Existing order unchanged')
  await fits(page)
})

for (const viewport of [desktop, mobile]) {
  test('saved risk signals and port closure at ' + viewport.width, async ({ page }) => {
    await page.setViewportSize(viewport)
    const calls: string[] = []
    page.on('request', (r) => {
      if (new URL(r.url()).pathname.startsWith('/api/')) calls.push(r.url())
    })
    await page.goto(launch)
    await page.getByRole('button', { name: 'Signals' }).click()
    const toggle = page.getByRole('switch', { name: 'Include simulated Polymarket odds' })
    const signals = page.locator('.wl-signals')
    await expect(toggle).toBeChecked()
    await expect(signals).toContainText('44 / 100 risk points')
    await expect(signals).toContainText('24 external · cap 24')
    await expect(signals).toContainText('42,000 rotors')
    await toggle.click()
    await expect(toggle).not.toBeChecked()
    await expect(signals).toContainText('38.1 / 100 risk points')
    await expect(signals).toContainText('18.1 external · cap 24')
    const controls = page.getByRole('group', { name: 'Port closure' })
    const sheet = page.locator('.wl-sheet')
    await expect(sheet).toContainText('19,573 short')
    await expect(sheet).toContainText('82,627 on hand')
    await controls.getByRole('button', { name: '7 days' }).click()
    await expect(sheet).toContainText('31,527 left')
    await expect(sheet).toContainText('Book stock covers this period')
    await fits(page)
    await controls.getByRole('button', { name: '21 days' }).click()
    await expect(sheet).toContainText('70,673 short')
    await controls.getByRole('button', { name: '14 days' }).click()
    await expect(sheet).toContainText('19,573 short')
    await expect(sheet).toContainText('Ask for a backup route')
    await expect(signals).toContainText('38.1 / 100 risk points')
    await toggle.click()
    await expect(signals).toContainText('44 / 100 risk points')
    await expect(page.getByRole('button', { name: /Play full film/ })).toContainText('4:58')
    await fits(page)
    expect(calls).toEqual([])
  })

  test('compare timing, cost and supplier questions at ' + viewport.width, async ({ page }) => {
    await page.setViewportSize(viewport)
    const writes: string[] = []
    page.on('request', (request) => {
      if (request.method() !== 'GET') writes.push(request.url())
    })
    await page.goto(launch)
    await page.getByRole('button', { name: 'Compare' }).click()
    const group = page.getByRole('group', { name: 'Perspective' })
    const sheet = page.locator('.wl-sheet')
    const selected = group.getByRole('button', { pressed: true })
    await expect(selected).toHaveText('Time')
    await expect(sheet).toContainText(saved.sharedPort)
    await expect(sheet).toContainText('Dongguan · 70 days on file')
    await expect(sheet).toContainText('19 of 28 matched lines on time')
    await expect(sheet).toContainText('Guangzhou · 56 days on file')
    await expect(sheet).toContainText('24 of 30 matched lines on time')
    await fits(page)

    await group.getByRole('button', { name: 'Cost' }).click()
    await expect(selected).toHaveText('Cost')
    await expect(sheet).toContainText('Internal only')
    await expect(sheet).toContainText('CNY 6.46')
    await expect(sheet).toContainText('Increase if accepted')
    await expect(sheet).toContainText('CNY 17,160')
    await fits(page)

    await group.getByRole('button', { name: 'Supplier' }).click()
    await expect(selected).toHaveText('Supplier')
    await expect(sheet).toContainText('Unsent')
    await expect(sheet).toContainText('Can you quote revision C?')
    await expect(sheet).toContainText('Your quotation covers revision B.')
    await expect(sheet).toContainText('Peer benchmark withheld')
    await expect(sheet).not.toContainText(/CNY|Dongguan|matched lines|days on file|17,160/)
    await fits(page)
    await page.getByRole('button', { name: 'Review decision' }).click()
    await expect(sheet).toContainText('Revision mismatch')
    expect(writes).toEqual([])
  })

  test('film playback, captions and return to decision at ' + viewport.width, async ({ page }) => {
    test.skip(
      !existsSync(new URL('../public/launch/Walter.mp4', import.meta.url)),
      'Render the local film first',
    )
    await page.setViewportSize(viewport)
    await page.goto(launch)
    const trace = page.getByRole('button', { name: 'Trace the decision' })
    const dialog = page.getByRole('dialog', { name: 'Walter launch film' })
    const video = page.locator('.wl-player video')
    await trace.click()
    await expect(dialog).toBeVisible()
    await expect(page.getByLabel('Close film')).toBeFocused()
    await page.keyboard.press('Space')
    await expect(video).toHaveJSProperty('paused', true)
    await expect(video).toHaveJSProperty('controls', true)
    await expect(video).toHaveJSProperty('videoWidth', 1920)
    await expect(video).toHaveJSProperty('videoHeight', 1080)
    const duration = await video.evaluate((v: HTMLVideoElement) => v.duration)
    expect(Math.abs(duration - 298)).toBeLessThan(0.5)
    const at = await video.evaluate((v: HTMLVideoElement) => v.currentTime)
    expect(at).toBeGreaterThan(3.5)
    await page.keyboard.press('ArrowRight')
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeCloseTo(at + 5, 1)
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(trace).toBeFocused()
    await page.getByRole('button', { name: /Play full film/ }).click()
    await expect(dialog).toBeVisible()
    await expect(video).toHaveJSProperty('paused', false)
    const start = await video.evaluate((v: HTMLVideoElement) => {
      v.textTracks[0].mode = 'showing'
      return v.currentTime
    })
    expect(start).toBeLessThan(3)
    await expect
      .poll(() => video.evaluate((v: HTMLVideoElement) => v.textTracks[0].cues?.length))
      .toBeGreaterThan(0)
    const captions = await video.evaluate((v: HTMLVideoElement) => {
      const { language, kind, cues } = v.textTracks[0]
      return {
        language, kind,
        cues: Array.from(cues!, c => ({ start: c.startTime, end: c.endTime, text: (c as VTTCue).text })),
      }
    })
    expect(captions.language).toBe('en')
    expect(captions.kind).toBe('captions')
    expect(captions.cues.every((c, i, all) =>
      c.start >= (all[i - 1]?.end ?? 0) && c.start < c.end && c.end <= duration,
    )).toBe(true)
    const script: [number, number, string][] = JSON.parse(
      readFileSync(new URL('../../launch/lines.json', import.meta.url), 'utf8'),
    )
    const spoken = captions.cues.filter(c => !c.text.startsWith('[')).map(c => c.text).join(' ')
    expect(spoken.replace(/\s+/g, ' ')).toBe(script.map(line => line[2]).join(' '))
    if (viewport === desktop) {
      await video.evaluate((v: HTMLVideoElement) => v.requestFullscreen())
      await expect.poll(() => page.evaluate(() => document.fullscreenElement?.tagName)).toBe('VIDEO')
    }
    await video.evaluate((v: HTMLVideoElement) => {
      v.currentTime = v.duration - 0.4
    })
    await expect(dialog).toBeHidden()
    await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false)
    await expect(page.getByRole('button', { name: 'Decision', exact: true })).toBeFocused()
    await expect(page.locator('.wl-sheet')).toContainText('Nothing sent')
    await fits(page)
  })
}
