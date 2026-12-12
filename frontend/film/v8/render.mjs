// node frontend/film/v8/render.mjs <working directory> [frames per step] [start second] [end second]
import { chromium } from '@playwright/test'
import { build } from 'vite'
import { fileURLToPath } from 'node:url'
import { writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
const [path, step = '1', start = '0', end = '238'] = process.argv.slice(2)
const dir = resolve(path),
  stride = Number(step)
const dst = join(dir, stride === 1 ? 'frames' : 'check')
mkdirSync(dst, { recursive: true })
// Freeze the edit and the modules for the entire export, independent of production HMR.
const local = (path) => fileURLToPath(new URL(path, import.meta.url))
const output = await build({
  configFile: false,
  root: local('../..'),
  logLevel: 'error',
  build: {
    target: 'esnext',
    write: false,
    lib: { entry: local('cut.ts'), formats: ['es'] },
  },
})
const script = (Array.isArray(output) ? output[0] : output).output.find((v) => v.type === 'chunk').code
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--disable-background-timer-throttling'],
})
try {
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
  })
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text().slice(0, 250))
  })
  page.on('pageerror', (err) => console.error(err))
  await page.route('**/__frames/**', (r) => {
    const f = new URL(r.request().url()).pathname.split('/__frames/')[1]
    if (!/^([a-z0-9]+\.(png|jpg|json)|stills\/[0-9]+\/[0-9]+\.jpg)$/.test(f)) return r.abort()
    const folder = f === 'earth.jpg' ? '../../../launch/build/v2/media' : '../../../launch/build/media'
    return r.fulfill({ path: join(local(folder), f) })
  })
  await page.route('http://film.local/', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<style>
 @font-face { font-family:'Inter Variable';src:url('/inter.woff2');font-weight:100 900 }
 @font-face { font-family:'IBM Plex Mono';src:url('/mono.woff2');font-weight:400 }
 </style>`,
    }),
  )
  await page.route('**/inter.woff2', (r) =>
    r.fulfill({
      path: local('../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'),
    }),
  )
  await page.route('**/mono.woff2', (r) =>
    r.fulfill({
      path: local('../../node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2'),
    }),
  )
  await page.route('**/film/cut.ts', (r) => r.fulfill({ contentType: 'text/javascript', body: script }))
  await page.goto('http://film.local/')
  await page.evaluate(async () => {
    await Promise.all([
      document.fonts.load('400 24px "IBM Plex Mono"'),
      document.fonts.load('500 40px "Inter Variable"'),
    ])
    const { build } = await import('/film/cut.ts')
    window.draw = await build()
  })
  const then = Date.now()
  for (let n = Math.round(+start * 24); n < Math.round(+end * 24); n += stride) {
    const f = join(dst, String(n).padStart(4, '0') + '.jpg')
    if (process.argv[6] === 'resume' && existsSync(f)) continue
    const encoded = await page.evaluate(
      async (n) => (await window.draw(n)).toDataURL('image/jpeg', 0.965).split(',')[1],
      n,
    )
    writeFileSync(f, Buffer.from(encoded, 'base64'))
    if (n % 120 === 0) console.log(n / 24 + 's', ((Date.now() - then) / 1000).toFixed(2) + 's elapsed')
  }
} finally {
  await browser.close()
}
