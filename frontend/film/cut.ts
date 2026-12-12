import * as T from 'three'
import { createPhysical, type PhysicalShot } from '../src/launch/physical'
import { industrial } from './industrial'
import { drawForecast } from './forecast'
import { drawSignals } from './signals'
import { fingerprint } from './fingerprint'
import { prediction } from './prediction'
import { createPlanes } from './planes'
import { sheet, picture, local, label, bead, mint, amber, white, s, mix, gate, W, H } from './ink'
import {
  camera,
  hover,
  scan,
  metric,
  dates,
  letter,
  modelChange,
  hours,
  type Box,
  type Key,
} from './tracking'

export async function build() {
  const c = sheet()
  const renderer = new T.WebGLRenderer({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  })
  renderer.setSize(W, H, false)
  const physical = createPhysical(renderer)
  const names =
    'osoverview osfindings osconfirmation osorders osprofile osontime oshistory osdelivery oslearning ospart osseven osfourteen ossplit osrequest ready process ran decision notice'.split(
      ' ',
    )
  const img: Record<string, HTMLImageElement> = {}
  await Promise.all(
    names.map(async (n) => {
      img[n] = await picture(n + '.png')
    }),
  )
  const os: Record<string, Record<string, Box>> = await (await fetch('/__frames/oslayout.json')).json()
  const ui: Record<string, Box> = await (await fetch('/__frames/layout.json')).json()
  const shot = (name: PhysicalShot, q: number) => {
    renderer.setClearColor(0, 1)
    physical.draw(name, q)
    return renderer.domElement
  }
  const pump = sheet()
  pump.drawImage(shot('pump', 0), 0, 0)
  const planes = createPlanes(renderer, img.osfindings, img.decision, pump.canvas, pump.canvas)
  const wide = (t: number): Key => [t, 960, 540, 1]
  return async (n: number) => {
    const t = n / 24
    c.fillStyle = '#000'
    c.fillRect(0, 0, W, H)
    const take = (name: string, path: Key[], motion?: (z: number) => void, dark = false, free = false) => {
      camera(
        c,
        t,
        path,
        (z) => {
          c.drawImage(img[name], 0, 0, W, H)
          motion?.(z)
        },
        dark ? '#000' : '#f5f6f9',
        !free,
      )
    }
    if (t < 5.2) {
      c.drawImage(industrial('plant', t / 5.2), 0, 0)
      metric(c, t, 0.19, 5.16, '43,500 impellers', 'RECEIPT 5000413552     /     11 NOV 2026')
    } else if (t < 12.4) dates(c, img.osconfirmation, t)
    else if (t < 16.48) {
      take('osoverview', [[12.4, 540, 565, 1.58], [14.68, 711, 590, 1.21], wide(16.48)], (z) =>
        hover(c, t, 16.33, os.overview.impeller, z, [904, 563]),
      )
    } else if (t < 21.5) {
      planes(c, (t - 16.48) / 5.02)
    } else if (t < 27) {
      c.drawImage(shot('pump', (t - 21.5) / 5.5), 0, 0)
      metric(c, t, 21.88, 26.61, 'One day gathering evidence', 'FELIX    /    ACME PURCHASING INTERVIEW')
    } else if (t < 31.4) letter(c, t, img.notice)
    else if (t < 35.34) {
      take(
        t < 32.3 ? 'ready' : t < 33.36 ? 'process' : 'ran',
        [
          [31.4, 944, 548, 1.044],
          [32.29, 490, 574, 1.39],
          [33.17, 580, 569, 1.35],
          [33.87, 1426, 522, 1.68],
          [35.34, 1451, 535, 2.1],
        ],
        (z) => {
          hover(c, t, 32.24, ui.run, z, [731, 561])
          scan(c, t, 33.66, 35.35, { x: 1170, y: 493, width: 579, height: 119 }, mint)
        },
        true,
        true,
      )
      // Shade the secondary navigation as the camera travels to the audit.
      // Keep the 6% and the unchanged order above the subtitle band.
      local(c, s(33.18, 33.59, t), () => {
        const g = c.createLinearGradient(0, 756, 0, 947)
        g.addColorStop(0, '#00000000')
        g.addColorStop(1, '#000000')
        c.fillStyle = g
        c.fillRect(0, 756, W, H - 756)
      })
      local(c, gate(t, 31.5, 33.3, 0.22), () => {
        c.fillStyle = '#111'
        c.fillRect(871, 865, 590, 66)
        label(c, 'Recorded agent run  ·  Time compressed', 1166, 896, 29, white, 'center')
      })
    } else if (t < 37.13) {
      take(
        'osorders',
        [
          [35.34, 876, 327, 1.56],
          [37.13, 909, 318, 1.79],
        ],
        () => scan(c, t, 35.43, 37.13, os.orders.order),
      )
      local(c, gate(t, 35.34, 37.13, 0.18), () => {
        const g = c.createLinearGradient(0, 546, 0, 800)
        g.addColorStop(0, '#00000000')
        g.addColorStop(0.75, '#000000ed')
        g.addColorStop(1, '#000')
        c.fillStyle = g
        c.fillRect(0, 546, W, 534)
      })
      metric(c, t, 35.36, 37.12, '44,000 × CNY 6.46', 'OPEN ORDER    /    4500319000   ·   LINE 2')
    } else if (t < 40.32) {
      take(
        t < 38.16 ? 'osprofile' : 'osontime',
        [
          [37.13, 881, 444, 1.11],
          [38.67, 946, 527, 1.73],
          [40.32, 992, 437, 1.98],
        ],
        (z) => {
          hover(c, t, 38.17, os.profile.onTime, z, [639, 665], false)
          hover(c, t, 40.23, os.profile.history, z, [1020, 619])
        },
      )
    } else if (t < 44) {
      const drift = 189 * s(40.57, 41.49, t)
      camera(
        c,
        t,
        [
          [40.32, 992, 439, 1.98],
          [41.45, 1136, 860, 1.4],
          [42.62, 1361, 914, 1.84],
          [43.68, 1511, 919, 2.52],
          [44, 1550, 932, 5.45],
        ],
        () => {
          c.drawImage(img.oshistory, 0, 0, W, H)
          const r = os.delivery.matched
          // The two captured table states are three rows apart. Composite the rows
          // inside the original scroller, leaving its header and navigation intact.
          c.save()
          c.beginPath()
          c.rect(r.x, 586, r.width, 494)
          c.clip()
          c.drawImage(img.oshistory, 0, -drift, W, H)
          c.beginPath()
          c.rect(r.x, 586 + 189 - drift, r.width, 500)
          c.clip()
          c.drawImage(img.osdelivery, 0, 189 - drift, W, H)
          scan(c, t, 41.49, 43.89, r)
          c.restore()
        },
        '#f5f6f9',
      )
    } else if (t < 62) {
      fingerprint(c, t - 44)
      local(c, s(61.72, 62, t), () => {
        c.fillStyle = white
        c.fillRect(0, 0, W, H)
      })
    } else if (t < 68) {
      take(
        'oslearning',
        [
          [62, 857, 544, 1.01],
          [63.63, 671, 642, 1.47],
          [65.32, 1350, 632, 1.7],
          [67.36, 1310, 693, 1.85],
          [68, 1290, 691, 2.46],
        ],
        () => scan(c, t, 64.57, 67.82, { x: 1004, y: 551, width: 525, height: 45 }),
      )
    } else if (t < 87) prediction(c, t - 68)
    else if (t < 107.05) {
      const u = t - 87
      // Follow the same impeller from the model into the route. Stay closer on the
      // probability arcs, then pull back as the risk ceiling is applied.
      const a = u < 9 ? 5.35 + u * 0.88 : u < 14 ? 13.27 + (u - 9) * 1.62 : 21.37 + (u - 14) * 1.3
      camera(
        c,
        t,
        [
          wide(87),
          [89.8, 974, 508, 1.047],
          [92.4, 940, 530, 1.03],
          [95.55, 961, 507, 1.089],
          [96.59, 905, 460, 1.079],
          [99.7, 966, 543, 1.102],
          [102.11, 873, 528, 1.02],
          [103.62, 950, 493, 0.959],
          [105.47, 997, 492, 1.021],
          [107.05, 1031, 499, 1.061],
        ],
        () => drawSignals(c, a),
      )
    } else if (t < 112.4) {
      c.drawImage(industrial('port', (t - 107.05) / 5.35), 0, 0)
      metric(c, t, 107.32, 112.34, 'Yantian', 'BOTH SUPPLIERS    /    ONE PORT', amber)
    } else if (t < 119.5) {
      take(
        t < 114.2 ? 'ospart' : t < 117.7 ? 'osseven' : 'osfourteen',
        [
          [112.4, 934, 516, 1.22],
          [114.17, 960, 498, 1.019],
          [115.02, 712, 740, 1.434],
          [117.55, 664, 819, 1.55],
          [119.5, 524, 849, 1.89],
        ],
        (z) => {
          hover(c, t, 114.12, os.part.test, z, [999, 494])
          hover(c, t, 117.64, os.seven.fourteen, z, [570, 772])
          scan(c, t, 114.81, 117.64, { x: 123, y: 783, width: 542, height: 103 })
          scan(c, t, 117.73, 119.54, { x: 123, y: 783, width: 542, height: 103 }, '#b9460b')
          if (t < 114.2)
            for (let i = 0; i < 8; i++) {
              const p = ((t - 112.4) * 0.69 + i * 0.25) % 1
              bead(c, 658 + 181 * p, mix(i < 4 ? 461 : 610, 533, s(0, 1, p)), 6, '#267961')
            }
        },
      )
    } else if (t < 129.5) {
      camera(
        c,
        t,
        [
          [119.5, 939, 506, 1.021],
          [122.74, 920, 516, 1.035],
          [124.81, 990, 543, 0.966],
          [127.21, 968, 523, 1.037],
          [129.5, 977, 495, 1],
        ],
        () => drawForecast(c, (t - 119.5) * 1.59),
      )
    } else if (t < 138.5) {
      const u = (t - 129.5) / 9
      // Return through the impeller. Lock the revision to its drawing, then
      // release the whole assembly as the quote is withdrawn.
      c.drawImage(shot('return', u), 375 - 290 * s(0.65, 1, u), 0)
      modelChange(c, t)
    } else if (t < 142.29) {
      take(
        'ossplit',
        [
          [138.5, 1368, 476, 1.95],
          [140.11, 1311, 548, 1.66],
          [141, 957, 544, 1.081],
          [142.29, 1381, 815, 1.53],
        ],
        (z) => {
          scan(c, t, 138.6, 140.8, { x: 1016, y: 408, width: 630, height: 131 })
          hover(c, t, 142.17, os.sourcing.request, z, [1202, 610])
        },
      )
    } else if (t < 148.5) {
      take(
        'osrequest',
        [
          [142.29, 966, 532, 1.058],
          [143.28, 952, 542, 1.55],
          [145, 961, 545, 1.72],
          [146.82, 972, 555, 1.79],
          [148.5, 959, 567, 1.53],
        ],
        () => {
          scan(c, t, 144.08, 146.98, { x: 657, y: 488, width: 594, height: 44 })
          scan(c, t, 145.18, 147.85, { x: 657, y: 563, width: 421, height: 22 })
          scan(c, t, 146.23, 148.5, { x: 644, y: 672, width: 471, height: 30 }, '#95410a')
        },
      )
    } else if (t < 153.8) {
      const u = (t - 148.5) / 5.3
      c.drawImage(industrial(u < 0.5 ? 'line' : 'part', u), 0, 0)
      // The factory inspection closes the buyer's record. Follow the center
      // part into the same mint-and-copper scale used in the profile.
      metric(c, t, 148.72, 153.76, 'The next receipt', 'ORDER    /    QUANTITY    /    DELIVERY DATE')
      local(c, gate(t, 151.14, 153.78, 0.44), () => {
        c.translate(964, 530 - 74 * s(151.6, 153.8, t))
        c.rotate(u * 1.5)
        for (let i = 0; i < 32; i++) {
          c.rotate(Math.PI / 16)
          const r = 330 + 32 * Math.cos(u * 6)
          c.fillStyle = i < 32 * s(151.11, 152.91, t) ? mint : '#ffffff72'
          c.fillRect(-3, -r, 6, i % 4 ? 18 : 32)
        }
      })
    } else if (t < 162.36) {
      const u = (t - 153.8) / 8.56
      c.drawImage(industrial('swoop', u), 0, 0)
      metric(c, t, 153.85, 162.36, '€490 per plant, per month', 'PROPOSED PILOT    /    MOTOR PLANTS')
      local(c, gate(t, 159.42, 162.33, 0.4), () => {
        const p = s(159.42, 159.98, t)
        label(c, 'Suppliers reply free', 1170 + 56 * (1 - p), 765, 54, mint)
      })
    } else if (t < 171) {
      const q = (t - 162.36) / 8.64
      c.drawImage(shot('hero', q), 365, 0)
      local(c, s(170.19, 170.96, t), () => {
        c.fillStyle = '#000'
        c.fillRect(0, 0, W, H)
      })
      hours(c, t)
    } else {
      local(c, s(171, 171.35, t) * (1 - s(173.66, 174, t)), () => {
        c.translate(960, 540)
        const k = 0.95 + 0.077 * s(171, 174, t)
        c.scale(k, k)
        label(c, 'Walter', 65, 0, 133, white, 'center', 600)
        c.translate(-302, -56)
        c.scale(3.12, 3.12)
        c.fillStyle = white
        c.fill(
          new Path2D(
            'M1 6a2 2 0 0 1 2-2h6l6 19 5-15a5 5 0 0 1 5-4h3l-9 26a4 4 0 0 1-4 3h-4z M22 25l4-12 3 10 5-17a3 3 0 0 1 3-2h5l-9 26a4 4 0 0 1-4 3h-4z',
          ),
        )
      })
    }
    return c.canvas
  }
}
