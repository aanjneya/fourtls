/** POST /api/chaser/drafts/:outbox_id/resolve → OutboxMessage.
 * Buyer records provider evidence for interrupted delivery. This never dispatches mail. */
export interface DispatchResolution {
  buyer: string
  outcome: 'confirmed_sent' | 'confirmed_unsent'
  evidence: string
}

/** POST /api/chaser/poll. Recovered and unresolved values are outbox IDs. */
export interface MailPollReport {
  polled: boolean
  steps: number
  reason?: string
  error?: string
  recovered?: number[]
  unresolved?: number[]
  new?: number
  matched?: number
  escalated?: number
}
