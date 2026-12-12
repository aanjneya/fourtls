// Render the English captions into the picture for uploaders that strip subtitle tracks.
import { chromium } from '@playwright/test'
import { readFileSync, statSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const file = (path) => fileURLToPath(new URL(path, import.meta.url))
const master = file('../../../launch/build/Walter-V6-1080p.mp4')
const output = file('../../../launch/build/Walter-V6-Captioned-1080p.mp4')
const track = readFileSync(file('../../../launch/v6/Walter-V6.vtt'), 'utf8')
const font = readFileSync(
  file('../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'),
)
const time = (stamp) => stamp.split(':').reduce((value, s) => 60 * value + Number(s), 0)
const cues = track
  .trim()
  .split(/\n\n+/)
  .slice(1)
  .map((block) => {
    const [stamp, ...lines] = block.split('\n')
    const [a, , b] = stamp.split(' ')
    return { start: time(a), end: time(b), text: lines.join(' ') }
  })
const count = Number(
  execFileSync('ffprobe', [
    '-v',
    'error',
    '-select_streams',
    'v:0',
    '-show_entries',
    'stream=nb_frames',
    '-of',
    'csv=p=0',
    master,
  ]),
)
if (count !== 5712) throw new Error('Expected the 3:58 master before applying captions.')
const browser = await chromium.launch({ channel: 'chrome' })
const frames = []
try {
  const page = await browser.newPage()
  const strips = await page.evaluate(
    async ({ cues, font }) => {
      const face = new FontFace('Inter', 'url(data:font/woff2;base64,' + font + ')', { weight: '100 900' })
      document.fonts.add(await face.load())
      const canvas = document.createElement('canvas')
      canvas.width = 1920
      canvas.height = 96
      const c = canvas.getContext('2d')
      return [...cues, { text: '' }].map(({ text }) => {
        c.clearRect(0, 0, canvas.width, canvas.height)
        if (text) {
          // Caption area is outside the graph, receipt totals and the supplier modal.
          c.font = '530 40px Inter'
          c.textAlign = 'center'
          const w = Math.ceil(c.measureText(text).width) + 52
          const x = 960
          if (x + w / 2 > 1830 || x - w / 2 < 90) throw new Error('Review long cue: ' + text)
          c.fillStyle = 'rgba(0, 0, 0, .86)'
          c.beginPath()
          c.roundRect(x - w / 2, 8, w, 74, 13)
          c.fill()
          c.fillStyle = '#fff'
          c.fillText(text, x, 59)
        }
        return canvas.toDataURL('image/png').split(',')[1]
      })
    },
    { cues, font: font.toString('base64') },
  )
  const buffers = strips.map((data) => Buffer.from(data, 'base64'))
  for (let n = 0; n < count; n++) {
    const t = (n + 0.5) / 24
    frames.push(buffers.at(cues.findIndex((cue) => t >= cue.start && t < cue.end)))
  }
} finally {
  await browser.close()
}
// The narrow strip sits below the evidence, independent of player controls.
execFileSync(
  'ffmpeg',
  [
    '-loglevel',
    'error',
    '-y',
    '-i',
    master,
    '-f',
    'image2pipe',
    '-framerate',
    '24',
    '-c:v',
    'png',
    '-i',
    'pipe:0',
    '-filter_complex',
    '[0:v][1:v]overlay=0:950[out]',
    '-map',
    '[out]',
    '-map',
    '0:a',
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-crf',
    '18',
    '-maxrate',
    '12000k',
    '-bufsize',
    '24000k',
    '-colorspace',
    'bt709',
    '-color_primaries',
    'bt709',
    '-color_trc',
    'bt709',
    '-g',
    '48',
    '-c:a',
    'copy',
    '-movflags',
    '+faststart',
    output,
  ],
  { input: Buffer.concat(frames), stdio: ['pipe', 'ignore', 'inherit'] },
)
console.log(cues.length, 'cues written to', output, statSync(output).size, 'bytes')
