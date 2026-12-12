import { type Ctx, picture, local, s, mix, gate, mint, amber, aura, bead, cursor, label } from '../ink'

// One track along Walter's evidence column. The inspection stays on the letter
// run. The later quotation in the second log entry belongs to a different shot.
export async function createApp() {
  const [notice, run, decision, draft] = await Promise.all(
    ['home', 'ran', 'decision', 'draft'].map((name) => picture(name + '.png')),
  )

  return (c: Ctx, t: number) => {
    const open = s(0, 0.63, t)
    const close = s(10.04, 10.96, t)
    const inspect = s(3.57, 4.84, t)
    const review = s(6.91, 8.15, t)
    const scale =
      1.679 + 0.081 * s(-1.08, 3.8, t) + 0.23 * s(-0.3, 10.8, t) - 0.17 * (1 - open) + 0.05 * close
    const px = 1056 - 40 * s(-1.45, 3.44, t) - 108 * s(-1.3, 12.5, t)
    const py = 538 - 32 * s(-0.3, 11.7, t) + 39 * (1 - open)
    const angle = 0.008 - 0.016 * s(-1, 12, t)
    const reveal = s(8.47, 9.91, t)
    local(c, 1, () => {
      c.translate(px, py)
      c.scale(scale, scale)
      c.rotate(angle)
      c.imageSmoothingEnabled = true
      c.imageSmoothingQuality = 'high'

      // Keep the native masthead and active tab above each close-up.
      c.drawImage(notice, 103, 26, 179, 69, -359, -242, 123, 47)
      const tab = (im: HTMLImageElement, a: number) =>
        local(c, a, () => {
          c.drawImage(im, 577, 38, 773, 51, -183, -233, 386.5, 25.5)
        })
      tab(notice, 1)
      tab(run, inspect)
      tab(draft, review)
      bead(c, 232, -219.5, 2.45, mint)
      label(c, 'Recorded run', 241, -219, 16, '#bfd3cc')

      // Keep three matching native crops on a single moving plane. Only the
      // visible source changes. The card rim and the camera never reset.
      const pane = new Path2D()
      pane.roundRect(-354, -187, 708, 390, 25)
      c.fillStyle = '#101010'
      c.fill(pane)
      c.save()
      c.clip(pane)
      const crop = (im: HTMLImageElement, top: number, height: number, offset: number) => {
        c.drawImage(im, 1167, top, 611, height, -305.5, offset, 611, height)
      }

      // A traveling beam follows the reading direction and reveals a single
      // source at each pixel. This keeps small glyphs clear even mid-change.
      const sweep = (u: number, draw: () => void) =>
        local(c, u > 0 ? 1 : 0, () => {
          const y = mix(-251, 267, u)
          c.save()
          c.beginPath()
          c.rect(-357, -260, 714, y + 260)
          c.clip()
          c.fillStyle = '#101010'
          c.fillRect(-357, -260, 714, 542)
          draw()
          c.restore()
          local(c, gate(u, 0, 1, 0.12), () => {
            const g = c.createLinearGradient(0, y - 93, 0, y + 64)
            g.addColorStop(0, '#10101000')
            g.addColorStop(0.35, '#10101059')
            g.addColorStop(0.57, '#16221efd')
            g.addColorStop(0.61, '#16221eff')
            g.addColorStop(0.85, '#10101041')
            g.addColorStop(1, '#10101000')
            c.fillStyle = g
            c.fillRect(-357, y - 93, 714, 157)
            const b = c.createLinearGradient(-357, y, 357, y)
            b.addColorStop(0, '#83e2ba00')
            b.addColorStop(0.5, '#abffda')
            b.addColorStop(1, '#83e2ba00')
            c.fillStyle = b
            c.fillRect(-357, y - 1.6, 714, 1.6)
          })
        })
      local(c, 1, () => {
        crop(notice, 375, 131, -168)
        crop(notice, 579, 221, -35)
        local(c, gate(t, 2.22, 4.05, 0.54), () => {
          const approach = s(2.31, 3.46, t)
          cursor(
            c,
            mix(174, -83, approach),
            mix(111, 152, approach) + 17 * Math.sin(approach * Math.PI),
            s(3.48, 3.98, t),
          )
        })
      })

      sweep(inspect, () => {
        crop(run, 327, 76, -167)
        c.drawImage(run, 1548, 262, 227, 70, 75.5, -162, 227, 70)
        crop(run, 473, 71, -82)
        crop(decision, 570, 74, 14)
        local(c, s(5.47, 5.94, t), () => crop(decision, 729, 57, 97))
        const strength = gate(t, 5.31, 7.71, 0.71)
        aura(c, 229, 52, 124, mint, 0.102 * strength)
      })
      sweep(review, () => {
        // Isolate the exact question from Walter's unsent, two-sentence draft.
        crop(draft, 380, 81, -168)
        c.drawImage(draft, 1658, 327, 118, 45, 185.5, -147, 118, 45)
        c.drawImage(draft, 1504, 506, 246, 34, -295, -48, 356.7, 49.3)
        c.drawImage(draft, 1177, 543, 384, 36, -296.5, 5, 556.8, 52.2)
        crop(draft, 664, 40, 121)
        c.fillStyle = mint
        c.fillRect(-291, 166, 375 * reveal, 1.7)
      })
      const gloss = c.createLinearGradient(-330, -160, 330, 160)
      gloss.addColorStop(0, '#b8ede908')
      gloss.addColorStop(0.4, '#aaffec00')
      gloss.addColorStop(1, '#8de5c008')
      c.fillStyle = gloss
      c.fill(pane)
      c.restore()
      const lip = c.createLinearGradient(-354, -187, 354, 203)
      lip.addColorStop(0, '#627170')
      lip.addColorStop(0.41, '#303030')
      lip.addColorStop(1, '#373f3d')
      c.strokeStyle = lip
      c.lineWidth = 0.95
      c.stroke(pane)
      const glint = mix(-573, 579, s(-0.24, 10.64, t))
      const rim = c.createLinearGradient(glint - 214, 0, glint + 214, 0)
      rim.addColorStop(0, '#83e2ba00')
      rim.addColorStop(0.5, '#c7ffdc7f')
      rim.addColorStop(1, '#83e2ba00')
      c.strokeStyle = rim
      c.lineWidth = 1.14
      c.stroke(pane)
      local(c, 1 - inspect, () => aura(c, -169, -111, 226, amber, 0.06))
      local(c, inspect, () => aura(c, 230, -125, 225, mint, 0.053))
    })

    // Fade the completed composite in one pass so no underlying panel
    // bleeds through the letter or the draft at either end of the move.
    local(c, 1 - open * (1 - close), () => {
      c.fillStyle = '#000'
      c.fillRect(0, 0, 1920, 1080)
    })
    local(c, s(8.43, 8.85, t), () => {
      // The approval line becomes the first light in the next supplier profile.
      const hop = s(10.07, 11, t)
      const u = -291 + 375 * reveal
      const x = mix(px + scale * (Math.cos(angle) * u - Math.sin(angle) * 167), 600, hop)
      const y =
        mix(py + scale * (Math.sin(angle) * u + Math.cos(angle) * 167), 504, hop) -
        74 * Math.sin(Math.PI * hop)
      aura(c, x, y, 32 + 36 * hop, mint, 0.68)
      bead(c, x, y, 3.8 + 1.6 * hop, '#ecfff7')
    })
  }
}
