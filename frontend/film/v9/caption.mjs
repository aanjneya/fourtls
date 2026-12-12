// Render the English captions into the picture for uploaders that strip subtitle tracks.
import { chromium } from '@playwright/test'
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { join, resolve } from 'node:path'
const file = (path) => fileURLToPath(new URL(path, import.meta.url))
const work = resolve(process.argv[2])
const pending = file('../../../launch/build/Walter-V9-Captioned-new.mp4')
const output = file('../../../launch/build/Walter-V9-Captioned-1080p.mp4')
const track = readFileSync(file('../../../launch/v9/Walter-V9.vtt'), 'utf8')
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
const count = 238 * 24
const script = JSON.parse(readFileSync(file('../../../launch/v9/lines.json'), 'utf8'))
if (cues.length !== 96 || cues.map((cue) => cue.text).join(' ') !== script.map((line) => line[2]).join(' '))
  throw new Error('Review V9 timings against the approved takes.')
for (let i = 0; i < count; i++) {
  const path = join(work, 'frames', String(i).padStart(4, '0') + '.jpg')
  if (!existsSync(path)) throw new Error('Missing frame ' + path)
}
if (!existsSync(join(work, 'master.wav'))) throw new Error('Mix the V9 soundtrack first.')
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
  if (process.argv[3] === '--check') {
    const samples = join(work, 'subtitle-reference')
    mkdirSync(samples, { recursive: true })
    for (const [i, png] of buffers.slice(0, -1).entries()) writeFileSync(join(samples, i + '.png'), png)
  }
  for (let n = 0; n < count; n++) {
    const t = (n + 0.5) / 24
    frames.push(buffers.at(cues.findIndex((cue) => t >= cue.start && t < cue.end)))
  }
} finally {
  await browser.close()
}
if (process.argv[3] === '--check') {
  console.log(cues.length, 'cues checked across', frames.length, 'frames')
} else {
  // Start with the same full-range source frames as the clean master. Convert
  // once to Rec.709 before compositing the subtitle strip below the evidence.
  execFileSync(
    'ffmpeg',
    [
      '-loglevel',
      'error',
      '-y',
      '-framerate',
      '24',
      '-i',
      join(work, 'frames', '%04d.jpg'),
      '-f',
      'image2pipe',
      '-framerate',
      '24',
      '-c:v',
      'png',
      '-i',
      'pipe:0',
      '-i',
      join(work, 'master.wav'),
      '-filter_complex',
      '[0:v]scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p[base];[base][1:v]overlay=0:950:shortest=1[out]',
      '-map',
      '[out]',
      '-map',
      '2:a:0',
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-profile:v',
      'high',
      '-level',
      '4.1',
      '-pix_fmt',
      'yuv420p',
      '-crf',
      '15',
      '-maxrate',
      '30M',
      '-bufsize',
      '44M',
      '-colorspace',
      'bt709',
      '-color_primaries',
      'bt709',
      '-color_trc',
      'bt709',
      '-g',
      '48',
      '-force_key_frames',
      '6.5,10,15.2,19.5,25.5,30,33,36.5,46.5,55,61,65,78,84,94,98,103,109,119,124,130,135,140.5,145,150,156.5,160,167,176,178,181,183,186,190.5,193.5,198,202,205,210,218.25,234',
      '-c:a',
      'aac',
      '-b:a',
      '288k',
      '-movflags',
      '+faststart',
      '-metadata',
      'title=Walter | Keep the line running',
      '-metadata:s:a:0',
      'language=eng',
      '-t',
      '238',
      pending,
    ],
    { input: Buffer.concat(frames), stdio: ['pipe', 'ignore', 'inherit'] },
  )
  renameSync(pending, output)
  console.log(cues.length, 'cues written to', output, statSync(output).size, 'bytes')
}
