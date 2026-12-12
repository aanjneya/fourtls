import type { AllocationProposal, PortfolioObjective, PortfolioReport } from './portfolio'

/** POST /api/sourcing/roadmap receives PortfolioInputs. All dates are calendar review dates. */
export interface SourcingRoadmap {
  as_of: string
  baseline: PortfolioReport['baseline']
  requests: {
    part_id: string
    action: string
    inquiry: PortfolioReport['options'][number]['inquiry']
    first_tier: AllocationProposal | null
    review_by: string
    blockers: string[]
    sources: string[]
  }[]
  alternatives: {
    rank: number
    review_by: string
    objectives: PortfolioObjective[]
    status: 'investigate' | 'buyer_review'
    changes: AllocationProposal[]
    blockers: string[]
    next_action: string
    checkpoints: {
      months: 3 | 6 | 12
      review_on: string
      actions: string[]
      projected_net_eur: number | null
      projected_margin_delta_pp: number | null
      projected_buyer_hours_saved: number | null
      projected_supplier_count: number | null
      weighted_lead_days_saved: number | null
    }[]
  }[]
  guidance: string[]
}
