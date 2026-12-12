import type { PortfolioInputs, PortfolioReport } from './portfolio'
import type { SourcingRoadmap } from './roadmap'
import type { ReplyReview } from './reply_review'
import type { SavingsReport } from './savings'

export interface BuyerAction {
  change_id?: string
  reason: string
  owner: string
  action: string
  supplier_id: string | null
  case_id: string | null
  due_on: string | null
  evidence: string[]
  missing: string[]
}

export interface ComparableRfq {
  delivery: 'automatic' | 'buyer_review' | 'offline'
  case_id: string | null
  assigned: boolean
  suppliers: {
    supplier_id: string
    status: string | null
    next: string
  }[]
}

/** One part changes at a time. Other parts still consume shared supplier capacity. */
export interface SourcingAdvice {
  as_of: string
  part_id: string
  watch: import('./watch_plan').SourcingWatch | null
  assumptions: PortfolioInputs
  option: PortfolioReport['options'][number]
  roadmap: SourcingRoadmap
  reviews: ReplyReview[]
  next_actions: BuyerAction[]
  savings: SavingsReport[]
  receipt_counts: Record<import('./savings').ReceiptMatch['status'], number>
  buyer_approval_required: true
}

/** References to external, signed release records. Email does not update this ledger. */
export interface RevisionEvidence {
  part_id: string
  supplier_id: string
  change_id: string
  revision: string
  decision: 'released' | 'held' | 'drawing_issued'
  response_to_inbox_id?: number
  recorded_by: string
  decision_on: string
  record_ref: string
  drawing_ref?: string
  supplier_confirmation_ref?: string
  engineering_ref?: string
  ppap_ref?: string
  quality_ref?: string
  valid_until?: string
  tooling_inbox_id?: number
  tooling_ref?: string
}
export interface RevisionRecord extends RevisionEvidence {
  id: number
  recorded_at: string
}
