/** POST /api/sourcing/optimize. Each run is a read-only buyer scenario. */
export interface PortfolioInputs {
  annual_revenue_eur?: number;
  buyer_hour_eur?: number;
  annual_admin_hours_per_supplier?: number;
  fx?: Record<string, {eur_per_unit: number; as_of: string; approved_by: string; source: string}>;
  parts?: Record<string, {
    specification?: string;
    annual_units?: number;
    current_landed?: Record<string, {unit_price: number; currency: string; source: string}>;
    tooling_eur?: number;
    ramp_weeks?: number;
    buyer_hours?: number;
    avoided_charges?: {eur: number; source: string};
    max_lead_days?: number;
  }>;
}
export interface AllocationProposal {
  part_id: string; allocation: Record<string, number>; units_moved: number;
  basis: 'reference' | 'landed'; lead_days_saved: number | null;
  annual_savings_native: {currency: string; amount: number} | null;
  annual_savings_eur: number | null; net_12m_eur: number | null;
  buyer_hours: number; switching_cost_eur: number | null; payback_weeks: number | null;
  avoided_cost_eur: number; break_even_eur_per_unit: number | null;
  margin_delta_pp: number | null; blockers: string[]; evidence: string[];
  directions: string[]; risk_rating: string; risk_points_saved: number;
  case_ids: (number|string)[];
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
  assumptions: PortfolioInputs;
  options: {
    part_id: string; annual_units: number | null; current: Record<string,number>;
    proposals: AllocationProposal[]; blockers: string[];
    rfq: {supplier_id: string; quantities: number[]; terms: string}[];
  }[];
  investigate: Record<PortfolioObjective, PortfolioRecommendation>;
  proposals: Record<PortfolioObjective, PortfolioRecommendation>;
  methodology: string[];
}
