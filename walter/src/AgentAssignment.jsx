import { useEffect, useState } from 'react'
import { Modal } from './UI'
import { productApi } from './product-data.mjs'
import chaserAvatar from './agents/chaser.png'
import detectiveAvatar from './agents/detective.png'
import guardAvatar from './agents/contract-guard.png'
import scoutAvatar from './agents/sourcing-scout.png'
import plannerAvatar from './agents/planner.png'
import negotiationAvatar from './agents/negotiation-prep.png'

const avatars = {
  Chaser: chaserAvatar,
  Detective: detectiveAvatar,
  'Data Detective': detectiveAvatar,
  detective: detectiveAvatar,
  'Contract Guard': guardAvatar,
  contract_guard: guardAvatar,
  'Sourcing Scout': scoutAvatar,
  sourcing_paths: scoutAvatar,
  Planner: plannerAvatar,
  planner: plannerAvatar,
  'Negotiation Prep': negotiationAvatar,
  negotiation_prep: negotiationAvatar,
}

export function AgentAssignment({ issueId, inline = false }) {
  const [assignment, update] = useState(null)
  const [opened, open] = useState(false)
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  const avatar = avatars[assignment?.agent] || chaserAvatar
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
      aria-label={assignment ? 'Assigned to ' + assignment.agent : 'Check agent assignment'} onClick={() => open(true)}>
      <img src={avatar} alt="" />
    </button>}
    {(opened || inline) && <Container {...containerProps}>
      <div className="agentIdentity">
        <span className="agentPortrait" title={assignment ? 'Assigned to ' + assignment.agent : 'Chaser'}
          role="img" aria-label={(assignment?.agent || 'Chaser') + ' avatar'}><img src={avatar} alt="" /></span>
        <div><small className="agentRole">Supplier follow-up</small>
          <h3>{assignment?.agent || 'Loading assignment…'}</h3>
        </div>
        {assignment && <span className="agentStatus">{assignment.status}</span>}
      </div>
      {error && <p role="alert">{error}</p>}
      {assignment && <>
        <ol className="agentTimeline">{assignment.timeline.map((event, index) => <li key={index}>
          <div className="agentEventHeading">
            <b>{event.kind === 'sent' ? 'Supplier request sent' : event.kind === 'draft' ? 'Request ready for review' :
              event.kind === 'approved' ? 'Request approved' : event.text}</b>
            {event.at && <time dateTime={event.at}>{new Date(event.at).toLocaleString(undefined, {
              month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
            })}</time>}
          </div>
          {event.body && <div className="agentMessage"><p className="multiline">{event.body}</p>
            {event.outbox_id && <small>Message #{event.outbox_id}</small>}
          </div>}
        </li>)}</ol>
        {assignment.messages.filter((message) => message.status === 'draft').map((message) =>
          <div className="productFact" key={message.id}>
            <label>Buyer name<input id={'buyer-' + message.id} defaultValue="" /></label>
            <button className="secondary" disabled={busy} onClick={() => {
              const buyer = document.getElementById('buyer-' + message.id).value.trim()
              if (!buyer) { fail('Enter the reviewing buyer’s name.'); return }
              void act('chaser/drafts/' + message.id + '/review', { action: 'approve', buyer })
            }}>Approve request</button>
          </div>)}
        <p className="agentFootnote">Email sending is disabled in this local demo.</p>
      </>}
    </Container>}
  </>
}
