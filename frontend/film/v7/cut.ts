import * as T from 'three'
import { createPhysical } from '../../src/launch/physical'
import {
  type Ctx,
  local,
  label,
  sheet,
  picture,
  s,
  mint,
  white,
  amber,
  aura,
  line,
  cursor,
  gate,
} from '../ink'
import { value } from '../v4/value'
import { createMeet } from '../v5/meet'
import { createRotor } from '../v5/rotor'
import { createLayers } from '../v5/layers'
import { createPort } from '../v5/port'
import { clock } from '../v5/intelligence'
import { market } from '../v5/market'
import { createOpening } from '../v6/opening'
import { createTyre } from '../v6/tyre'
import { trade } from '../v6/trade'
import { supplier } from '../v6/supplier'
import { createApp } from './app'
import { agents } from './agents'
import { forecast } from './forecast'
import { createRadar } from './radar'
import { origin, tally, warehouse, experience } from './profile'
import proof from '../../src/launch/proof.json'

// A dedicated canvas for the earlier scenes allows a new type edit without
// touching old films. This only changes added titles, never captured UI.
function cleanPlate() {
  const ctx = sheet()
  const draw = ctx.fillText.bind(ctx)
  let sceneTime = 0
  const omit = new Set([
    'CMP-ECP-003',
    'AI-native supply chain platform',
    'PARTS   /   ORDERS',
    'SUPPLIER PROFILES',
    'YOUR RULES',
    'SUPPLIER PROFILE',
    '100 units per pallet',
    'Data Detective → Receiving',
    'Shortfall verified',
    'Check future split quantities',
    'Split shipment?',
    '1 recorded fault',
    'Fault cleared',
    'Supplier',
    'Buyer',
    'BOTH SUPPLIERS    /    ONE PORT',
    'Yantian',
    'SWITCHING SUPPLIERS   /   EXAMPLE',
    'PRICE ESTIMATE',
    'SWITCHING COSTS',
    'ACME    /    HAMBURG    /    2026',
    'Dongguan  +  Guangzhou',
    'Net of cancellation',
    'Scenario only',
    'Eurostat  ·  2024 estimate',
    'Eurostat 2024  ·  Destatis 2025',
    'Annual subscription estimates',
    '31,527 left',
    '11.32 days',
    'Runout on day 12',
  ])
  const edits: Record<string, string> = {
    'RECEIVING    /    EXAMPLE': 'EXAMPLE',
    'Supplier profile': 'Checking delivery',
    '+200 received': '200 found',
    'Order value through 11 December': 'Orders with two suppliers',
    'Proposed price  ·  One plant per firm': 'Annual estimates · one plant per firm',
    'Same volume and mix, before costs': 'At the same order volume',
    'Walter  ·  Buyer approved': 'Approved message',
  }
  ctx.fillText = (text, x, y, width) => {
    if (sceneTime >= 64.23 && sceneTime <= 65.1) ctx.globalAlpha *= 1 - s(64.23, 64.68, sceneTime)
    if (text === 'By your requested date' && sceneTime < 57.32) ctx.globalAlpha *= s(56.82, 57.32, sceneTime)
    if (text === 'Supplier profile' && sceneTime > 74.89) text = 'Profile updated'
    if (text === 'Profile updated' || text === 'Supplier profile')
      ctx.globalAlpha *= 1 - gate(sceneTime, 74.63, 75.16, 0.265)
    if (text === 'Impeller') ctx.globalAlpha *= 1 - s(9.43, 10.05, sceneTime)
    if (text === 'Yantian' && sceneTime > 177) return draw(text, x, y, width)
    if (text.startsWith('ACME    /    ORDER') || omit.has(text) || /^\d+ entries$/.test(text)) return
    if (text === '1,000 of 1,000 received') {
      label(ctx, 'All 1,000 received', x, y - 116, 54, '#126148')
      return
    }
    draw(edits[text] ?? text, x, y, width)
  }
  return {
    ctx,
    setTime(t: number) {
      sceneTime = t
    },
  }
}

// Keep the signed evidence in frame and the price change in focus. A
// travelling strip of light pulls the ink out of the paper as it tilts.
function price(c: Ctx, t: number, im: HTMLImageElement) {
  const show = s(0.04, 0.72, t) * (1 - s(4.76, 5.32, t))
  const k = s(-0.72, 6.18, t)
  const center = 626 + 24 * k
  const z = 0.646 + 0.042 * k
  local(c, show, () => {
    aura(c, center, 474, 899, '#738e95', 0.21)
    local(c, 1, () => {
      c.translate(center, 548 - 44 * k + 98 * (1 - show))
      c.rotate(-0.048 + 0.073 * k)
      c.scale(z, z)
      c.translate(-949, -493)
      const clip = new Path2D()
      clip.roundRect(100, 77, 1642, 865, 8)
      c.clip(clip)
      c.drawImage(im, 0, 0, 1920, (1920 * im.naturalHeight) / im.naturalWidth)
      const wash = c.createLinearGradient(0, 0, 0, 987)
      wash.addColorStop(0, '#15161698')
      wash.addColorStop(0.31, '#15161634')
      wash.addColorStop(0.43, '#15161600')
      wash.addColorStop(0.5, '#15161604')
      wash.addColorStop(1, '#151616bd')
      c.fillStyle = wash
      c.fillRect(0, 0, 1920, 970)
      c.fillStyle = '#ffae4c80'
      c.fillRect(187, 426, 1490 * s(0.42, 1.67, t), 54)
    })
    const tone = s(0.9, 1.7, t)
    local(c, tone, () => {
      const x = 1546 - 12 * k
      label(c, '+' + proof.letter.increase + '%', x, 492 + 22 * (1 - tone), 211, amber, 'center', 525)
      label(c, 'Price request', x, 672, 55, white, 'center')
    })
  })
}

