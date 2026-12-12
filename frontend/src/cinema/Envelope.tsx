import { Ink, Scratch } from './Ink'

// The letter is held at the approval point. Nothing crosses into the supplier's side.
export function Envelope({
  progress,
  buyer,
  supplier,
}: {
  progress: number
  buyer: string
  supplier: string
}) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const p = reduced ? 1 : progress
  const step = (start: number, end: number) => {
    const t = Math.min(1, Math.max(0, (p - start) / (end - start)))
    return t * t * (3 - 2 * t)
  }
  const drop = step(0.31, 0.58),
    close = step(0.55, 0.78),
    stop = step(0.75, 0.86)
  const tilt = 4 * drop - 5 * (1 - stop)
  return (
    <div className="approvalArt" style={{ opacity: step(0, 0.1) }}>
      <div className="approvalCast">
        <div className="approvalActor">
          <Ink name="buyer" />
          <b>{buyer}</b>
        </div>
        <svg
          className="flightLine"
          viewBox="0 0 640 120"
          fill="none"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M5 80Q98 111 103 45C107 -24 28 48 109 68Q155 85 280 60"
            pathLength={1}
            stroke="currentColor"
            strokeDasharray={1}
            strokeDashoffset={1 - step(0.08, 0.38)}
          />
          <path d="M406 57Q550 5 637 74" opacity=".37" stroke="#e4fef9" strokeDasharray="7 8" />
        </svg>
        <div className="approvalActor">
          <Ink name="factory" />
          <b>{supplier}</b>
        </div>
      </div>
      <div
        className="letterArt"
        style={{
          transform:
            'translate(-50%,-50%) rotate(' + tilt + 'deg) scale(' + (0.78 + step(0, 0.14) * 0.22) + ')',
        }}
      >
        <svg
          viewBox="0 0 340 350"
          fill="none"
          stroke="#113638"
          strokeWidth="4"
          strokeLinejoin="round"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M24 142L166 47Q170 44 175 47L316 142V326H24Z" fill="#309789" />
          <g transform={'translate(0 ' + (99 * drop + 45 * (1 - step(0.02, 0.17))) + ')'}>
            <rect x="57" y="13" width="226" height="209" rx="8" fill="#fffbed" />
            <path
              d="M80 44H145 M80 56H122"
              stroke="#20766c"
              strokeWidth="7"
              pathLength="1"
              strokeDasharray="1"
              strokeDashoffset={1 - step(0.02, 0.14)}
            />
            <rect x="222" y="29" width="42" height="42" rx="3" fill="#ffc388" stroke="#f8b96f" />
            <path d="M232 45L237 57 242 44 248 57 253 43" strokeWidth="3.2" />
            {[0.11, 0.16, 0.22, 0.28].map((t, i) => (
              <path
                key={i}
                d={'M80 ' + (92 + i * 18) + 'h' + (i === 3 ? 92 : 165 - i * 4)}
                pathLength="1"
                strokeDasharray="1"
                strokeDashoffset={1 - step(t, t + 0.1)}
                opacity=".65"
              />
            ))}
          </g>
          <path d="M24 142L183 239 24 326Z" fill="#a2ffe5" />
          <path d="M316 142L158 239 316 326Z" fill="#5edbc5" />
          <path d="M24 326L160 226Q170 216 181 226L316 326Z" fill="#7cf2d5" />
          <path
            d="M24 142L170 48 316 142Z"
            transform={'translate(0 142) scale(1 ' + (1 - 2.12 * close) + ') translate(0 -142)'}
            fill="#b9ffec"
            visibility={close > 0.47 ? 'visible' : 'hidden'}
          />
          <g transform={'translate(277 268) scale(' + stop + ')'}>
            <circle r="49" fill="#ffb965" />
            <path d="M-9 -16V16 M10 -16V16" strokeWidth="12" />
          </g>
        </svg>
      </div>
      <div className="held" style={{ opacity: step(0.56, 0.73) }}>
        Unsent{p > 0.75 && <Scratch type="underline" />}
      </div>
    </div>
  )
}
