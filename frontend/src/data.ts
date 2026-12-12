import type { Assembly, AssemblyPart, Atlas, Issue, SourceVersion } from '../../API_CONTRACT'
export type { Assembly, AssemblyPart, Atlas, Issue, SourceVersion }
export type OpenItem =
  | { kind: 'part' | 'case' | 'vendor' | 'person' | 'source' | 'order'; id: string }
  | { kind: 'import' | 'search' | 'handoff' | 'directory' }
export type Open = (v: OpenItem) => void
export const partView = (p: AssemblyPart): OpenItem => ({ kind: 'part', id: p.id })
export const caseView = (i: Issue): OpenItem => ({ kind: 'case', id: String(i.id) })
export const srcView = (s: SourceVersion): OpenItem => ({ kind: 'source', id: String(s.id) })
export const num = (n: number | null | undefined) =>
  n == null ? '—' : n.toLocaleString('en-US', { maximumFractionDigits: 2 })
export const day = (date?: string | null) =>
  date
    ? new Date(date.slice(0, 10) + 'T12:00:00').toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
      })
    : '—'
export const clean = (value: string) => value.replaceAll('_', ' ').replace(/^./, (x) => x.toUpperCase())
export const filename = (path: string) => path.split('#')[0].split('/').pop() || path
export const label = (p: AssemblyPart) =>
  p.name
    .split(' (')[0]
    .replace(' with Insert', '')
    .replace(' with Magnets', '')
    .replace(' with Cooling Jacket', '')
    .replace(/ MCB-.+/, '')
export const code = (p: Assembly) => p.id.replace(/^FG-/, '')
export const getPart = (a: Atlas, id: string) => a.parts.find((p) => p.id === id)
export const current = (a: Atlas) =>
  [...new Map([...a.sources].reverse().map((v) => [v.path, v])).values()].sort((a, b) => b.id - a.id)
export const active = (a: Atlas) =>
  a.issues
    .filter((i) => i.status !== 'resolved')
    .sort(
      (a, b) =>
        b.severity - a.severity ||
        Number(b.type === 'forecast_exposure') - Number(a.type === 'forecast_exposure'),
    )
export const title = (i: Issue) =>
  i.type === 'forecast_exposure' ? 'Weekly stock gap' : clean(i.type.replace('po_', 'PO_'))
export const isReview = (v: SourceVersion) => v.state === 'review' || v.state === 'failed'
export const match = (q: string, ...words: unknown[]) =>
  words.join(' ').toLowerCase().includes(q.trim().toLowerCase())
export const stats = (p: Assembly, part: AssemblyPart) =>
  p.forecast?.details.parts.find((row) => row.part === part.id)
export const planParts = (a: Atlas, p: Assembly) => p.bom.flatMap((row) => getPart(a, row.part) ?? [])
export async function api<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch('/api/' + url, options)
  const json = await res.json().catch(() => ({}))
  if (!res.ok || !json.ok)
    throw new Error(typeof json.detail === 'string' ? json.detail : 'Cannot reach the intelligence service.')
  return json.data
}