// Linger on a single test in the route workspace. The purchase-order screen
// later travels from its blocked state to the request without a camera reset.
async function interfaceShots() {
  const [network, result, proposal] = await Promise.all(
    ['osseven', 'ossplit', 'osrequest'].map((n) => picture(n + '.png')),
  )
  return {
    test(c: Ctx, t: number) {
      const shift = s(1.14, 6.83, t)
      // Keep the entire route visible. Only the two relevant regions of
      // the recorded screen travel with the lens, leaving the toolbar outside.
      aura(c, 960, 488, 990, '#55685e', 0.17)
      const z = 0.988 + 0.037 * shift + 0.0142 * t
      c.translate(1002 - 12.35 * t, 534 - 5.2 * t)
      c.scale(z, z)
      c.translate(-951, -622)
      const aperture = new Path2D()
      aperture.roundRect(166, 318, 1570, 632, 34)
      c.clip(aperture)
      c.fillStyle = '#fff'
      c.fillRect(166, 318, 1570, 632)
      c.drawImage(network, 166, 353, 1570, 390, 166, 353, 1570, 390)
      c.fillStyle = '#f6f7fa'
      c.fillRect(166, 730, 1570, 220)
      c.drawImage(network, 116, 773, 631, 119, 255, 780, 631, 119)
      c.drawImage(network, 927, 775, 230, 106, 1400, 789, 230, 106)
      for (const dir of [-1, 1]) {
        const u = s(0.29, 2.4, t)
        const x = 664 + 170 * u,
          y = 532 + dir * 75 * (1 - u)
        aura(c, x, y, 23, amber, Math.sin(Math.PI * u) * 0.8)
      }
      const q = s(0.77, 3.8, t)
      local(c, gate(t, 1.31, 5.04, 0.71), () => {
        cursor(c, 1598 - 135 * q, 655 + 180 * q + 22 * Math.sin(q * Math.PI), s(3.69, 4.07, t))
      })
      local(c, s(3.85, 4.52, t), () => {
        const k = s(3.85, 5.06, t)
        line(c, 273, 860, 273 + 422 * k, 860, '#389e7c', 2.4)
        aura(c, 273 + 422 * k, 860, 24, mint, 0.39)
      })
    },
    request(c: Ctx, t: number) {
      const q = s(3.245, 3.61, t)
      if (q < 1) {
        aura(c, 970, 510, 1110, '#506968', 0.19)
        local(c, 1 - s(2.88, 3.36, t), () => {
          const z = 1.765 + 0.11 * s(-2, 5, t)
          c.translate(980 - 12 * t, 510 - 82 * q)
          c.scale(z, z)
          c.translate(-1399, -567)
          const clip = new Path2D()
          clip.roundRect(982, 354, 831, 422, 21)
          c.clip(clip)
          c.drawImage(result, 0, 0)
          const k = s(0.29, 1.63, t)
          line(c, 1019, 492, 1019 + 370 * k, 492, '#389e7c', 2.4)
          aura(c, 1019 + 370 * k, 492, 23, mint, 0.47)
        })
      }
      local(c, q, () => {
        const dx = 22 * Math.sin(t * 0.58)
        const z = 1.54 + 0.104 * s(2.64, 8.52, t)
        c.translate(960 + dx, 496 + 71 * (1 - q))
        c.scale(z, z)
        c.translate(-960, -542)
        const mask = new Path2D()
        mask.roundRect(610, 278, 700, 527, 22)
        c.clip(mask)
        c.drawImage(proposal, 0, 0)
        const q2 = s(4.22, 5.88, t)
        line(c, 660, 586, 660 + 420 * q2, 586, '#389e7c', 2.5)
        aura(c, 660 + 420 * q2, 586, 18, mint, 0.49)
      })
    },
  }
}

