/** Buyer-only measurements. Scores are estimates, and null means no qualifying evidence. */
export interface SupplierLearning {
  score: number | null
  score_basis: string
  score_inputs: Record<string, { successes: number, observations: number, smoothed_pct: number }>
  history: 'new' | 'provisional' | 'observed'
  playbook: string[]
  tactics: Array<{strategy: string, attempts: number, successes: number, estimated_success_pct: number, last_worked: boolean}>
  flexibility_pct: number | null
  median_price_reduction_pct: number | null
  priced_negotiations: number
  outcome_count: number
  last_outcome: {key: string, at: string, worked: boolean, strategy: string} | null
  trend: {completed_lines: number, window: number, first: LineWindow | null, latest: LineWindow | null,
    discrepancy_change_pp: number | null, supplier_fault_change_pp: number | null}
  discrepancy_types: Record<string, number>
}

interface LineWindow {
  from: string
  through: string
  discrepancies_pct: number
  supplier_faults_pct: number
}

export interface MaterialPerformance extends SupplierLearning {
  description: string
  uom: string
  ordered_units: number | null
  posted_units: number | null
  order_lines: number
  receipts: number
  spend_by_currency: Record<string, number>
  unpriced_lines: number
  observed_share_pct: number | null
  receipt_days: number
  last_receipt: string | null
  median_gap_days: number | null
  median_lead_days: number | null
  lead_observations: number
  on_time_pct: number | null
  avg_slip_days: number | null
  timed_lines: number
  quantity_accuracy_pct: number | null
  fault_count: number
  reliability_score: number | null
  mapping: {lead_days: number | null, share: number | null, moq: number | null,
    unit_price: number | null, currency: string, source: string} | null
  evidence: string[]
  delivery_window: SamplingWindow | null
  negotiation_window: SamplingWindow | null
  recent_lines: Array<{
    po_number: string, po_line: number | null, quantity: number | null, status: string,
    ordered: string | null, requested: string | null, agreed: string | null, actual: string | null,
    full_posted: string | null, receipts: Array<{id: string, quantity: number | null, posted: string | null}>,
    reasons: Array<{root_cause: string, reason: string, issue: string, key: string}>, sources: string[]
  }>
}

export interface SupplierMetrics extends SupplierLearning {
  materials: Record<string, MaterialPerformance>
  [key: string]: unknown
}

/** GET /api/profiles/materials/{part_id}. No supplier-facing route returns this comparison. */
export interface MaterialComparison {
  part_id: string
  scope: string
  suppliers: Array<MaterialPerformance & {supplier_id: string, name: string, category: string,
    qualification: string, hint: 'positive_benchmark' | 'slower_benchmark' | null}>
  limitations: string[]
}
interface SamplingWindow {start: string, end: string, days: number, observations: number}

/** GET /api/profiles/materials/{part_id}/activity. All links are inert suggestions. */
export interface MaterialActivity {
  part_id: string
  headline: string
  timeline: Array<{
    at: string, agent: string, action: string, narrative: string, supplier_id: string | null, href: string
  }>
  findings: Array<{agent: string, narrative: string, sources: string[], href: string}>
  next_actions: Array<{label: string, method: 'GET' | 'POST', href: string, supplier_id: string | null}>
}
