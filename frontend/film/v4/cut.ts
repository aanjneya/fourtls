import { build as buildV3 } from '../cut'
import { sheet, local, s, gate, mint, label, code, white, amber, light, bead } from '../ink'
import { profile } from './profile'
import { market } from './market'
import { exposure, value } from './value'
import { scout } from './scout'
import { createRadar } from './radar'
import { radar as report } from '../../../launch/v4/scout.json'

// Retain the original camera choreography exactly for the opening, demo and close.
// The three new scenes have independent internal clocks. Every frame is seekable.
export async function build() {
  const prior = await buildV3()
  const radar = createRadar()
  const c = sheet()
  const priorShot = async (second: number) => {
    c.drawImage(await prior(second * 24), 0, 0)
  }
  return async (frame: number) => {
    const t = frame / 24
    c.save()
    c.fillStyle = '#000'
    c.fillRect(0, 0, 1920, 1080)
    if (t < 59.5) {
      if (t >= 31.4 && t < 35.34) {
        const shot = await prior(t * 24)
        const z = 0.94 - 0.08 * s(31.48, 32.3, t)
        const slide = s(33.25, 33.75, t)
        // Use the two ends of the same captured pull across the case, with
        // the original 24-line exposure derived independently from the letter.
        c.drawImage(shot, -8 - 326 * slide, 32, 1920 * z, 1080 * z)
        c.fillStyle = '#000'
        if (t < 33.36) c.fillRect(-8 - 326 * slide + 859 * z, 32 + 858 * z, 624 * z, 116 * z)
        const bottom = c.createLinearGradient(0, 822, 0, 882)
        bottom.addColorStop(0, '#00000000')
        bottom.addColorStop(1, '#000000')
        c.fillStyle = bottom
        c.fillRect(0, 822, 1920, 258)
        exposure(c, t)
        local(c, gate(t, 31.43, 35.32, 0.2), () => {
          code(c, 'RECORDED RUN    /    TIME COMPRESSED', 562, 912, light, 'center', 25)
        })
      } else await priorShot(t)
    } else if (t < 94.5) profile(c, t - 59.5)
    else if (t < 110.5) {
      // Preserve the model reveal, then hold each evaluation across its spoken result.
      const clock =
        t < 98.8
          ? 62 + (6 * (t - 94.5)) / 4.3
          : t < 103.74
            ? 68 + (8 * (t - 98.8)) / 4.94
            : t < 105.3
              ? 76 + (3.1 * (t - 103.74)) / 1.56
              : t < 107.63
                ? 79.1 + (4.4 * (t - 105.3)) / 2.33
                : 83.5 + (3.5 * (t - 107.63)) / 2.87
      await priorShot(clock)
    } else if (t < 130.5) {
      c.save()
      c.translate(0, -50 * gate(t, 118.84, 122.25, 0.78))
      await priorShot(t - 23.5)
      c.restore()
      local(c, gate(t, 110.52, 114.39, 0.38), () => {
        const x = 126 + 41 * s(110.5, 114.39, t)
        bead(c, x, 103, 7, mint)
        label(c, 'Shortage Radar', x + 26, 101, 47, white)
      })
      local(c, gate(t, 126.35, 130.44, 0.32), () => {
        const x = 121 + 35 * s(126.31, 130.25, t)
        code(c, 'GUANGZHOU    /    RISK POINTS', x, 101, light, 'left', 26)
        label(c, report.guangzhouWithoutMarkets.toFixed(1), x, 176, 69, white)
        label(c, 'without markets', x + 166, 182, 36, light)
        local(c, s(127.48, 128.05, t), () => {
          label(c, '→', x + 470, 175, 59, white)
          label(c, report.supplierPoints['SUP-0029'].toFixed(1), x + 555, 176, 69, amber)
          label(c, 'with markets', x + 716, 182, 36, light)
        })
      })
    } else if (frame < 3374) radar(c, t - 130.5)
    else if (t < 163) await priorShot(t - 33.5)
    else if (t < 181) scout(c, t - 163)
    else if (t < 190) await priorShot(t - 51.5)
    else if (t < 203) scout(c, t - 163)
    else if (t < 213) await priorShot(t - 64.5)
    else if (t < 222) value(c, t - 213)
    else if (t < 235) market(c, t - 222)
    else await priorShot(t - 64)
    c.restore()
    return c.canvas
  }
}
