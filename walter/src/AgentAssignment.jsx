import { useEffect, useState } from 'react'
import { Modal } from './UI'
import { productApi } from './product-data.mjs'

export function AgentAssignment({ issueId, inline = false }) {
  const [assignment, update] = useState(null)
  const [opened, open] = useState(false)
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  async function reload() {
    try {
      const rows = await productApi('assignments')
      update(rows.find((row) => row.issue_id === issueId))
      fail('')
    } catch (failure) { fail(failure.message) }
  }
  useEffect(() => {
    void reload()
    if (!opened && !inline) return
    const timer = setInterval(reload, 5000)
    return () => clearInterval(timer)
  }, [issueId, opened, inline])
  async function act(path, body) {
    wait(true)
    try { await productApi(path, { body }); await reload() }
    catch (failure) { fail(failure.message) }
    finally { wait(false) }
  }
  const Container = inline ? 'section' : Modal
  const containerProps = inline ? { className: 'inlineAgentActivity' } : { close: () => open(false), wide: true }
  return <>
    {!inline && <button className="agentAvatar" title={assignment ? 'Assigned to ' + assignment.agent : 'Check agent assignment'}
      aria-label={assignment ? 'Assigned to ' + assignment.agent : 'Check agent assignment'} onClick={() => open(true)}>C</button>}
    {(opened || inline) && <Container {...containerProps}>
      <div className="eyebrow">Supplier follow-up agent</div>
      <h3>{assignment ? 'Assigned to ' + assignment.agent : 'Loading assignment…'}</h3>
      {error && <p role="alert">{error}</p>}
      {assignment && <>
        <p><b>{assignment.status}</b></p>
        <ol className="agentTimeline">{assignment.timeline.map((event, index) => <li key={index}>
          <b>{event.text}</b>{event.at && <small>{new Date(event.at).toLocaleString()}</small>}
          {event.body && <p className="multiline">{event.body}</p>}
        </li>)}</ol>
        {assignment.status === 'Ready to prepare request' &&
          <button className="primary" disabled={busy} onClick={() => act('assignments/' + issueId + '/prepare', {})}>
            {busy ? 'Preparing…' : 'Prepare supplier request'}
          </button>}
        {assignment.messages.filter((message) => message.status === 'draft').map((message) =>
          <div className="productFact" key={message.id}>
            <label>Buyer name<input id={'buyer-' + message.id} defaultValue="" /></label>
            <button className="secondary" disabled={busy} onClick={() => {
              const buyer = document.getElementById('buyer-' + message.id).value.trim()
              if (!buyer) { fail('Enter the reviewing buyer’s name.'); return }
              void act('chaser/drafts/' + message.id + '/review', { action: 'approve', buyer })
            }}>Approve request</button>
          </div>)}
        <p>Local demo approval is recorded with email sending disabled. Supplier replies appear here when processed by the backend.</p>
      </>}
    </Container>}
  </>
}
