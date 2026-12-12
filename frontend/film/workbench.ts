import {
  type Ctx,
  s,
  mix,
  local,
  gate,
  cursor,
  white,
  mint,
  amber,
  code,
  label,
  line,
  bead,
  picture,
  W,
  H,
} from './ink'
import proof from '../src/launch/proof.json'
import evidence from '../src/launch/intelligence.json'

type Box = { x: number; y: number; width: number; height: number }
type Position = [number, number, number, number]
type Layout = Record<string, Record<string, Box>>
const mid = (r: Box) => [r.x + r.width * 0.51, r.y + r.height * 0.54] as const
const rect = (x: number, y: number, width: number, height: number) => ({ x, y, width, height })
const target = (c: Ctx, b: Box, t: number, from: number, to: number, color = '#5f5f5f') => {
  local(c, gate(t, from, to, 0.23), () => {
    c.beginPath()
    c.roundRect(b.x - 6, b.y - 5, b.width + 12, b.height + 10, 9)
    c.fillStyle = color + '0d'
    c.fill()
    c.strokeStyle = color
    c.lineWidth = 2.4
    const l = 2 * (b.width + b.height + 25)
    c.setLineDash([Math.max(0.1, l * s(from, from + 0.44, t)), l])
    c.stroke()
  })
}
function click(c: Ctx, t: number, at: number, b: Box, scale: number, x0?: number, y0?: number) {
  const [x, y] = mid(b),
    q = s(at - 1.24, at - 0.14, t)
  local(c, gate(t, at - 1.3, at + 0.39, 0.21), () => {
    c.translate(mix(x0 ?? x - 323, x, q), mix(y0 ?? y + 103, y, q) - Math.sin(q * Math.PI) * 74)
    c.scale(1 / scale, 1 / scale)
    cursor(c, 0, 0, s(at, at + 0.34, t))
  })
}
function overlay(c: Ctx, t: number, from: number, to: number, x: number, y: number, txt: string) {
  local(c, gate(t, from, to, 0.32), () => {
    const size = 28
    c.font = '510 ' + size + 'px "Inter Variable"'
    const w = c.measureText(txt).width + 86
    c.translate(x, y + 15 * (1 - s(from, from + 0.35, t)))
    c.fillStyle = '#080808f2'
    c.beginPath()
    c.roundRect(0, -29, w, 58, 29)
    c.fill()
    bead(c, 29, 0, 6, mint)
    label(c, txt, 52, 0, size, white, 'left', 510)
  })
}

