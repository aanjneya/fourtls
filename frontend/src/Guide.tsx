import { useEffect, useRef } from 'react'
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
    if (!route) return
    let raf = 0,
      step = -1,
      init = 0,
      clicked = false,
      started = false,
      startTime = 0
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const seek = (target: HTMLElement, instant = false) => {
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
        behavior: reduced || instant ? 'instant' : 'smooth',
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
      focus.style.width = width + 'px'
      focus.style.height = height + 'px'
      focus.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)'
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
        if (!button) return
        if (button.getAttribute('aria-pressed') !== 'true') follow(button)
        init++
        return
      }
      const { time, playing } = playback.current
      const next = route!.steps[step + 1]
      const cue = route!.steps[step]
      if (next && (step === -1 || time >= next.at) && (!cue?.click || clicked)) {
        const target = doc.querySelector<HTMLElement>(next.target)
        if (!target) {
          if (time > next.at + 1.4) {
            step++
            clicked = true
            focus.style.opacity = cursor.style.opacity = '0'
          }
          return
        }
        step++
        clicked = false
        startTime = time
        cursor.classList.remove('tap')
        seek(target)
        show(target)
        return
      }
      if (!cue || clicked) return
      const target = doc.querySelector<HTMLElement>(cue.target)
      if (!target) return
      show(target)
      if (playing && cue.click && time - startTime >= 1.12) {
        clicked = true
        cursor.classList.add('tap')
        follow(target)
        focus.style.opacity = '0'
      }
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [scene])
  return (
    <div className={'tourSurface ' + (walk ? 'show' : '')} aria-hidden="true">
      <iframe title="Walter application walkthrough" tabIndex={-1} ref={frame} src="?guided=1" />
      <div className="spot" ref={highlight} />
      <div className="guideCursor" ref={mouse}>
        <MousePointer2 size={29} fill="#122d29" color="#fff" />
      </div>
    </div>
  )
}
