/** POST /api/negotiation/headroom. Buyer inputs are isolated what-if assumptions.
 * Monetary inputs must share one currency. Quantity and budget cover the same lot.
 * Lead and approval periods use calendar days. Daily usage is per production day.
 */
export interface HeadroomScenario {
  part_id: string
  supplier_id?: string
  as_of?: string
  available_units?: number
  daily_demand?: number
  safety_units?: number
  lead_days?: number
  approval_days?: number
  round_hours?: number
  reply_by?: string
  required_by?: string
  quantity?: number
  currency?: string
  max_unit_price?: number
  budget?: number
  alternative_landed_unit_price?: number
  transition_cost?: number
  offer_unit_price?: number
}

/** GET /api/negotiation/headroom returns an array. POST returns a single scenario. */
export interface BuyerHeadroom {
  part_id: string
  supplier_id: string | null
  site: string
  as_of: string
  snapshot_date: string | null
  products: string[]
  daily_demand: number | null
  book_units: number | null
  excluded_batches: string[]
  available_units: number | null
  safety_units: number | null
  production_days: number | null
  stockout_on: string | null
  safety_breach_on: string | null
  conditional_stockout_on: string | null
  inbound: {po_number: string, po_line: number, supplier_id: string, units: number,
            delivery_date: string, source: string}[]
  lead_days: number | null
  approval_days: number
  notice_reply_by: string | null
  decision_by: string | null
  negotiation_days: number | null
  round_hours: number | null
  round_basis: 'buyer' | 'median_first_reply' | null
  possible_rounds: number | null
  action: string
  constraints: string[]
  basis: string
  assumptions: Partial<HeadroomScenario>
  sources: string[]
  commercial: {
    currency: string | null
    reference_unit_price: number | null
    reference_source: string | null
    walk_away_unit_price: number | null
    price_limits: Record<string, number>
    max_increase_pct: number | null
    offer_over_limit: number | null
    action: string
  }
}
