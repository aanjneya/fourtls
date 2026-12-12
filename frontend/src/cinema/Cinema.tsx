import { memo, useEffect, useRef, useState, type RefObject } from 'react'
import { dock, transit } from './harbor'
import { short, pack, board, rotor } from './assembly'
import { studio, type Shot } from './studio'
import type { Handoff } from '../../../API_CONTRACT'
import { Container } from '../Container'
import { Ink } from './Ink'

const sets = { dock, transit, rotor, board, short, pack }
export const Cinema = memo(function Cinema({
  shot,
  h,
  time,
}: {
  shot?: Shot
  h: Handoff
  time: RefObject<number>
}) {
  const host = useRef<HTMLDivElement>(null)
  const [unavailable, fail] = useState(false)
  const view = useRef<ReturnType<typeof studio> | undefined>(undefined)
  useEffect(() => {
    try {
      view.current = studio(host.current!, h)
    } catch {
      fail(true)
    }
    return () => view.current?.close()
  }, [h])
  useEffect(() => {
    if (!view.current || !shot || shot === 'complete') return
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    let frame = 0,
      previous = -1
    const draw = () => {
      const t = reduce ? (shot === 'pack' ? 0.82 : 0.7) : time.current
      if (t !== previous) {
        try {
          view.current?.draw(shot, sets[shot], t)
        } catch {
          fail(true)
          return
        }
        previous = t
      }
      frame = requestAnimationFrame(draw)
    }
    const observer = new ResizeObserver(() => {
      previous = -1
    })
    observer.observe(host.current!)
    draw()
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [shot, time])
  return (
    <div
      ref={host}
      className={'movieCanvas ' + (shot && shot !== 'complete' ? 'visible' : '')}
      aria-hidden="true"
    >
      {unavailable && (
        <div className="still">
          {shot === 'dock' ? (
            <Container serial={h.focus.reference} />
          ) : (
            <Ink name={shot === 'board' ? 'clock' : shot === 'rotor' ? 'rotor' : 'parcel'} />
          )}
        </div>
      )}
    </div>
  )
})
