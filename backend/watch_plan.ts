import type { PortfolioInputs } from './portfolio'

/** POST /api/sourcing/watch/:part_id. Set inputs to null to retire an existing watch.
 * For replacement or retirement, include the version returned by the latest GET. */
export interface SourcingWatchRequest {
  owner: string
  source: string
  valid_until: string
  inputs: PortfolioInputs | null
  version?: number
}

/** GET /api/sourcing/watch/:part_id returns the latest watch or null. */
export interface SourcingWatch extends SourcingWatchRequest {
  id: number
  version: number
  part_id: string
  recorded_at: string
  status: 'active' | 'expired' | 'retired'
}

export interface WatchOpportunity {
  id: string
  part_id: string
  owner: string
  watch_id: number
  reason: 'watch_cost' | 'watch_time' | 'watch_overhead' | 'watch_blocked' | 'watch_expired'
  action: string
  due_on: string
  blockers: string[]
  evidence: string[]
  buyer_approval_required: true
  allocation?: Record<string, number>
  supplier_id?: string | null
  case_id?: string | null
  case_ids?: (number | string)[]
  annual_gross?: {currency: string; amount: number} | null
  lead_days_saved?: number | null
  projected_net_12m_eur?: number | null
  projected_margin_delta_pp?: number | null
  projected_buyer_hours_saved_12m?: number
  projected_supplier_count?: number
  suppliers_removed?: string[]
}
