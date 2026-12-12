import { useState } from 'react'
import { RotateCcw, FileText } from 'lucide-react'
import { Modal } from './UI'
import { FindingCards, findingsFor, readable } from './ProductFindings'
import { AgentAssignment } from './AgentAssignment'

function EvidenceLinks({ atlas, records = [] }) {
  const links = new Map()
  for (const record of records) {
    const ref = typeof record === 'string' ? { path: record } : record
    if (!ref?.path) continue
    const source = atlas.sources.find((row) => row.path === ref.path && (!ref.sha256 || row.sha256 === ref.sha256))
    if (source) links.set(source.id, { source, locator: ref.locator })
  }
  if (!links.size) return null
  return <div className="buttons wrap productEvidence">
    {[...links.values()].map(({ source, locator }) => (
      <a className="textbtn" key={source.id} href={'/api/atlas/sources/' + source.id} download title={source.path}>
        <FileText size={14} /> {source.path.split('/').at(-1)}{locator && ' Â· ' + locator}
      </a>
    ))}
  </div>
}

export function ProductReview({ atlas, choice, refresh, refreshError, importScoped }) {
  const { part, mid } = choice
  const [finding, setFinding] = useState(null)
  const findings = findingsFor(choice)
  return <div className="activity">
    <div className="between">
      <div><h2>{part.name}</h2><p>{mid} · Drawing rev {part.rev || 'unavailable'}</p></div>
      <button className="iconbtn" title="Refresh product data" onClick={refresh}>
        <RotateCcw size={15} />
      </button>
    </div>
    {refreshError && <p role="status">{refreshError}</p>}
    <div className="eyebrow">Findings · {findings.length}</div>
    <div className="productPanelScroll">
      <FindingCards findings={findings} onSelect={setFinding} />
      {!findings.length && <p>{importScoped ? 'No new supplier follow-ups from the import for this component.' : 'No supplier follow-ups are needed for this component.'}</p>}
    </div>
    {finding && <Modal close={() => setFinding(null)} wide>
      <div className="eyebrow">{mid} · {finding.reference}</div>
      <h2>{finding.title}</h2>
      <p>{readable(finding.summary, atlas)}</p>
      <p>{readable(finding.reason, atlas)}</p>
      <EvidenceLinks atlas={atlas} records={finding.evidence} />
      <AgentAssignment issueId={finding.issueId} inline />
    </Modal>}
  </div>
}
