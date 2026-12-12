import { createPort } from './port'
import { createTruck } from './truck'
import { createOpening } from './opening'
import { forecast } from './forecast'
import { createLayers } from './layers'
import { createMeet } from './meet'
import { nudge } from './nudge'
import { build as buildSource } from '../v4/cut'
import { type Ctx, local, s, mix, label, code, mint, white, sheet, gate } from '../ink'
import { profile } from './profile'
import { createRotor } from './rotor'
import { network, clock } from './intelligence'
import { profile as receiving } from '../v4/profile'
import { market } from './market'
import { value } from '../v4/value'
import { trade } from './trade'
import { people, memory } from './memory'

// Piecewise continuous frame mapping. The camera can hold a result through
// the line of dialogue without stopping the motion of the object.
function retime(t: number, ...pairs: number[]) {
  for (let i = 2; i < pairs.length; i += 2) {
    if (t <= pairs[i]) return mix(pairs[i - 1], pairs[i + 1], (t - pairs[i - 2]) / (pairs[i] - pairs[i - 2]))
  }
  return pairs.at(-1)!
}
function fade(c: Ctx, a: number, white = false) {
  local(c, a, () => {
    c.fillStyle = white ? '#fff' : '#000'
    c.fillRect(0, 0, 1920, 1080)
  })
}
export async function build() {
  const capture = await buildSource()
  const port = createPort()
  const truck = createTruck()
  const rotor = createRotor()
  const open = createOpening()
  const meet = createMeet()
  const layers = createLayers()
  const c = sheet()
  const play = async (at: number) => c.drawImage(await capture(at * 24), 0, 0)
  return async (n: number) => {
    const u = n / 24
    c.save()
    fade(c, 1)
    if (u < 5.2) open(c, u)
    else if (u < 8.25) rotor(c, retime(u, 5.2, 0.06, 6.78, 4.41, 8.25, 7.99))
    else if (u < 12.5) await play(retime(u, 8.25, 27, 9.78, 28.28, 12.5, 31.29))
    else if (u < 15.2) {
      await play(retime(u, 12.5, 12.4, 14.4, 14.8, 15.2, 16.477))
      fade(c, s(14.98, 15.2, u))
    } else if (u < 19.5) meet(c, u - 15.2)
    else if (u < 25.5) layers(c, u - 19.5)
    else {
      const t = u - 6
      if (t < 24) {
        // Hide the UI's reset during the jump from processing to a completed run.
        await play(t < 21.64 ? retime(t, 19.5, 31.41, 21.64, 33.312) : retime(t, 21.64, 33.76, 24, 35.33))
        local(c, gate(t, 21.28, 23.98, 0.32), () => {
          label(c, 'Buyer approval required', 1504, 850 + 23 * (1 - s(21.28, 21.73, t)), 43, white, 'center')
        })
        local(c, gate(t, 21.43, 21.86, 0.19), () => {
          c.fillStyle = '#000'
          c.fillRect(0, 0, 982, 870)
        })
      } else if (t < 27.5) {
        await play(retime(t, 24, 37.14, 25.8, 40.31, 27.5, 43.64))
        const q = gate(t, 23.71, 26.32, 0.27)
        local(c, q, () => {
          const grd = c.createLinearGradient(0, 440, 0, 560)
          grd.addColorStop(0, '#ffffff00')
          grd.addColorStop(1, '#ffffff')
          c.fillStyle = grd
          c.fillRect(0, 440, 1920, 640)
          c.fillStyle = '#fff'
          c.fillRect(0, 560, 1920, 520)
          const drift = 21 - 53 * s(23.95, 26.5, t)
          code(
            c,
            'ACME BUYER INTERVIEW    /    PREPARING TO NEGOTIATE',
            960 + drift,
            673,
            '#2d6c5a',
            'center',
            29,
          )
          label(c, '“That hunt eats a day I never have.”', 960 + drift, 792, 78, '#0e201f', 'center', 565)
        })
      } else if (t < 32) {
        await play(retime(t, 27.5, 5.33, 29.3, 8.35, 30.23, 10.48, 32, 12.35))
        fade(c, s(31.82, 32, t))
      } else if (t < 67.5) {
        const punch = s(65.54, 67.5, t)
        c.save()
        c.translate(960, 540)
        c.scale(1 + 1.9 * punch ** 3, 1 + 1.9 * punch ** 3)
        c.translate(-960 - 440 * punch, -540 + 14 * punch)
        profile(c, t < 63 ? t - 32 : 31 + (t - 63) * 0.75)
        c.restore()
        const dive = s(66.76, 67.5, t)
        if (dive > 0) fade(c, dive, true)
      } else if (t < 83.16) {
        receiving(
          c,
          retime(t, 67.5, 18.1, 69.55, 20, 71.96, 22.94, 76.4, 28, 79.7, 32, 81, 33.07, 83.17, 34.96),
        )
      } else if (t < 92) people(c, t - 83.16)
      else if (t < 100.69) receiving(c, retime(t, 92, 9.23, 95.26, 13.19, 96.37, 13.79, 100.69, 17.26))
      else if (t < 112.5) memory(c, t - 100.69)
      else if (t < 132.5) nudge(c, t - 112.5)
      else {
        const t = u - 26
        if (t < 120.5) forecast(c, t - 112.5)
        else if (t < 126) network(c, 2.11 + ((t - 120.5) * 7.39) / 5.5)
        else if (t < 130.69) await play(retime(t, 126, 135.24, 130.69, 140.575))
        else if (t < 134) port(c, u - 156.69)
        else if (t < 141) await play(retime(t, 134, 145.91, 138, 148.38, 141, 151.05))
        else if (t < 152) clock(c, t - 141)
        else if (t < 164.5) trade(c, t - 152)
        else if (t < 168.875) await play(retime(t, 164.5, 181.1, 166.58, 185.1, 168.875, 189.88))
        else if (t < 176.5) await play(retime(t, 168.875, 203.02, 171.22, 206.78, 176.5, 212.97))
        else if (t < 180) rotor(c, 8 + ((t - 176.5) * 4) / 3.5)
        else if (t < 183.8) {
          const seconds = t - 180
          truck(c, seconds)
          local(c, gate(seconds, 0.12, 3.34, 0.5), () => {
            const g = c.createLinearGradient(0, 600, 811, 310)
            g.addColorStop(0, '#000000b4')
            g.addColorStop(1, '#00000000')
            c.fillStyle = g
            c.fillRect(0, 0, 1920, 1080)
            const x = 99 + 38 * s(0, 3.6, seconds)
            label(c, 'Hamburg', x, 730, 115, white)
            label(c, 'One plant', x + 5, 823, 58, mint)
          })
          local(c, s(3.2, 3.8, seconds), () => value(c, mix(2.381, 2.4, s(3.2, 3.8, seconds))))
        } else if (t < 192.25) value(c, retime(t, 180, 0, 183.8, 2.4, 187.96, 4.91, 189.4, 5.91, 192.25, 9))
        else if (t < 208) market(c, ((t - 192.25) * 16) / 15.75)
        else await play(235 + (t - 208) * 0.75)
      }
    }
    c.restore()
    return c.canvas
  }
}
