/** POST /api/sourcing/optimize. Each run is a read-only buyer scenario. */
export interface IndicativeTier {
  supplier_id: string; min_share_pct: number; max_share_pct: number;
  unit_price: number; currency: string; delivery_term: string; lead_days: number;
  transit_days?: number; as_of: string; valid_until: string | null;
  award_year: number; source: string; exclusions: string[];
}
export interface PortfolioInputs {
  annual_revenue_eur?: number;
  change_parts?: string[];
  shared_capacity_units?: Record<string, number>;
  buyer_hour_eur?: number;
  annual_admin_hours_per_supplier?: number;
  fx?: Record<string, {eur_per_unit: number; as_of: string; approved_by: string; source: string}>;
  parts?: Record<string, {
    specification?: string;
    indicative_tiers?: IndicativeTier[];
    annual_units?: number;
    current_landed?: Record<string, {unit_price: number; currency: string; source: string}>;
    tooling_eur?: number;
    tooling_dispositions?: Record<string, {
      inbox_id: number; engineering_ref: string; finance_ref: string; quality_ref: string
    }>;
    ramp_weeks?: number;
    buyer_hours?: number;
    avoided_charges?: {eur: number; source: string};
    max_lead_days?: number;
  }>;
}
export interface SourcingTier {
  basis: 'landed' | 'reference' | 'indicative' | 'unquoted';
  source: string; transit_days?: number | null; valid_until?: string | null;
  supplier_id: string; name: string; units: number; unit_price: number | null;
  currency: string; delivery_term: string; lead_days: number | null; case_id: string | null;
}
export interface AllocationProposal {
  current_terms: SourcingTier[]; target_terms: SourcingTier[];
  receiving_supplier: string | null; cautions: string[];
  annual_before_eur: number | null; annual_after_eur: number | null;
  tooling_eur: number; buffer_cash_eur: number | null; ramp_weeks: number; buffer_weeks: number;
  part_id: string; allocation: Record<string, number>; units_moved: number;
  basis: 'reference' | 'indicative' | 'landed'; lead_days_saved: number | null;
  annual_savings_native: {currency: string; amount: number} | null;
  annual_savings_eur: number | null; net_12m_eur: number | null;
  buyer_hours: number; switching_cost_eur: number | null; payback_weeks: number | null;
  avoided_cost_eur: number; break_even_eur_per_unit: number | null;
  margin_delta_pp: number | null; blockers: string[]; evidence: string[];
  directions: string[]; risk_rating: string; risk_points_saved: number;
  case_ids: (number|string)[];
  negotiation_target: null | {
    supplier_id: string; quantity: number; currency: string;
    break_even_unit_price: number; annual_baseline: number; other_tiers_cost: number;
    current_rate: number | null; if_current_rate_held: number | null; basis: string;
  };
}
export type PortfolioObjective = 'cheapest' | 'fastest' | 'leanest' | 'resilient' | 'balanced';
export interface PortfolioRecommendation {
  changes: AllocationProposal[]; supplier_count: number; suppliers_removed: string[];
  buyer_hours_saved_12m: number; net_12m_eur: number | null; margin_delta_pp: number | null;
  weighted_lead_days_saved: number | null; mean_risk_points_saved: number;
  next_action: string;
}
export interface PortfolioReport {
  baseline: {supplier_count: number; suppliers: string[]; annual_units: number};
  as_of: string; assumptions: PortfolioInputs;
  gross_opportunities: Record<string, AllocationProposal[]>;
  options: {
    part_id: string; annual_units: number | null; current: Record<string,number>;
    proposals: AllocationProposal[]; blockers: string[];
    sources: string[]; protected: string[]; minimum_share_pct: number;
    award_year: number | null; memo_status: 'current' | 'upcoming' | 'expired' | 'none';
    cautions: string[];
    tooling_inbox_ids: Record<string, number>;
    release_checks: {
      supplier_id: string; change_id: string; revision: string; effective_from: string;
      status: 'missing' | 'held' | 'expired' | 'released' | 'drawing_issued'; record_id: number | null;
      valid_until: string | null; evidence: string[]; tooling: boolean; reviewer: string | null;
    }[];
    revision_checks: {supplier_id: string; quote: string; change: string; warning: string}[];
    inquiry: null | {part_id: string; supplier_ids: string[]; currency: string;
      quantity: number; additional_quantities: number[]};
    rfq: {supplier_id: string; quantities: number[]; terms: string; delivery_term: string}[];
  }[];
  investigate: Record<PortfolioObjective, PortfolioRecommendation>;
  proposals: Record<PortfolioObjective, PortfolioRecommendation>;
  methodology: string[];
}
