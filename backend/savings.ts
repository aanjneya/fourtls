/** POST /api/sourcing/savings freezes one approved comparison per PO line.
 * Post the identical basis with a settlement for each posted receipt.
 * EUR cost totals cover the entire receipt including rejected units.
 * GET returns one report per tracked PO line in the current workspace.
 */
export interface SavingsBasis {
  po_number: string; po_line: number; supplier_id: string; part_id: string;
  baseline_landed_unit_eur: number; projected_landed_unit_eur: number;
  projected_transition_eur: number; baseline_ref: string; projection_ref: string;
  approved_by: string; approved_on: string; capacity_units: number; capacity_ref: string;
}
export interface ReceiptSettlement {
  gr_number: string; received_units: number; accepted_units: number;
  invoice_line_ref: string; goods_eur: number; freight_eur: number;
  duty_insurance_eur: number; quality_cost_eur: number; transition_eur: number;
  freight_ref: string; quality_release_ref: string; finance_ref: string;
  reviewed_by: string; reviewed_on: string;
  matched_revenue_eur?: number; revenue_ref?: string;
}
export interface SavingsInput extends SavingsBasis { settlement?: ReceiptSettlement }
export interface SavingsReport {
  basis: SavingsBasis; status: 'projected' | 'partial' | 'reconciled' | 'review';
  ordered_units: number; received_units: number; accepted_units: number;
  projected_eur: number; projected_on_received_eur: number | null;
  realized_eur: number | null; variance_eur: number | null;
  margin_delta_pp: number | null; blockers: string[]; methodology: string;
  settlements: ReceiptSettlement[];
}

/** GET /api/sourcing/receipts/:part_id -> ReceiptMatch[] in the buyer workspace.
 * Missing values stay null. Only settled rows have reconciled Finance evidence.
 */
export interface ReceiptSource {
  source: string; row_id: number; ingested_at: string;
}
export interface ReceiptMatch {
  part_id: string; mock: boolean; po_number: string; po_line: number | null;
  supplier_id: string; gr_number: string; gr_date: string | null;
  received_units: number | null; ordered_units: number | null;
  status: 'review' | 'needs_baseline' | 'needs_settlement' | 'settled';
  blockers: string[]; missing_fields: string[]; missing_margin_fields: string[];
  po_source: ReceiptSource | null; gr_source: ReceiptSource | null;
  delivery_note: string | null; remark: string | null;
  basis: SavingsBasis | null; settlement: ReceiptSettlement | null;
}
