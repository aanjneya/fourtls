import { ArrowRight, X } from 'lucide-react'
import { useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'

const instructions = {
  welcome: ['Start here', 'Click Guided tour to begin.'],
  reset: ['Step 1 of 4 · Reset the demo', 'Click Reset ECP-48 demo to return to the two-pump starting point.'],
  resetConfirm: ['Step 1 of 4 · Confirm reset', 'Click Reset demo to clear the previous run.'],
  import: ['Step 1 of 4 · Open the importer', 'Click Import product.'],
  downloads: ['Step 2 of 4 · Download the files', 'Click each of the four CSV links to download the demo files.'],
  files: ['Step 2 of 4 · Select the files', 'Click Choose files and select the four CSVs you just downloaded.'],
  upload: ['Step 2 of 4 · Run the import', 'Click Import files to register ECP-48 and start the agents.'],
  agents: ['Step 3 of 4 · See the agent work', 'Click Open Agents to view the activity from this import.'],
  watch: ['Step 3 of 4 · Read an agent action', 'Click this activity to see what the agent did.'],
  watchReturn: ['Step 3 of 4 · Return to the pump', 'Click Return to Product to see what the agents found.'],
  findings: ['Step 4 of 4 · Inspect a part', 'Click Rotor to see findings for that part. You can inspect the other labeled parts the same way.'],
  finish: ['Step 4 of 4 · Finish the tour', 'The right panel now shows the rotor’s findings. Click Finish tour to continue exploring.'],
}

export function TourSpotlight({ target, onExit }) {
  const [position, setPosition] = useState(null)
  useLayoutEffect(() => {
    if (!target) return
    let frame
    let previous
    let last = null
    const measure = () => {
      const element = document.querySelector(`[data-spotlight="${target}"]`)
      const dialog = document.querySelector('dialog[open]')
      if (element && (!dialog || dialog.contains(element))) {
        const bounds = element.getBoundingClientRect()
        if (element !== previous && (bounds.top < 0 || bounds.bottom > innerHeight))
          element.scrollIntoView({ block: 'center', inline: 'nearest' })
        previous = element
        const { top, right, bottom, left } = element.getBoundingClientRect()
        if (right > left && bottom > top) {
          const next = {
            target, host: dialog || document.body,
            top: Math.max(0, top - 6), left: Math.max(0, left - 6),
            right: Math.min(innerWidth, right + 6), bottom: Math.min(innerHeight, bottom + 6),
          }
          if (!last || !Object.keys(next).every((key) => last[key] === next[key])) {
            last = next
            setPosition(next)
          }
        }
      } else if (last) {
        last = null
        setPosition(null)
      }
      frame = requestAnimationFrame(measure)
    }
    frame = requestAnimationFrame(measure)
    return () => cancelAnimationFrame(frame)
  }, [target])
  if (!target || position?.target !== target) return null
  const { top, right, bottom, left, host } = position
  const [title, detail] = instructions[target]
  const hintWidth = Math.min(290, innerWidth - 24)
  const hintLeft = Math.min(Math.max(12, (left + right - hintWidth) / 2), innerWidth - hintWidth - 12)
  const above = innerHeight - bottom < 145 && top >= 145
  return createPortal(<div className="tourOverlay">
    <div className="tourHole" style={{ top, left, width: right - left, height: bottom - top }} />
    <div className="tourBlocker" style={{ inset: `0 0 calc(100% - ${top}px) 0` }} />
    <div className="tourBlocker" style={{ inset: `${bottom}px 0 0 0` }} />
    <div className="tourBlocker" style={{ inset: `${top}px calc(100% - ${left}px) calc(100% - ${bottom}px) 0` }} />
    <div className="tourBlocker" style={{ inset: `${top}px 0 calc(100% - ${bottom}px) ${right}px` }} />
    <div className="tourHint" role="status" style={{ width: hintWidth, left: hintLeft,
      ...(above ? { bottom: innerHeight - top + 10 } : { top: bottom + 10 }) }}>
      <strong>{title}</strong>
      <p>{detail}</p>
      <button className="textbtn" onClick={onExit}>Exit tour</button>
    </div>
  </div>, host)
}

const steps = {
  reset: ['Start with two pumps', 'ECP-48 is already in this demo. Use Reset ECP-48 demo at the top right and confirm the reset to replay the import.'],
  import: ['Open the import dialog', 'On the Product page, click Import product beside the pump selector.'],
  files: ['Download and import the demo files', 'Download all four CSVs from the dialog. Select those same files together under Product files, then click Import files.'],
  agents: ['See what the agents did', 'Open Agents to see the work recorded for this import. Select an agent to filter the feed, then click an activity to read what it did.'],
  watch: ['Explore the agent activity', 'Click an activity to read what the agent did.'],
  watchReturn: ['Explore the agent activity', 'Return to Product to see the findings.'],
  findings: ['Explore the pump findings', 'Return to Product and select ECP-48 if another pump is open. The Import findings panel shows what came from this run. Click a labeled part on the pump to see findings specific to that part.'],
  finish: ['Explore the pump findings', 'Click any labeled part to see its findings.'],
}

export function ImportTour({ step, page, go, end, run }) {
  if (!steps[step]) return null
  const [title, detail] = steps[step]
  const number = { reset: 1, import: 1, agents: 3, watch: 3, watchReturn: 3, findings: 4, finish: 4 }[step]
  const action = step === 'agents' && page !== 'agents'
    ? ['Open Agents', () => go('agents', run)]
    : step === 'watchReturn' || (step === 'findings' && page !== 'assembly')
      ? ['Return to Product', () => go('assembly', 'overview')]
      : step === 'finish' ? ['Finish tour', end] : null
  return <section className="importTour" aria-label="Guided tour">
    <div>
      <small>Guided tour · Step {number} of 4</small>
      <h2>{title}</h2>
      <p>{detail}</p>
    </div>
    <div className="importTourActions">
      {action && <button className="productImportButton" data-spotlight={step} onClick={action[1]}>{action[0]} <ArrowRight size={15} /></button>}
      <button className="iconbtn" aria-label="Exit guided tour" onClick={end}><X size={17} /></button>
    </div>
  </section>
}
