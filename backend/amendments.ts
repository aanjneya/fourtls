/** GET /api/contracts/amendments?supplier_id=... returns buyer-only draft comparisons.
 * Proposed terms cannot update award pricing, supplier capacity or purchase orders. */
export interface ContractAmendment {
  supplier_id: string
  contract: string | null
  amendment: number | null
  source: string
  agreement_source: string | null
  status: 'draft'
  signed: false
  buyer_only: true
  draft_date: string | null
  proposed_expiry: string | null
  signature_deadline: string | null
  renewal_deadline: string | null
  review_by: string | null
  review_status: 'pending' | 'overdue' | 'unknown'
  prices: {
    part_id: string
    currency: string
    current_until: string
    effective_from: string
    current: number
    signed_after: number
    signed_by: number
    spread_per_unit: number
    spread_pct: number
    matches_baseline: boolean | null
  }[]
  capacity: null | {
    shared: true
    units: number
    part_ids: string[]
    starts: string
    ends: string
    excess_subject_to_allocation: boolean
  }
  late_delivery: {
    current_weekly_pct: number | null
    current_cap_pct: number | null
    proposed_weekly_pct: number | null
    proposed_cap_pct: number | null
    waives_prior_claims: true | null
  }
  logistics: {
    sea: string | null
    air: string | null
    carrier_capacity_exclusion: true | null
  }
  evidence: {path: string; locator: string; quote: string}[]
  missing: string[]
  blockers: string[]
  action: string
}
