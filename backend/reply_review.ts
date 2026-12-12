/** GET /api/negotiation/cases/:case_id/review. Buyer evidence only. */
export interface ReplyEvidence {
  check: string; excerpt: string; action: string
}
export interface SupplierReplyReview {
  supplier_id: string
  inbox_id: number | null
  outbox_id: number | null
  status: string | null
  rounds: number
  move: 'invite' | 'review_draft' | 'wait' | 'verify' | 'clarify' | 'engineering' | 'counter' | 'compare' | 'escalate' | 'stop'
  next: string
  missing_terms: string[]
  promised_reply_by: string | null
  drawing_record_id: number | null
  requested_revision: string | null
  quoted_revision: string | null
  tooling: {currency: string | null; amount: number | null; additional_weeks: number | null} | null
  delivery_term: string | null
  indicative_price: {currency: string; amount: number} | null
  evidence: ReplyEvidence[]
  clarification: string | null
  counter: {supplier_id: string; target_price: number; target_lead_days: number; strategy: string} | null
}
export interface ReplyReview {
  case_id: string; part_id: string; as_of: string; deadline: string; buyer_approval_required: true
  suppliers: SupplierReplyReview[]
}
