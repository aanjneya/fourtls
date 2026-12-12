// Keep the approved V7 edit as the source for every untouched shot.
import { build as buildOriginal } from '../v7/cut'
import { experience } from '../v7/profile'
import { market } from '../v5/market'
import { trade } from '../v6/trade'
import { createRecovery } from './recovery'
import { type Ctx, local, label, sheet, s, mix, amber, white, aura, bead, gate } from '../ink'

function revisions() {
  const c = sheet()
  const paint = c.fillText.bind(c)
  // These are typeset graphic layers. Never paint over a captured app screen.
  const replace: Record<string, string> = {
    'Deal that worked': 'Bulk discount',
    'Bulk discount': 'Worked 3 of 5 times',
    '€490 per plant per month': '€490 per client per month',
    'Proposed price  ·  One plant per firm': 'Proposed pricing · Annual estimates',
    'Year 3 target  ·  200 paying plants': 'Year 3 target  ·  200 paying clients',
  }
  const skip = new Set([
    'SWITCHING SUPPLIERS   /   EXAMPLE',
    'PRICE ESTIMATE',
    'SWITCHING COSTS',
    'Same port. Still out on day 12.',
    'Annual subscription estimates',
    'Eurostat 2024  ·  Destatis 2025',
    'Eurostat  ·  2024 estimate',
  ])
  c.fillText = (text, x, y, width) => {
    if (skip.has(text)) return
    if (text === 'Bulk discount') c.font = '530 54px "Inter Variable"'
    if (text === 'Example' && y === 720) y += 44
    paint(replace[text] ?? text, x, y, width)
  }
  return c
}

// Each light corresponds to a recorded buyer verdict in the example.
// The first two attempts failed. The last three worked.
function history(c: Ctx, t: number) {
  experience(c, t)
  const x = 1550 + 18 * Math.sin(t * 0.8)
  const y = 503 + 16 * Math.sin(0.79 * t + 0.83) + 148
  local(c, gate(t, 2.77, 5.9, 0.57), () => {
    for (let i = 0; i < 5; i++) {
      const px = x + (i - 2) * 49
      const u = s(2.84 + 0.21 * i, 3.2 + 0.21 * i, t)
      const tone = i < 2 ? '#8a9490' : amber
      c.lineWidth = 2
      c.strokeStyle = tone
      c.beginPath()
      c.arc(px, y, 10, 0, Math.PI * 2)
      c.stroke()
      local(c, u, () => {
        if (i >= 2) {
          aura(c, px, y, 36 + 18 * (1 - u), tone, 0.55)
          bead(c, px, y, 10 * u, tone)
          bead(c, px, y, 3, white)
        } else {
          c.beginPath()
          c.moveTo(px - 4, y)
          c.lineTo(px + 4, y)
          c.stroke()
        }
      })
    }
  })
}

// The same three points travel back along the profile's negotiation link
// when the agent uses those successful outcomes. Match the V7 camera.
function recall(c: Ctx, t: number) {
  const { sin, cos, hypot, PI } = Math
  const orbit = 0.54 * sin(0.64 * t - 2.37)
  const lens = 1 / (1 - sin(orbit) * 0.49)
  const x = 960 - 114 * sin(0.68 * t - 2.06)
  const y = 689
  const dx = 599 * lens * cos(orbit),
    dy = -147 * lens + 22 * sin(0.83 * t + 2)
  const len = hypot(dx, dy)
  const point = (p: number): [number, number] => {
    const f = mix(118, len - 342 * 0.529 * lens, p) / len
    const a = (87 * sin(PI * p)) / len
    return [x + f * dx + a * dy, y + f * dy - a * dx]
  }
  for (let i = 0; i < 3; i++) {
    const q = s(5.96 + 0.184 * i, 7.37 + 0.184 * i, t)
    if (q === 0 || q === 1) continue
    const [u, v] = point(q)
    local(c, Math.pow(sin(PI * q), 0.43), () => {
      const [a, b] = point(Math.max(0, q - 0.29))
      const trail = c.createLinearGradient(a, b, u, v)
      trail.addColorStop(0, amber + '00')
      trail.addColorStop(1, amber)
      c.strokeStyle = trail
      c.lineWidth = 3.1
      c.beginPath()
      for (let j = 0; j <= 24; j++) c.lineTo(...point(Math.max(0, q - 0.29 + (0.29 * j) / 24)))
      c.stroke()
      aura(c, u, v, 58, amber, 0.67)
      bead(c, u, v, 7, amber)
      bead(c, u, v, 4, white)
    })
  }
  aura(c, x + dx, y + dy, 273 * lens, amber, 0.24 * gate(t, 6.91, 7.98, 0.49))
}

export async function build() {
  const [original, flight] = await Promise.all([buildOriginal(), createRecovery()])
  const main = sheet()
  const c = revisions()
  function paint(render: (c: Ctx) => void, strength = 1) {
    local(c, 1, () => {
      c.fillStyle = '#000'
      c.fillRect(0, 0, 1920, 1080)
      render(c)
    })
    local(main, strength, () => main.drawImage(c.canvas, 0, 0))
  }
  return async (frame: number) => {
    const t = frame / 24
    if (t >= 80.4 && t < 84) {
      paint((c) => history(c, t - 78))
    } else if (t >= 89.96 && t < 91.98) {
      main.drawImage(await original(frame), 0, 0)
      recall(main, t - 84)
    } else if (t >= 178 && t < 193.35) {
      // The bass returns with the freighter. As the voice returns to
      // the original question, resume the supplier split comparison.
      const k = s(185.56, 186.04, t)
      if (k < 1) paint((c) => flight(c, t - 178))
      if (k > 0)
        paint((c) => {
          const q = t - 185.55
          const elapsed =
            q < 1.6
              ? mix(0, 4.14, q / 1.6)
              : q < 4.88
                ? mix(4.14, 8.35, (q - 1.6) / 3.28)
                : mix(8.35, 12.12, (q - 4.88) / 2.92)
          trade(c, elapsed)
          local(c, gate(q, 0.21, 1.76, 0.25), () => {
            label(c, 'Same port', 1147, 831, 48, white, 'center')
          })
        }, k)
    } else if (t >= 193.35 && t < 202.35) {
      // Return to the recorded revision check. Hold on the buyer decision
      // instead of squeezing the text of the draft into a short cutaway.
      const at = t < 197.5 ? 190.12 + t - 193.35 : 194.27 + (t - 197.5) * 0.57
      main.drawImage(await original(at * 24), 0, 0)
      const dissolve = s(201.78, 202.35, t)
      if (dissolve > 0) {
        const wheel = await original((202.09 + (0.26 * (t - 201.78)) / 0.57) * 24)
        local(main, dissolve, () => main.drawImage(wheel, 0, 0))
      }
    } else if (t >= 222.7 && t < 234.38) {
      // The map and annual market sizes are unchanged. Each manufacturing
      // business counts as one client regardless of its number of sites.
      const fade = s(233.88, 234.38, t)
      paint((c) => market(c, ((t - 218.02) * 16) / 16.24))
      if (fade > 0) {
        // Under the crossfade the old labels have to stay off the plate.
        const title = await original(234.38 * 24)
        local(main, fade, () => main.drawImage(title, 0, 0))
      }
    } else return original(frame)
    return main.canvas
  }
}
