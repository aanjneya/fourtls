import { useEffect, useState } from 'react'
import { Modal } from './UI'
import { productApi } from './product-data.mjs'
import { Loading, LoadingRows, Skeleton } from './LoadingState'
import chaserAvatar from './agents/chaser.png'
import detectiveAvatar from './agents/detective.png'
import guardAvatar from './agents/contract-guard.png'
import scoutAvatar from './agents/sourcing-scout.png'
import plannerAvatar from './agents/planner.png'
import negotiationAvatar from './agents/negotiation-prep.png'

export const avatars = {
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
  const [loaded, update] = useState(null)
  const [opened, open] = useState(false)
  const [failure, fail] = useState(null)
  const assignment = loaded && loaded.issueId === issueId ? loaded.assignment : undefined
  const error = failure && failure.issueId === issueId ? failure.message : ''
  const avatar = avatars[assignment?.agent] || chaserAvatar
  useEffect(() => {
    if (issueId == null) return
    const request = new AbortController()
    async function reload() {
      try {
        const rows = await productApi('assignments', { signal: request.signal })
        if (request.signal.aborted) return
        update({ issueId, assignment: rows.find((row) => row.issue_id === issueId) || null })
        fail(null)
      } catch (cause) {
        if (!request.signal.aborted) fail({ issueId, message: cause.message })
      }
    }
    void reload()
    const timer = opened || inline ? setInterval(reload, 5000) : null
    return () => { request.abort(); clearInterval(timer) }
  }, [issueId, opened, inline])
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
          {issueId != null && assignment === undefined && !error ? <Skeleton width={104} height={16} />
            : <h3>{assignment?.agent || 'Agent activity'}</h3>}
        </div>
        {assignment && <span className="agentStatus">{assignment.status}</span>}
      </div>
      {error && <p role="alert">{error}</p>}
      {issueId != null && assignment === undefined && !error && <Loading label="Loading agent activity"><LoadingRows count={2} /></Loading>}
      {(issueId == null || assignment === null) && !error && <p>No agent is assigned to this finding.</p>}
      {assignment && <>
        <ol className="agentTimeline">{assignment.timeline.map((event, index) => <li key={index}>
          <div className="agentEventHeading">
          <b>{event.kind === 'sent' ? 'Supplier request sent' : event.kind === 'draft' ? 'Supplier request prepared' :
              event.kind === 'approved' ? 'Request approved' : event.text}</b>
            {event.at && <time dateTime={event.at}>{new Date(event.at).toLocaleString(undefined, {
              month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
            })}</time>}
          </div>
          {event.body && <div className="agentMessage"><p className="multiline">{event.body}</p>
            {event.outbox_id && <small>Message #{event.outbox_id}</small>}
          </div>}
        </li>)}</ol>
      </>}
    </Container>}
  </>
}