function pump() {
  const gl = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
  gl.setSize(1920, 1080, false)
  const physical = createPhysical(gl)
  return (c: Ctx, t: number) => {
    const u = t / 4.55
    gl.setClearColor(0, 1)
    physical.draw('return', u)
    c.drawImage(gl.domElement, 375 - 290 * s(0.65, 1, u), 0)
    const shade = c.createLinearGradient(0, 0, 1000, 0)
    shade.addColorStop(0, '#000')
    shade.addColorStop(0.58, '#000000ca')
    shade.addColorStop(1, '#00000000')
    c.fillStyle = shade
    c.fillRect(0, 0, 1920, 1080)
    const x = 136 + 41 * s(0, 4.5, t),
      fail = s(1.32, 2.14, t)
    local(c, s(0.03, 0.58, t), () => {
      label(c, 'Quoted', x, 270, 45, amber)
      label(c, 'Rev. ' + proof.portal.quoted, x - 3, 397, 124, white)
      line(c, x, 397, x + 331 * fail, 397, amber, 5)
    })
    local(c, fail, () => {
      label(c, 'Required', x, 582 + 27 * (1 - fail), 45, mint)
      label(c, 'Rev. ' + proof.change.required, x - 3, 708 + 31 * (1 - fail), 124, mint)
    })
  }
}

function logo(c: Ctx, t: number) {
  const a = s(0, 0.51, t) * (1 - s(3.55, 4, t))
  local(c, a, () => {
    c.translate(960, 540)
    const k = 0.95 + 0.077 * s(0, 4, t)
    c.scale(k, k)
    label(c, 'Walter', 65, 0, 133, white, 'center', 600)
    c.translate(-305, -56)
    c.scale(3.12, 3.12)
    c.fillStyle = white
    c.fill(
      new Path2D(
        'M1 6a2 2 0 0 1 2-2h6l6 19 5-15a5 5 0 0 1 5-4h3l-9 26a4 4 0 0 1-4 3h-4z M22 25l4-12 3 10 5-17a3 3 0 0 1 3-2h5l-9 26a4 4 0 0 1-4 3h-4z',
      ),
    )
  })
}

type Draw = (ctx: Ctx, t: number) => void
type Scene = [start: number, blend: number, draw: Draw, original?: boolean]

export async function build() {
  const [app, radar, ui, notice] = await Promise.all([
    createApp(),
    createRadar(),
    interfaceShots(),
    picture('notice.png'),
  ])
  const rotor = createRotor()
  const tyre = createTyre(rotor)
  const main = sheet(),
    plate = sheet(),
    edited = cleanPlate()
  const scenes: Scene[] = [
    [0, 0, createOpening()],
    [6.4, 0.33, (c, t) => rotor(c, 1.68 + (4.57 * t) / 3.91), true],
    [9.94, 0.69, (c, t) => price(c, t, notice)],
    [15.03, 0.39, (c, t) => createMark(c, 0.26 + 0.931 * t), true],
    [19.08, 0.59, (c, t) => planes(c, 0.13 + 0.898 * t), true],
    [25.1, 0.51, (c, t) => app(c, (t * 11) / 11.4)],
    [36.5, 0, origin, true],
    [46.5, 0, tally, true],
    [64.53, 0.59, (c, t) => warehouse(c, (Math.max(0, t - 0.4) * 13) / 13.07), true],
    [77.42, 0.58, (c, t) => experience(c, t - 0.58)],
    [84, 0, agents],
    [94, 0, (c, t) => supplier(c, (t * 16) / 15), true],
    [108.49, 1.06, (c, t) => forecast(c, t - 0.08)],
    [130, 1.02, radar],
    [155.8, 0.7, (c, t) => port(c, (t * 3.3) / 4.5), true],
    [159.68, 0.64, (c, t) => ui.test(c, t)],
    [166.51, 0.59, (c, t) => clock(c, t - 0.49), true],
    [178, 0, trade, true],
    [190.12, 0.43, (c, t) => assembly(c, t), true],
    [194.27, 0.49, (c, t) => ui.request(c, t)],
    [201.77, 0.31, (c, t) => tyre(c, Math.max(0, t - 0.23))],
    [209.45, 0.59, (c, t) => value(c, 2.39 + (6.6 * t) / 8.9), true],
    [218.02, 0.46, (c, t) => market(c, (t * 16) / 16.24), true],
    [233.88, 0.5, (c, t) => logo(c, (t * 4) / 4.12)],
  ]
  const createMark = createMeet(),
    planes = createLayers(),
    assembly = pump(),
    port = createPort()
  // Render each outgoing and incoming camera independently. Handles are live
  // on both sides of a dissolve, including every frame of the two match cuts.
  return async (frame: number) => {
    const time = frame / 24
    let i = scenes.length - 1
    while (i > 0 && scenes[i][0] > time) i--
    const [start, duration] = scenes[i]
    const alpha = duration ? s(start, start + duration, time) : 1
    function paint(index: number, opacity: number) {
      const [at, , draw, original] = scenes[index]
      edited.setTime(time)
      const c = original ? edited.ctx : plate
      c.save()
      c.fillStyle = '#000'
      c.fillRect(0, 0, 1920, 1080)
      draw(c, time - at)
      c.restore()
      local(main, opacity, () => main.drawImage(c.canvas, 0, 0))
    }
    if (alpha < 1) paint(i - 1, 1)
    if (alpha > 0) paint(i, alpha)
    return main.canvas
  }
}
