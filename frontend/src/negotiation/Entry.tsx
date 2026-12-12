import { lazy, Suspense, useState } from 'react'
import { Scale } from 'lucide-react'
import type { Atlas } from '../data'
const CaseRoom = lazy(() => import('./CaseRoom'))

export function NegotiationEntry({ data }: { data: Atlas }) {
  const [mode, setMode] = useState(() => new URLSearchParams(location.search).get('negotiation'))
  function enter(value: string | null) {
    const url = new URL(location.href)
    if (value) url.searchParams.set('negotiation', value)
    else url.searchParams.delete('negotiation')
    history.replaceState(null, '', url)
    setMode(value)
  }
  if (window.self !== window.top) return null
  return (
    <>
      <button className="wn-launch" onClick={() => enter('1')}>
        <Scale size={16} /> Test a negotiation
      </button>
      {mode && (
        <Suspense fallback={<span>Opening case…</span>}>
          <CaseRoom data={data} auto={mode === 'play'} exit={() => enter(null)} />
        </Suspense>
      )}
    </>
  )
}
