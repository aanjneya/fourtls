import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { num } from './data'
import { Ink, Scratch } from './cinema/Ink'
import { MousePointer2 } from 'lucide-react'

export type Cue = { at: number; target: string; click?: boolean }
export type Walk = { start: string[]; steps: Cue[] }
export const see = (at: number, target: string): Cue => ({ at, target })
export const press = (at: number, target: string): Cue => ({ at, target, click: true })

// The tour only operates display controls in a separate instance of the same application.
// There is deliberately no general-purpose click path for drafts, imports or approvals.
const allowed =
  '[data-page],[data-tour],[data-person],[data-issue],.subnav button,.daily button,.drawerHead [aria-label="Close"]'
function follow(target: HTMLElement) {
  if (target.matches(allowed)) target.click()
}

export function Guide({
  walk,
  scene,
  time,
  playing,
}: {
  walk?: Walk
  scene: number
  time: number
  playing: boolean
}) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [gauge, setGauge] = useState<{ produced: number; planned: number }>()
  const camera = useRef<HTMLDivElement>(null)
  const highlight = useRef<HTMLDivElement>(null)
  const mouse = useRef<HTMLDivElement>(null)
  const playback = useRef({ time, playing })
  playback.current = { time, playing }
  const actions = useRef(walk)
  actions.current = walk
  useEffect(() => {
    const route = actions.current
    const focus = highlight.current!,
      cursor = mouse.current!,
      preview = frame.current!
    focus.style.opacity = cursor.style.opacity = '0'
    const lens = camera.current!
    lens.style.transform = 'none'
    const shade = focus.previousElementSibling as HTMLElement
    shade.style.opacity = '0'
    setGauge(undefined)
    if (!route) return
    const simulation = route.steps.some((c) => c.target === '[data-tour="simulate"]')
    let observeCoverage: MutationObserver | undefined
    let raf = 0,
      step = -1,
      init = 0,
      clicked = false,
      started = false,
      startTime = 0
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const seek = (target: HTMLElement) => {
      const rect = target.getBoundingClientRect()
      const top = target.closest('dialog') ? 74 : 13
      if (
        rect.top >= top &&
        rect.bottom < preview.clientHeight - 12 &&
        rect.left >= 0 &&
        rect.right <= preview.clientWidth
      )
        return
      target.scrollIntoView({
        block: 'center',
        inline: 'nearest',
        behavior: reduced ? 'instant' : 'smooth',
      })
    }
    const show = (target: HTMLElement) => {
      const box = target.getBoundingClientRect()
      if (!box.width || !box.height) return
      const x = Math.max(6, box.left - 6),
        y = Math.max(6, box.top - 6)
      const width = Math.min(box.right + 6, preview.clientWidth - 6) - x
      const height = Math.min(box.bottom + 6, preview.clientHeight - 6) - y
      if (width < 1 || height < 1) return
      // Move the entire frame as one plane so the pen stays registered to the selected control.
      const W = preview.clientWidth,
        H = preview.clientHeight
      const scale = Math.max(1, Math.min(W < 650 ? 1.13 : 1.72, (0.87 * W) / width, (0.82 * H) / height))
      const tx = Math.max((1 - scale) * W, Math.min(0, W * 0.5 - (x + width / 2) * scale))
      const ty = Math.max((1 - scale) * H, Math.min(0, H * 0.5 - (y + height / 2) * scale))
      lens.style.transform = 'translate3d(' + tx + 'px,' + ty + 'px,0) scale(' + scale + ')'
      const mask = focus.previousElementSibling as HTMLElement
      mask.style.clipPath =
        'polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,' +
        x +
        'px ' +
        y +
        'px,' +
        x +
        'px ' +
        (y + height) +
        'px,' +
        (x + width) +
        'px ' +
        (y + height) +
        'px,' +
        (x + width) +
        'px ' +
        y +
        'px,' +
        x +
        'px ' +
        y +
        'px)'
      mask.style.opacity = '1'
      focus.style.width = width + 'px'
      focus.style.height = height + 'px'
      focus.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)'
      focus.classList.toggle('circled', width < 260 && height < 120)
      const mx = width > 270 ? x + width - 39 : x + width * 0.87
      const my = height > 160 ? y + height - 33 : y + height * 0.78
      cursor.style.transform =
        'translate3d(' +
        Math.min(mx, preview.clientWidth - 30) +
        'px,' +
        Math.min(my, preview.clientHeight - 30) +
        'px,0)'
      focus.style.opacity = cursor.style.opacity = '1'
    }
    function tick() {
      raf = requestAnimationFrame(tick)
      const doc = preview.contentDocument
      if (!doc?.querySelector('[data-page]')) return
      if (!started) {
        // Keep the open drawer when the next chapter continues from the same record.
        if (doc.querySelector('dialog[open]')?.querySelector(route!.steps[0].target))
          init = route!.start.length
        else doc.querySelector<HTMLElement>('.drawerHead [aria-label="Close"]')?.click()
        started = true
        return
      }
      if (init < route!.start.length) {
        const button = doc.querySelector<HTMLElement>(route!.start[init])
        if (!button) {
          if (playback.current.time > 2.25) init++
          return
        }
        if (button.getAttribute('aria-pressed') !== 'true') follow(button)
        init++
        return
      }
      const { time, playing } = playback.current
      // Read the same calculation the buyer sees, including the live, intermediate slider values.
      if (simulation && !observeCoverage && time >= 1.48 && preview.clientWidth >= 1140) {
        const result = doc.querySelector<HTMLElement>('.simMeter .result')
        if (result) {
          const update = () => {
            const produced = Number(result.dataset.produced)
            const planned = Number(result.dataset.planned)
            if (planned > 0 && Number.isFinite(produced)) {
              // Both numbers must paint together, even on a slow projector.
              flushSync(() => setGauge({ produced, planned }))
            }
          }
          observeCoverage = new MutationObserver(update)
          observeCoverage.observe(result, {
            attributes: true,
            attributeFilter: ['data-produced', 'data-planned'],
          })
          update()
        }
      }
      const next = route!.steps[step + 1]
      const cue = route!.steps[step]
      if (next && (step === -1 || time >= next.at) && (!cue?.click || clicked)) {
        const target = doc.querySelector<HTMLElement>(next.target)
        if (!target) {
          if (time > next.at + 0.95) {
            step++
            clicked = true
            focus.style.opacity = cursor.style.opacity = shade.style.opacity = '0'
          }
          return
        }
        step++
        clicked = false
        startTime = time
        cursor.classList.remove('tap')
        focus.classList.remove('sketch')
        void focus.offsetWidth
        focus.classList.add('sketch')
        seek(target)
        show(target)
        return
      }
      if (!cue || clicked) return
      const target = doc.querySelector<HTMLElement>(cue.target)
      if (!target) return
      show(target)
      if (playing && cue.click && time - startTime >= 0.76) {
        clicked = true
        cursor.classList.add('tap')
        follow(target)
        focus.style.opacity = shade.style.opacity = '0'
      }
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      observeCoverage?.disconnect()
    }
  }, [scene])
  return (
    <div className={'tourSurface ' + (walk ? 'show' : '')} aria-hidden="true">
      <div className="focusLens" ref={camera}>
        <iframe title="Walter application walkthrough" tabIndex={-1} ref={frame} src="?guided=1" />
        <div className="lensShade" />
        <div className="spot" ref={highlight}>
          <Scratch type="loop" />
        </div>
        <div className="guideCursor" ref={mouse}>
          <MousePointer2 size={27} fill="#122d29" color="#fff" />
        </div>
      </div>
      {gauge && (
        <div className={'planDial ' + (gauge.produced === gauge.planned ? 'full' : '')}>
          <svg className="gaugeRing" viewBox="0 0 220 220" fill="none" strokeWidth="7" strokeLinecap="round">
            <circle
              cx="110"
              cy="110"
              r="104"
              stroke="currentColor"
              strokeDasharray="1 9.21"
              strokeWidth="1.7"
              opacity=".8"
            />
            <circle cx="110" cy="110" r="94" stroke="#ccffff33" />
            <circle
              cx="110"
              cy="110"
              r="94"
              stroke="currentColor"
              pathLength="1"
              strokeDasharray="1"
              strokeDashoffset={1 - gauge.produced / gauge.planned}
              transform="rotate(-90 110 110)"
            />
          </svg>
          <Ink name={gauge.produced === gauge.planned ? 'check' : 'rotor'} />
          <strong>{num(gauge.produced)}</strong>
          <span>pumps covered</span>
        </div>
      )}
    </div>
  )
}