// The browser shots supply every control and value. The camera and focus rings track
// measured viewport positions, so they also survive when captures are regenerated.
export async function workbench() {
  const names =
    'osoverview osfindings osorders osrotorfindings osassignment osconnected ospart osfourteen osseven osdraft osapproval oscontracts ossplit osrequest osevidence oslearning plan short covered double allocate allocated vague volume profile private'.split(
      ' ',
    )
  const images: Record<string, HTMLImageElement> = {}
  await Promise.all(
    names.map(async (name) => {
      images[name] = await picture(name + '.png')
    }),
  )
  const boxes: Layout = await (await fetch('/__frames/oslayout.json')).json()
  const action: Record<string, Box> = await (await fetch('/__frames/actions.json')).json()
  const sheetBounds = action
  const render = async (c: Ctx, t: number) => {
    const shot = async (name: string, path: Position[], mark?: (zoom: number) => void) => {
      const a = path.filter((p) => p[0] <= t).at(-1) ?? path[0],
        b = path.find((p) => p[0] > t) ?? a
      const q = a === b ? 0 : s(a[0], b[0], t)
      const x = mix(a[1], b[1], q),
        y = mix(a[2], b[2], q),
        z = mix(a[3], b[3], q)
      const im = images[name] ?? (await picture(name + '.png'))
      c.save()
      if (name === 'plan') {
        // Lift the last row away from the caption safe area during the push-in.
        const lift = gate(t, 145.8, 150.4, 1.26) * 213
        c.fillStyle = '#f9f9f9'
        c.fillRect(0, 0, W, H)
        c.translate(0, -lift)
      }
      c.translate(
        Math.min(0, Math.max(W * (1 - z), 960 - x * z)),
        Math.min(0, Math.max(H * (1 - z), 540 - y * z)),
      )
      c.scale(z, z)
      c.drawImage(im, 0, 0, W, H)
      mark?.(z)
      c.restore()
    }
    const wide = (at: number): Position => [at, 960, 540, 1]
    const profileFocus = (name: string, start: number, duration: number) => {
      const im = images[name],
        b = sheetBounds[name]
      const q = s(start, start + 0.74, t)
      c.drawImage(im, 0, 0, W, H)
      local(c, q, () => {
        c.filter = 'blur(18px)'
        c.drawImage(im, -40, -23, W + 80, H + 46)
        c.filter = 'none'
        c.fillStyle = '#000000aa'
        c.fillRect(0, 0, W, H)
      })
      const z = 1 + q * (Math.min(1.46, 805 / b.height) - 1 + 0.035 * s(start, start + duration, t))
      const x = mix(b.x, (W - b.width * z) / 2, q),
        y = mix(b.y, (H - b.height * z) / 2 - 25, q)
      local(c, 1, () => {
        c.beginPath()
        c.roundRect(x, y, b.width * z, b.height * z, 30 * z)
        c.clip()
        const ratio = im.width / W
        c.drawImage(
          im,
          b.x * ratio,
          b.y * ratio,
          b.width * ratio,
          b.height * ratio,
          x,
          y,
          b.width * z,
          b.height * z,
        )
      })
    }
    if (t < 4.13) {
      await shot('osoverview', [wide(0), [1.9, 820, 510, 1.065], wide(3.83)], (z) => {
        click(c, t, 4, boxes.overview.impeller, z, 1050, 821)
      })
    } else if (t >= 43.65 && t < 48) {
      await shot(
        'osorders',
        [
          [43.65, 960, 469, 1.25],
          [44.92, 836, 337, 1.96],
          [47.95, 836, 339, 2.025],
        ],
        () => {
          target(c, rect(472, 271, 620, 148), t, 44.32, 47.94, '#058579')
        },
      )
      overlay(
        c,
        t,
        44.41,
        47.97,
        240,
        764,
        proof.order.quantity.toLocaleString('en-US') +
          ' impellers    /    CNY ' +
          proof.order.after.toFixed(2) +
          ' each    /    Order unchanged',
      )
    } else if (t >= 88 && t < 93) {
      if (t < 89.02)
        await shot('osrotorfindings', [wide(88), [89, 1430, 578, 1.38]], (z) =>
          click(c, t, 88.97, boxes.rotorfindings.mismatch, z, 1090, 423),
        )
      else
        await shot(
          'osassignment',
          [wide(89), [89.88, 960, 437, 1.72], [91.21, 960, 446, 1.76], [92.93, 960, 525, 1.66]],
          () => {
            target(c, rect(472, 296, 779, 46), t, 89.58, 91.78, '#c45b1a')
            target(c, rect(472, 572, 291, 90), t, 91.74, 93, '#008875')
          },
        )
      overlay(c, t, 89.46, 92.91, 1054, 824, '11 Dec records    /    42,000 rotors outstanding')
    } else if (t >= 93 && t < 98.6) {
      await shot('osassignment', [
        [93, 960, 525, 1.66],
        [98.6, 960, 456, 1.55],
      ])
      local(c, s(93, 93.39, t), () => {
        c.fillStyle = '#000000fc'
        c.fillRect(0, 0, W, H)
        c.translate(236, 212 + 110 * (1 - s(93, 93.49, t)))
        code(c, 'GUANGZHOU PROROTOR     /     ' + evidence.rotor.shipment, 0, 0, mint, 'left', 26)
        line(c, 0, 65, 1446, 65, '#8bdac663', 2)
        const cn = evidence.alert.chinese
        c.fillStyle = white
        c.font = '500 65px "PingFang SC", sans-serif'
        const n = Math.floor(s(93.19, 95.26, t) * cn.length)
        c.fillText(cn.slice(0, n), 0, 219)
        if (t < 95.65) c.fillRect(c.measureText(cn.slice(0, n)).width + 6, 161, 4, 67)
        let rest = evidence.alert.english.replace(/^c/, 'C'),
          rows: string[] = []
        while (rest.length > 60) {
          const j = rest.lastIndexOf(' ', 60)
          rows.push(rest.slice(0, j))
          rest = rest.slice(j + 1)
        }
        rows.push(rest)
        rows.forEach((v, i) =>
          local(c, s(94.12 + i * 0.22, 94.74 + i * 0.22, t), () =>
            label(c, v, 0, 349 + 62 * i, 46, '#e3e3e3'),
          ),
        )
        local(c, s(95.9, 96.32, t), () => {
          line(c, 0, 574, 1446, 574, '#8bdac663', 2)
          bead(c, 10, 644, 8, amber)
          label(c, 'Draft excerpt    ·    Awaiting buyer review', 36, 644, 36, amber)
        })
      })
    } else if (t >= 98.6 && t < 104) {
      await shot(
        'osapproval',
        [[98.6, 960, 431, 1.78], [99.48, 960, 306, 1.84], [102.8, 960, 299, 1.84], wide(104)],
        () => {
          target(c, boxes.approval.approval, t, 99.1, 103.3)
        },
      )
      overlay(c, t, 99.68, 103.5, 118, 829, '37,000 rotors    /    Internal approval pending')
    } else if (t >= 108 && t < 126) {
      if (t < 110.95)
        await shot('osconnected', [wide(108), [110.95, 953, 492, 1.043]], () => {
          target(c, rect(1287, 870, 491, 96), t, 108.4, 110.95, '#008875')
        })
      else {
        const name = t < 116.96 ? 'ospart' : t >= 121.35 ? 'osfourteen' : 'osseven'
        await shot(
          name,
          [
            wide(111),
            [112, 955, 515, 1.05],
            [115.7, 966, 515, 1.063],
            wide(116.91),
            [117.63, 809, 750, 1.48],
            [118.39, 694, 802, 1.61],
            [123.9, 658, 806, 1.63],
            [125.95, 564, 819, 1.94],
          ],
          (z) => {
            click(c, t, 116.9, boxes.part.test, z, 981, 575)
            local(c, gate(t, 111.18, 116.8, 0.33), () => {
              for (let j = 0; j < 2; j++) {
                for (let i = 0; i < 3; i++) {
                  const q = ((t - 111.18) * 0.5 + i / 3 + 0.18 * j) % 1
                  const y = mix(461 + j * 151, 536, s(0.06, 0.89, q))
                  bead(c, 659 + 184 * q, y, 5.7, j ? '#248775' : '#535353')
                }
              }
              for (let i = 0; i < 4; i++)
                bead(c, 1105 + 176 * (((t - 111) * 0.49 + i / 4) % 1), 537, 6, '#535353')
            })
            click(c, t, 121.26, boxes.seven.fourteen, z, 961, 736)
            target(c, rect(116, 781, 567, 119), t, 117.98, 121.15, '#008875')
            target(c, rect(116, 781, 567, 119), t, 121.56, 125.9, '#bc5117')
          },
        )
        overlay(c, t, 111.02, 116.7, 708, 274, 'Closure simulation    /    Saved snapshot')
      }
    } else if (t >= 139 && t < 142) {
      await shot(
        'osdraft',
        [
          [139, 1150, 660, 1.29],
          [141.95, 1168, 767, 1.46],
        ],
        () => {
          target(c, boxes.draft.body, t, 139.49, 141.98)
        },
      )
    } else if (t >= 142 && t < 158) {
      if (t < 150.68)
        await shot(
          'plan',
          [
            wide(142),
            [143.4, 1270, 602, 1.26],
            [145.6, 1402, 607, 1.48],
            [147.17, 480, 843, 1.6],
            [149.43, 480, 843, 1.64],
            wide(150.57),
          ],
          (z) => {
            click(c, t, 150.6, action.plan, z, 598, 985)
            target(c, rect(1350, 590, 460, 130), t, 143, 145.55, '#b76020')
            target(c, rect(177, 990, 846, 87), t, 147, 149.77, '#008875')
          },
        )
      else {
        const f = Math.round(22 * s(153, 154.21, t))
        await shot(
          f === 0 ? 'short' : f === 22 ? 'covered' : 'step' + f,
          [wide(150.68), [151.71, 1510, 493, 1.7], [155.63, 1535, 493, 1.74], [157.92, 1459, 547, 1.4]],
          (z) => {
            click(c, t, 152.93, action.short, z, 1335, 670)
            target(c, rect(1204, 648, 638, 67), t, 154.21, 157.7, '#058579')
          },
        )
      }
    } else if (t >= 163 && t < 166.2) {
      await shot(
        'oscontracts',
        [
          [163, 960, 530, 1.49],
          [165.9, 960, 520, 1.8],
        ],
        () => {
          target(c, rect(474, 476, 964, 196), t, 163.4, 166.2)
        },
      )
    } else if (t >= 173 && t < 177.2) {
      profileFocus('profile', 173, 4.2)
    } else if (t >= 177.2 && t < 194) {
      if (t < 187) {
        const change = Math.floor(5 * s(180.55, 181.6, t))
        const name =
          t < 180.55 ? 'double' : t < 181.6 ? 'split' + (change + 1) : t < 182.84 ? 'allocate' : 'allocated'
        await shot(
          name,
          [
            wide(177.2),
            [178.5, 960, 600, 1.052],
            [180, 960, 600, 1.066],
            [181.86, 975, 615, 1.064],
            [183.1, 975, 615, 1.055],
            [184.38, 956, 618, 1.059],
            wide(186.59),
          ],
          (z) => {
            target(c, rect(1174, 452, 291, 80), t, 177.67, 180.44, '#b76020')
            target(c, rect(1174, 452, 291, 80), t, 183.17, 186.15, '#008875')
            local(c, gate(t, 180.07, 181.85, 0.27), () =>
              cursor(c, 755 - 72 * s(180.55, 181.6, t), 883, s(180.5, 180.95, t)),
            )
            click(c, t, 182.73, action.allocate, z, 683, 883)
            click(c, t, 186.93, action.allocated, z, 1182, 650)
          },
        )
      } else {
        await shot(
          t < 189.4 ? 'vague' : 'volume',
          [
            wide(187),
            [188.5, 952, 617, 1.061],
            [190.95, 950, 617, 1.064],
            [191.85, 1389, 543, 1.57],
            [194, 1446, 543, 1.65],
          ],
          (z) => {
            target(c, rect(172, 488, 758, 73), t, 189.5, 190.99, '#83e2ba')
            click(c, t, 189.33, action.vague, z, 297, 552)
            target(c, rect(1203, 453, 569, 168), t, 191.05, 193.95, '#04806b')
          },
        )
      }
    } else if (t >= 227 && t < 238) {
      if (t < 232.75)
        await shot(
          t < 229.88 ? 'ossplit' : 'osrequest',
          [
            wide(227),
            [228.85, 1213, 670, 1.19],
            [229.87, 1324, 727, 1.25],
            [230.5, 960, 558, 1.81],
            [232.75, 960, 554, 1.87],
          ],
          (z) => {
            if (t < 229.88) click(c, t, 229.83, boxes.split.request, z, 1212, 553)
          },
        )
      else profileFocus('private', 232.75, 5.25)
      overlay(c, t, 227, 229.9, 138, 812, 'Alternative quote    /    60% to ProRotor')
    } else if (t >= 238 && t < 251) {
      if (t < 239.87)
        await shot('osevidence', [wide(238), [239.85, 621, 409, 1.35]], (z) =>
          click(c, t, 239.77, boxes.evidence.learning, z, 960, 668),
        )
      else
        await shot(
          'oslearning',
          [
            [239.87, 621, 409, 1.35],
            [241.21, 813, 678, 1.17],
            [242, 992, 701, 1.14],
            [243.35, 587, 702, 1.63],
            [249.5, 545, 745, 1.75],
            wide(251),
          ],
          () => {
            target(c, rect(102, 802, 194, 99), t, 243.44, 246.33, '#ae6322')
            target(c, rect(397, 802, 194, 99), t, 245.3, 249.85, '#00866c')
          },
        )
    }
  }
  return { render, images }
}
