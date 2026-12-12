/**
 * API_CONTRACT.ts
 *
 * Single source of truth for shared API endpoints, request/response payloads,
 * and domain types across frontend and backend.
 *
 * Rule: Update this contract FIRST before implementing or changing integrations.
 * Backend: Python/FastAPI in backend/ (models in backend/core/models.py must match these types).
 */

export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface ApiResponse<T> {
  ok: boolean;
  data?: T;
  error?: ApiError;
  mocked?: boolean;
}

export interface HealthCheckResponse {
  status: 'ok' | 'degraded';
  mockMode: boolean;
  replayEnabled?: boolean;
  /** Changes with new agent activity or drop status. Polling clients may reuse a recent complete snapshot. */
  activity_version?: string;
  lastDrop?: {mode?: string; label?: string; status: string; run_id: string; failures: RunResult['failures']} | null;
  lastRiskCheck?: {at: string; run_id: string; trigger?: string | null; grades_changed: number | null;
    suppliers: number | null; sources: Record<string, number>;
    unavailable: Record<string, {reason: string; last_known_at: string | null}>; failures?: ActionRun['failures']} | null;
  timestamp: string;
  dataRoot: string;
  agents: string[];
}

/** Where a fact or finding comes from (path is relative to the portal data root). */
export interface Evidence {
  path: string;
  source_kind?: string;
  locator: string; // e.g. "row 12", "page 2"
  sha256: string;
  quote: string;
}

/** The decision-time citation plus a bounded excerpt when its words match an ingested source. */
export interface DecisionSource {
  evidence: Evidence;
  title: string;
  excerpt: string | null;
  published: string | null;
}

export type IssueKind = 'missing_info' | 'copies_at_risk' | 'human_check';

/** FINDING FORMAT v1 (.brain/DATA_FORMAT.md): the one shape every agent uses to hand a problem on. */
export type SubjectType = 'part' | 'supplier' | 'shipment' | 'po' | 'product' | 'document' | 'drop';
export type ActionType =
  | 'email' | 'expedite' | 'second_source' | 'safety_stock' | 'reallocate'
  | 'use_old_revision' | 'block_stock' | 'human_review' | 'other';

export interface Impact {
  owner?: string;
  horizon?: string;
  product_id: string;
  copies_at_risk: number | null;
  hours_buffer: number | null;
  due_by: string | null; // ISO datetime
  cost_eur: number | null;
  note: string;
}

export interface SuggestedAction {
  type: ActionType;
  label: string;
  target: string;
  owner: 'chaser' | 'planner' | 'human' | '';
  cost_eur: number | null;
  copies_gained: number | null;
}
export type IssueStatus = 'open' | 'routed' | 'asked' | 'resolved' | 'reopened';

export interface Issue {
  id: number;
  fingerprint: string;
  type: string; // e.g. tracker_mismatch, stale_feed, rev_blocked, single_source
  kind: IssueKind;
  severity: number; // 1 info · 2 watch · 3 answer today · 4 copies at risk · 5 line stops
  summary: string; // one-line headline for a manager
  reason: string;
  subject_type: SubjectType | '';
  subject_id: string;
  part_id: string;
  supplier_id: string;
  shipment_id: string;
  po_number: string;
  product_id: string;
  impact: Impact | Record<string, never>;
  suggested_actions: SuggestedAction[];
  confidence: number | null;
  schema_version: number;
  evidence: Evidence[];
  status: IssueStatus;
  raised_by: string;
  created_at: string;
  updated_at: string;
}

export interface ApprovalAssignment {
  required_role: string; signing_role: string; person: string | null; basis: string;
  org_source: string | null; policy_source?: string;
}

export interface SampleWindow {
  as_of: string; requested_on?: string; sample_days: number; sample_by: string; first_delivery: string;
  days_between: number; source: string;
  request_by_for_delivery?: string;
}

export interface MarketObservation {
  yes_pct: number; disruption_outcome: 'Yes' | 'No'; question_id: string | null; closes_at: string | null; scope_basis?: string;
  previous_yes_pct?: number;
}

export interface SupplyExposure {
  supplier: string;
  /** Last stored grades for the named supplier, sourced material and products connected by the effective BOM. */
  rating_path?: {tier: 'supplier' | 'part' | 'product'; id: string; name: string;
    rating: string; previous: string | null; reason: string}[];
  /** Open buying records the buyer can check while external applicability is unverified. */
  verification_orders?: {po: string; line: number | null; material: string; promised: string | null}[];
  component: string;
  component_name?: string;
  assembly: string | null;
  assembly_name?: string;
  share: number | null;
  effective_after: string | null;
  packing_closes_before_notice?: string | null;
  uncertainties?: string[];
  qualification_gate?: {
    assessment: string; signers: ApprovalAssignment[]; effective: string; evidence: Evidence;
  } | null;
  sample_offers?: {text: string; source: string; days?: number}[];
  /** Scenario using the supplier's quoted sample interval and earliest open PO date. */
  sample_window?: SampleWindow | null;
  lead_days: number | null;
  previous_lead_days: number | null;
  order_value?: {amount: number; currency: string} | null;
  delivery_history?: {material:string; site:string; count:number; on_time:number; first:string; last:string;
    recent:{po:string; line:number; promised:string; arrived:string; days_from_promise:number; source:string}[]} | null;
  orders: {po: string; line: number | null; quantity: number | null; promised: string; status?: string}[];
  supplier_rating: string | null;
  score_basis?: {internal: number; external_raw: number; external_cap: number; external: number; total: number} | null;
  last_grade_change?: {
    previous: string; current: string;
    drivers: {factor: string; before: number; after: number}[];
  } | null;
  other_drivers?: {factor: string; points: number}[];
  signals: {factor: string; text: string; points: number; sources: {
    evidence: Evidence; origin: string; title?: string; published: string | null;
    provider?: string; scope?: string; observed_at?: string | null; last_known_at?: string | null; market?: MarketObservation | null;
    material_matches?: {part:string; description:string; term:string; evidence:Evidence[]}[];
  }[]}[];
}

export interface DecisionOption {
  launch_priority?: { evidence: Evidence; preordered: number | null; all_demand_preordered: boolean; rationale: string | null };
  shipment_checks?: {field: 'status' | 'eta'; readings: {value: string; source: string; note: string}[]}[];
  approval_basis?: {po: string; order_eur: number; fee_eur: number; total_eur: number;
    lines: {line: number; material: string; quantity: number; unit_price: number; value_eur: number}[]};
  /** Optional, separately authorized correspondence on an assigned internal review. */
  followup_for?: number;
  exposure?: SupplyExposure;
  product_id?: string;
  horizon?: 'future';
  review_brief?: string;
  button_label?: string;
  currency?: string;
  label: string;
  description: string;
  cost_eur: number | null;
  copies_gained: number | null;
  actions: Record<string, unknown>[];
  risk_note: string;
  /** Planner options carry the chosen option's forecast and policy result. */
  remaining_shortfall?: number | null;
  approval_value_eur?: number | null;
  approvers?: string[];
  approval_roles?: string[];
  assignments?: ApprovalAssignment[];
  needs_approval?: boolean;
  available?: boolean;
  evidence?: Evidence[];
}

export type DecisionStatus = 'proposed' | 'approved' | 'rejected' | 'executed' | 'outdated';

export interface DecisionCard {
  id: number;
  issue_ids: number[];
  title: string;
  summary: string; // one line for the exec: risk -> recommended action
  problem: string;
  reasoning: string; // full "why", shown on demand
  evidence: Evidence[];
  options: DecisionOption[];
  recommended: number | null; // index into options
  approver: string; // from the customer's approval matrix
  approver_reason: string;
  needs_approval: boolean; // false = executed automatically (autonomy switch "auto")
  decide_by: string | null;
  status: DecisionStatus;
  chosen_option: number | null;
  decided_by: string;
  decided_at: string | null;
  created_by: string;
  created_at: string;
}

/** A ranked, actionable option and every source card supporting it. */
export interface BuyerQueueEntry {
  latest_grade_change?: {supplier: string; previous: string; current: string; run_id: string; trace_id: number};
  tracking_signal?: {supplier_rating: string; title: string; text: string; observed_at: string | null;
    evidence: Evidence; same_shipment_source: boolean; selected_for_rating: boolean};
  freight_comparison?: {
    fee_per_additional_copy: number | null;
    preferred: boolean;
    alternatives: {label: string; fee: number; gain: number}[];
    /** Chosen fee and copies minus the best other service for this same line. */
    difference?: {alternative: string; fee_eur: number; copies: number};
  };
  on_time_recovery: boolean;
  shared_shipment: string | null; // Alternatives using the same edition and shipment line share capacity
  key: string;
  decision_id: number;
  option_index: number;
  version: string;
  edition: string;
  part: string | null;
  decide_by: string | null;
  option: DecisionOption;
  next_step: string;
  requirements: string[];
  sources: {decision_id: number; option_index: number; issue_ids: number[]; related_review: boolean}[];
  evidence: Evidence[];
}

export interface Forecast {
  id: number;
  computed_at: string;
  product_id: string;
  edition: string;
  deadline: string | null;
  still_to_pack: number | null;
  projected_packed: number | null;
  shortfall: number | null;
  limiting_part: string;
  details: Record<string, unknown>;
}

export interface RiskScore {
  id: number;
  entity_type: 'part' | 'supplier' | 'product';
  entity_id: string;
  grade: number; // 1 safe .. 6 critical
  rating: string; // AAA..CCC
  reasons: { text: string; evidence?: Evidence[]; shipment_observations?: {
    shipment_ids: string[]; title: string; summary: string; evidence: Evidence; observed_at: string | null; selected_for_rating: boolean;
  }[]; signal_inputs?: Record<string, {
    provider: string; title: string; summary: string; evidence: Evidence; live: boolean; scope: string;
    published: string | null; observed_at: string | null; last_known_at?: string; shipment_ids?: string[]; market?: MarketObservation;
  }[]> }[];
  computed_at: string;
}

/** Decision-specific records. Each milestone comes from a linked finding, decision, mail, reply or forecast. */
export interface DecisionHistory {
  decision_id: number;
  events: {
    at: string; actor: string; title: string; detail: string;
    record: {type: 'issue' | 'decision' | 'outbox' | 'inbox' | 'forecast'; id: number};
    trace_id?: number; run_id?: string;
  }[];
}

export interface AgentLogEntry {
  id: number;
  ts: string;
  run_id: string;
  agent: string;
  action: string; // e.g. handle:files.changed, raise_issue, llm_call, error, todo
  detail: string;
  evidence: Evidence[];
  data: Record<string, unknown>;
}

/** Values used in the buyer's activity lanes. Full evidence remains at /api/trace?trace_id=. */
export type BuyerActivity = Pick<AgentLogEntry, 'id' | 'run_id' | 'ts' | 'agent' | 'action' | 'detail' | 'data'>;

export interface OutboxMessage {
  id: number;
  supplier_id: string;
  issue_id: number | null;
  decision_id: number | null;
  to_email: string;
  language: string;
  subject: string;
  body: string;
  body_en: string;
  status: 'draft' | 'approved' | 'sent' | 'replied' | 'failed' | 'escalated' | 'rejected' | 'sending';
  created_at: string;
  sent_at: string | null;
  sent_copy_pending?: boolean | null; // Live SMTP accepted, awaiting IMAP Sent filing when true
  message_id: string; // Message-ID we sent; replies are matched by In-Reply-To
  run_id: string;
}

export interface CustomerSetup {
  demo_buyer?: string;
  site?: string;
  timezone?: string;
  currency?: string;
  customer: string;
  autonomy: { mode: 'control' | 'auto'; auto_execute_below_eur: number };
  tiered_autonomy?: { auto_send_categories: string[]; buyer_approval_required: string[] };
  approval_matrix: { below_eur: number | null; approvers: string[] }[];
}

export interface FieldChange {
  id: number;
  ts: string;
  run_id: string;
  table_name: string;
  row_id: number;
  entity_key: string;
  field: string;
  old_value: string | null;
  new_value: string | null;
  change_type: 'fill' | 'overwrite';
  source: string; // file or email the new value came from
  agent: string;
  reason: string;
  confidence: number | null;
  issue_id: number | null;
}

export interface InboxMessage {
  /** First projection in the acceptance run that cites this message, by product. */
  forecast_at_confirmation?: {
    product_id: string; edition: string; forecast_id: number; projected_packed: number | null; shortfall: number | null;
    change_from_previous: number | null; joint_confirmations: number; dock_released: boolean | null;
    recorded_at: string; trace_id: number; run_id: string;
  }[];
  id: number;
  supplier_id: string;
  outbox_id: number | null;
  issue_id: number | null;
  from_email: string;
  subject: string;
  body: string;
  body_en: string;
  language: string;
  received_at: string;
  processed: boolean;
  result: Record<string, unknown> & {
    qualification_correspondence?: {review_id: number; decision_id: number};
  };
}

/** Structured supplier advice on the approved PO line. A supplier cannot release the receiving dock. */
export interface DeliveryAdvice {
  po_number: string;
  po_line: number;
  shipment_id: string;
  revision: string;
  quantity: number;
  arrival: string; // ISO timestamp with timezone at the receiving site
  supersedes_inbox_id?: number; // explicit correction to earlier accepted advice
}

export interface SupplierQuote extends DeliveryAdvice {
  mode: 'expedite' | 'air' | 'pickup';
  incremental_cost_eur: number; // all-in extra charge to the existing PO
  valid_until: string;
}

export interface ReplyRequest {
  quote?: SupplierQuote; // conditional alternative; mutually exclusive with delivery
  delivery?: DeliveryAdvice; // requires matching decision-linked outbox_id
  supplier_id: string;
  body: string;
  issue_id?: number;
  outbox_id?: number;
  from_email?: string;
  subject?: string;
  language?: string;
}

export interface ActionRun {
  status: 'completed' | 'partial';
  failures: {agent: string; event: string; trace_id: number}[];
  run_id: string;
  steps: number;
}

export interface RunResult extends ActionRun {
  drop_id: number;
  label: string;
  added: number;
  changed: number;
  removed: number;
  open_issues: number;
}

export interface RunRequest {
  added?: string[]; // omit everything = reprocess the whole data folder
  changed?: string[];
  removed?: string[];
  label?: string;
  reset?: boolean;
}

export interface DecideRequest {
  version?: string; // From the buyer queue. A material change requires a refresh (409).
  by: string;
  option?: number; // default: recommended; invalid indexes return 422, stale cards 409
  approvals?: string[]; // additional signers for jointly approved options
}

/** One clean data table (purchase_orders, order_confirmations, goods_receipts, stock, shipments, ...). */
export interface TruthTableInfo {
  table: string;
  rows: number;
}

/** Risk-to-Action Playbook types (Agent 6: Path-to-Upgrade, Pre-Emptive Chasing, 2nd-Source Scout, Circuit Breakers). */
export interface RiskUpgradeLever {
  id: string;
  title: string;
  category: 'decision' | 'second_source' | 'quality' | 'buffer';
  part_id: string;
  supplier_id: string;
  cost_eur: number;
  copies_gained: number | null;
  delta_points: number;
  cumulative_score: number;
  cumulative_grade: number;
  cumulative_rating: string;
  decision_id: number | null;
  option_index: number | null;
  approver: string;
  executable: boolean;
  rationale: string;
  evidence: Evidence[];
}

export interface ProductUpgradePlan {
  product_id: string;
  product_name: string;
  current_score: number;
  current_grade: number;
  current_rating: string;
  projected_score: number;
  projected_grade: number;
  projected_rating: string;
  total_cost_eur: number;
  levers: RiskUpgradeLever[];
}

export interface PreemptiveChaseAlert {
  alert_id: string;
  supplier_id: string;
  supplier_name: string;
  country: string;
  language: string;
  shipment_id: string;
  po_number: string;
  part_id: string;
  provider: string;
  category: string;
  signal_title: string;
  signal_score: number;
  lead_time_advantage_hours: number;
  draft_subject: string;
  draft_body: string;
  draft_body_en: string;
  status: 'ready' | 'dispatched' | 'blocked_anti_spam';
  evidence: Evidence[];
}

export interface SecondSourceCandidate {
  name: string;
  country: string;
  city: string;
  corridor_rating: string;
  corridor_score: number;
  lead_time_days: number;
  est_unit_price_eur: number | null;
  qualification_weeks: number;
  certifications: string[];
  why_decorrelated: string;
}

export interface SecondSourceScout {
  discovery: { part_id: string; public_capability: import('./backend/discovery').PublicCapability | null };
  simulated: boolean;
  part_id: string;
  part_name: string;
  current_supplier_id: string;
  current_supplier_name: string;
  blocked_country: string;
  current_score: number;
  current_grade: number;
  current_rating: string;
  projected_dual_score: number;
  projected_dual_grade: number;
  projected_dual_rating: string;
  safe_corridors: { country: string; rating: string; score: number }[];
  candidates: SecondSourceCandidate[];
  rfq_subject: string;
  rfq_body: string;
  evidence: Evidence[];
}

export interface CircuitBreakerAction {
  entity_type: 'supplier' | 'product';
  entity_id: string;
  entity_name: string;
  grade: number;
  rating: string;
  score_0_100: number;
  label: string;
  force_human_approval: boolean;
  freeze_new_auto_pos: boolean;
  qc_inspection: string;
  share_cap_pct: number | null;
  escalate_approver_tiers: number;
  share_shifts: { part_id: string; from_supplier: string; to_supplier: string; new_split: string }[];
  rules_triggered: string[];
  reason: string;
  evidence: Evidence[];
}

export interface RiskPlaybookResponse {
  computed_at: string;
  autonomy_mode: 'control' | 'auto';
  upgrade_plans: ProductUpgradePlan[];
  preemptive_alerts: PreemptiveChaseAlert[];
  second_source_scouts: SecondSourceScout[];
  circuit_breakers: CircuitBreakerAction[];
  liquidity_swaps: LiquiditySwapOffer[];
}

/** Working-Capital Liquidity Swap ("Liquidity Beats Rush Fees" — C2FO/Taulia + Live Keyless ECB FX). */
export interface LiquiditySwapOffer {
  swap_id: string;
  decision_id: number | null;
  supplier_id: string;
  supplier_name: string;
  country: string;
  po_number: string;
  part_id: string;
  part_name: string;
  rush_label: string;
  rush_surcharge_eur: number;
  po_value_eur: number;
  payment_terms_days: number;
  accelerated_settlement_days: number;
  days_accelerated: number;
  annual_cost_of_capital_pct: number;
  treasury_cost_eur: number;
  net_ebitda_savings_eur: number;
  supplier_currency: string;
  ecb_fx_rate: number;
  supplier_payout_local: number;
  fx_as_of: string;
  fx_live: boolean;
  offer_pitch: string;
  status: 'ready' | 'offered';
}

export interface LiquiditySwapRequest {
  swap_id: string;
  supplier_id: string;
  po_number?: string;
  part_id?: string;
  offer_pitch: string;
}

export interface PreemptiveChaseRequest {
  alert_id: string;
  supplier_id: string;
  shipment_id?: string;
  po_number?: string;
  part_id?: string;
  ask: string;
}

/** Zero-Login Native-Language Supplier Magic-Link (Kill the PDF Forever — Direction #9). */
export interface SupplierLinkContext {
  outbox_id: number;
  token: string;
  magic_path: string;
  customer_name: string;
  supplier_id: string;
  supplier_name: string;
  country: string;
  language: 'PL' | 'KO' | 'ZH' | 'DE' | 'EN';
  to_email: string;
  po_number: string;
  po_line: number;
  shipment_id: string;
  part_id: string;
  part_name: string;
  required_revision: string;
  default_quantity: number;
  default_arrival_iso: string;
  default_quote_cost_eur: number;
  original_subject: string;
  original_body: string;
  original_body_en: string;
  status: string;
  already_replied: boolean;
  decision_id: number | null;
  issue_id: number | null;
}

export interface SupplierLinkRespondRequest {
  token: string;
  response_type: 'confirm' | 'quote';
  po_number: string;
  po_line: number;
  shipment_id: string;
  revision: string;
  quantity: number;
  arrival: string;
  quote_mode?: 'expedite' | 'air' | 'pickup';
  incremental_cost_eur?: number;
  valid_until?: string;
  note?: string;
}

/**
 * Route registry — keep endpoint paths and HTTP methods in sync here.
 * Backend base URL in dev: http://localhost:8000
 */
export const API_ROUTES = {
  SCORES: '/api/observability/scores', // GET ?limit= -> GuardrailScore[]
  FEEDBACK: '/api/observability/feedback', // POST HumanFeedback -> GuardrailScore
  ROOT_CAUSES: '/api/detective/root-causes', // GET -> RootCause[]
  SUPPLIER_CAUSES: '/api/detective/root-causes/:supplier_id',
  PROFILES: '/api/profiles/suppliers', // GET -> ProcurementProfile[]
  PROFILE: '/api/profiles/suppliers/:supplier_id', // GET -> ProcurementProfile with contacts
  STRATEGY: '/api/profiles/suppliers/:supplier_id/strategy', // POST StrategyOutcome
  CUSTOMER_PROFILE: '/api/profiles/customer', // GET -> ProcurementCustomer | null
  BENCHMARKS: '/api/profiles/benchmarks', // GET -> BenchmarkReport
  CONTRACT_TERMS: '/api/contracts/terms', // GET -> ContractTerm[]
  CONTRACT_AMENDMENTS: '/api/contracts/amendments', // GET -> ContractAmendment[]
  CONTRACT_AUDITS: '/api/contracts/audits', // GET -> ContractAudit[]
  SOURCING_PATHS: '/api/sourcing/paths', // GET -> TransitionPath[]
  PART_PATHS: '/api/sourcing/paths/:part_id',
  NEGOTIATION_BRIEF: '/api/negotiation/brief/:supplier_id', // GET -> NegotiationBrief
  MATERIAL_ACTIVITY: '/api/profiles/materials/:part_id/activity', // GET
  MATERIAL_PEERS: '/api/profiles/materials/:part_id', // GET MaterialComparison
  HEADROOM: '/api/negotiation/headroom', // GET baseline or POST assumptions
  PORTFOLIO: '/api/sourcing/optimize', // GET baseline or POST assumptions
  ROADMAP: '/api/sourcing/roadmap', // POST PortfolioInputs -> SourcingRoadmap
  SOURCING_WATCH: '/api/sourcing/watch/:part_id', // GET or POST SourcingWatchRequest -> SourcingWatch | null
  RECEIPT_MATCHES: '/api/sourcing/receipts/:part_id', // GET -> ReceiptMatch[]
  RELEASE_HISTORY: '/api/sourcing/releases/:part_id', // GET -> RevisionRecord[]
  RECORD_RELEASE: '/api/sourcing/releases', // POST RevisionEvidence -> RevisionRecord
  ADVISOR: '/api/sourcing/advisor/:part_id', // GET or POST PortfolioInputs -> SourcingAdvice
  COMPARABLE_RFQ: '/api/negotiation/comparable-rfq/:part_id', // GET or POST {} -> ComparableRfq
  CAPACITY: '/api/sourcing/capacity', // GET -> CapacityReport[]
  SUPPLIER_UPDATES: '/api/sourcing/supplier-updates', // GET -> SupplierUpdate[]
  OPPORTUNITY_REFRESH: '/api/sourcing/opportunities/refresh', // POST -> OpportunityReport
  ROUND_REVIEW: '/api/negotiation/cases/:id/review', // GET -> ReplyReview
  RESOLVE_DISPATCH: '/api/chaser/drafts/:outbox_id/resolve', // POST DispatchResolution -> OutboxMessage
  OPPORTUNITIES: '/api/sourcing/opportunities', // GET -> OpportunityReport
  DISCOVERY: '/api/sourcing/discover', // POST DiscoveryQuery -> DiscoveryReport
  BACKUP_SCOUT: '/api/sourcing/scout/:part_id', // GET -> BackupScoutReport | null
  SAVINGS: '/api/sourcing/savings', // GET -> SavingsReport[], POST SavingsInput -> SavingsReport
  BRIEF_DRAFT: '/api/negotiation/brief/:supplier_id/draft', // POST -> OutboxMessage
  ROUNDS: '/api/negotiation/cases', // GET list or POST OpenRound
  ROUND: '/api/negotiation/cases/:id', // GET -> SourcingRound
  INVITE: '/api/negotiation/cases/:id/invite', // POST InviteSupplier
  OFFER: '/api/negotiation/cases/:id/offers', // POST VerifyOffer
  ADVICE: '/api/negotiation/cases/:id/advice', // POST InviteSupplier -> NegotiationAdvice
  COUNTER: '/api/negotiation/cases/:id/counter', // POST CounterOffer
  CLOSE: '/api/negotiation/cases/:id/close', // POST CloseRound
  OUTREACH: '/api/chaser/outreach', // POST OutreachRequest -> OutboxMessage
  REVIEW_DRAFT: '/api/chaser/drafts/:outbox_id/review', // POST ReviewDraft -> OutboxMessage
  ATLAS: '/api/atlas',
  LAUNCH_PROOF: '/api/launch/proof', // POST no body, studio only, isolated Acme replay
  NEGOTIATION: '/api/atlas/negotiation', // GET NegotiationCase or null when the documents cannot be linked
  HANDOFF: '/api/atlas/handoff', // POST prepare + monitor, GET current watch
  IMPORT: '/api/atlas/import',
  SOURCE: '/api/atlas/sources/:id',
  HEALTH: '/api/health', // GET -> HealthCheckResponse
  RUN: '/api/run', // POST RunRequest -> RunResult
  REPLAY: '/api/replay', // POST ?upto=N -> RunResult[]
  REPLAY_STEP: '/api/replay/step', // POST -> next real drop through the agents (demo: "a new drop arrives")
  WATCH_CHECK: '/api/watch/check', // POST -> live portal check now (no-op in MOCK mode)
  DROPS: '/api/drops', // GET
  ISSUES: '/api/issues', // GET ?status= -> Issue[]
  CONFLICTS: '/api/conflicts', // GET
  FORECAST: '/api/forecast', // GET -> Forecast[]; ?current=true -> compact latest projection per product
  ISSUE: '/api/issues/:id', // GET -> Issue
  DECISION: '/api/decisions/:id', // GET -> DecisionCard
  SAMPLE_WINDOW: '/api/decisions/:id/sample-window', // GET ?requested_on=YYYY-MM-DD&option= -> SampleWindow, read-only comparison
  DECISION_HISTORY: '/api/decisions/:id/history', // GET ?option= -> DecisionHistory, including the request that supplied a priced quote
  DECISION_SOURCE: '/api/decisions/:id/evidence/:index', // GET -> DecisionSource, index in the stored card evidence
  BUYER_QUEUE: '/api/buyer-queue', // GET -> BuyerQueueEntry[] in execution priority order
  DECISIONS: '/api/decisions', // GET ?status= or ?for_buyer=true (current decisions and follow-up records)
  DECISION_APPROVE: '/api/decisions/:id/approve', // POST DecideRequest
  DECISION_REJECT: '/api/decisions/:id/reject', // POST DecideRequest, an assigned signer can decline the recommendation
  TRACE: '/api/trace', // GET ?limit=&agent=&run_id=&trace_id=&product_id= -> AgentLogEntry[].
  ACTIVE_AGENTS: '/api/agents/active', // GET -> Array<{agent: string; task: string; run_id: string; started_at: string}>.
  BUYER_ACTIVITY: '/api/buyer-activity', // GET -> BuyerActivity[]; latest 400 steps without document payloads
  RISK: '/api/risk', // GET -> RiskScore[]; ?current=true selects the latest grade per entity before ranking
  RISK_REFRESH: '/api/risk/refresh', // POST -> ActionRun; recheck external signals against current orders
  RISK_PLAYBOOK: '/api/risk/playbook', // GET -> RiskPlaybookResponse (Path-to-Upgrade, Pre-Emptive Chasing, 2nd-Source Scout, Circuit Breakers, Liquidity Swaps)
  RISK_PREEMPTIVE_CHASE: '/api/risk/preemptive-chase', // POST PreemptiveChaseRequest -> dispatches rate-limited pre-emptive supplier check
  RISK_LIQUIDITY_SWAP: '/api/risk/liquidity-swap', // POST LiquiditySwapRequest -> offers 48h early payment in exchange for waiving rush fees
  SUPPLIER_LINK: '/api/supplier-link/:outbox_id', // GET -> SupplierLinkContext (zero-login native-language magic link)
  SUPPLIER_LINK_RESPOND: '/api/supplier-link/:outbox_id/respond', // POST SupplierLinkRespondRequest -> structured DeliveryAdvice/SupplierQuote directly to inbox
  OUTBOX: '/api/outbox', // GET ?part_id= -> OutboxMessage[]
  PART_JOURNEY: '/api/part-journey', // GET ?material_id= -> rows of the part_journey view
  SETUP: '/api/setup', // GET -> CustomerSetup (approval matrix + autonomy switch)
  CHANGES: '/api/changes', // GET ?table= -> FieldChange[] (change log of the source of truth)
  INBOX: '/api/inbox', // GET ?with_forecast=true adds linked historical outcomes; POST records a supplier reply
  TRUTH: '/api/truth', // GET -> TruthTableInfo[] (clean data tables built by Watcher + Ingest, with row counts)
  TRUTH_ROWS: '/api/truth/:table', // GET ?limit=&q= -> rows of one data table (source = first file, last_source = file that changed it last)
  ORDERS: '/api/orders', // GET -> AutonomousOrder[]; POST CreateOrderRequest -> AutonomousOrder
  ORDERS_STATUS: '/api/orders/status', // GET -> OrderLiveStatus
  ORDERS_POLL: '/api/orders/poll', // POST -> { polled, matched, updated_orders }
  ORDER: '/api/orders/:id', // GET -> AutonomousOrder
  ORDER_PROCEED: '/api/orders/:id/proceed', // POST -> AutonomousOrder (proceed with received quotes now)
  ORDER_PUSH: '/api/orders/:id/push', // POST PushOrderRequest -> AutonomousOrder
  ORDER_APPROVE: '/api/orders/:id/approve', // POST ApproveOrderRequest -> AutonomousOrder
  ORDER_CANCEL: '/api/orders/:id/cancel', // POST -> AutonomousOrder
  ORDER_READ: '/api/orders/:id/read', // POST -> AutonomousOrder
} as const;

// GET /api/atlas • the current material, evidence and issue graph.
// GET /api/atlas/sources/{id} • download the exact bytes of a version.
// POST /api/atlas/import • multipart "files", including relative folder paths.
// POST /api/atlas/demo/reset-ecp48 • restores the configured isolated ECP-48 demo baseline.
export interface SourceVersion {
  id: number; path: string; sha256: string; bytes: number; run_id: string; created_at: string;
  state: 'mapped' | 'indexed' | 'review' | 'failed'; note: string; tables: string[];
  links: string[]; mapping: Record<string,string>; excerpt: string;
}
export interface AssemblyPart {
  id: string; name: string; category: string; rev: string; source: string;
  suppliers: {id:string; name:string; share:number|null; days:number|null; source:string; note:string; notice:PriceNotice|null}[];
  lots: {batch:string; quantity:number|null; as_of:string; source:string}[];
  orders: {number:string; supplier_id:string; buyer:string; unit_price:number|null; currency:string; order_date:string|null; line:number|null; supplier:string; quantity:number|null; date:string|null; status:string;
    source:string; confirmations: {id:string; supplier_id:string; note:string; quantity:number|null; date:string|null; source:string}[];
    receipts: {id:string; supplier_id:string; quantity:number|null; date:string|null; source:string}[]}[];
  inbound: {id:string; origin:string; reference:string; mode:string; note:string; supplier_id:string; supplier:string; eta:string|null; status:string; source:string; orders:string[]}[];
}
export interface Assembly {
  id:string; name:string; plan:number|null; source:string;
  bom:{part:string; quantity:number; source:string}[];
  forecast: null | (Forecast & {details:{as_of:string; days_of_cover:number; first_shortage_date:string;
    parts:{part:string;on_hand:number;daily_demand:number;days_of_cover:number}[]}});
}
export interface Atlas {
  handoff?:Handoff|null;
  ecp48_demo_reset?:boolean;
  ecp48_demo_finding_ids?:number[];
  employees:Employee[]; vendors:SupplierProfile[]; locations:Location[];
  customer:string; site:string; buyer:string; brand:string; offline:boolean;
  products:Assembly[]; parts:AssemblyPart[]; sources:SourceVersion[]; issues:Issue[];
  conflicts:{entity_id:string;field:string;value_a:string;value_b:string;source_a:string;source_b:string}[];
  changes:FieldChange[]; counts:Record<string,number>; drafts:{issue_id:number;body:string}[];
  activity:BuyerActivity[];
}
export interface ImportReport {
  added:number; changed:number; skipped:number; status:'completed'|'partial'|'unchanged';
  run_id?:string; review:string[]; failures?:ActionRun['failures'];
  new_finding_ids?:number[]; simulated_requests?:number;
  demo_emails_sent?:number; email_failures?:number;
}
export interface PriceNotice {
  previous:number; price:number; currency:string; from:string; source:string;
}
export interface DockPass {
  part:string; name:string; shipment:string; reference:string; supplier:string; mode:string;
  owner:string; order:string; line:number; alias:string; eta:string|null; slot:string;
  observations:{status:string;source:string;note:string}[];
  confirmation:string; ordered:number; confirmed:number; posted:number; remaining:number;
  need:number; stock:number; gap:number; due:string|null;
  evidence:string[]; action:string; missing_tracker:boolean;
}
export interface Handoff {
  intake:{author:string; role:string; source:string; text:string; engine:string; checks:string[]; reference:string};
  as_of:string; products:number; focus:DockPass;
  priority:DockPass|null; late:string|null;
  precedent:{order:string; line:number; quantity:number; steps:{date:string; id:string; quantity:number; remaining:number; source:string}[]}|null;
}
export interface Employee {
  name:string; department:string; role:string; site:string; email:string; source:string; quote?:string|null;
}
export interface SupplierProfile {
  id:string; name:string; legal:string; category:string; city:string; country:string; qualification:string;
  terms:string; incoterm:string; contact:string; email:string; source:string;
}
export interface Location {
  id:string; name:string; lat:number; lon:number; source:string
}

// POST /api/launch/proof returns ApiResponse<LaunchProof>. Amounts here are currency units.
// The files are fixed on the studio host. This replay never uses the active workspace.
interface LaunchDrop {
  file: string; sha256: string; handlers: number; agents: string[];
}
export interface LaunchProof {
  mode: 'offline';
  baseline: { files: number; notice: boolean; orders: number; suppliers: number };
  letter: LaunchDrop & {
    requested: number; issued: string; effective: string; respond: string;
    drivers: string; increase: number;
  };
  part: { id: string; name: string; products: string[]; volume: number };
  order: {
    number: string; line: number; quantity: number; currency: string;
    before: number; after: number; unchanged: boolean;
  };
  draft: string;
  suppliers: {
    id: string; name: string; onTime: number; matched: number; posted: number;
    leadDays: number; shipments: number;
  }[];
  sharedPort: string;
  change: { id: string; previous: string; required: string; from: string };
  portal: (LaunchDrop & { supplier: string; quoted: string; withdrawn: string[]; action: string }) | null;
}

// A read-only negotiation case. Money deltas are in hundredths of the letter currency.
// A supplier confirmation proves one matching line. It never establishes new capacity.
export interface NegotiationCase {
  supplier: string; alternate: string; focus: string; currency: string;
  letter: string; issued: string; effective: string; respond: string; increase: number;
  drivers: string; agreement: string | null; noticeDays: number | null;
  memo: string; year: number; volume: number; floor: number; originalShare: number;
  products: string[];
  components: {
    id: string; name: string; current: number; requested: number; products: string[];
    alternatives: {id: string; status: string}[];
  }[];
  exposure: {
    order: string; line: number; part: string; quantity: number; difference: number;
    source: string; date: string; confirmation: string | null; status: string;
  }[];
  routes: {shipment: string; supplier: string; origin: string | null; sources: string[]}[];
  change: {source: string; from: string; revision: string; previous: string; useUp: boolean} | null;
  prior: {order: string; source: string; quantity: number; revision: string; placed: string; due: string}[];
  renewal: {
    supplier: string; deadline: string; expires: string; current: string; fallback: string;
    source: string; parts: string[];
  } | null;
}

// Procurement intelligence projections. Monetary values are unknown until priced in the stated currency.
export interface HumanFeedback {
  trace_id: string; name: 'buyer_approved' | 'tactic_outcome'; value: number; comment?: string;
}
export interface GuardrailScore {
  id: number; trace_id: string; name: string; value: number; comment: string;
  data_type: string; created_at: string;
}
export interface RootCause {
  supplier_id: string; issue_id: number | null; po_number: string; po_line: number | null;
  part_id: string; discrepancy: string; reason: string; impacts_profile: boolean;
  root_cause: 'supplier_fault' | 'acme_stale_po' | 'handoff_unentered_pdf' | 'carrier_delay' | 'unknown';
  evidence: Partial<Evidence>[];
}
export interface ProcurementProfile {
  supplier_id: string; category: string; reliability_score: number | null; grade: string;
  on_time_pct: number | null; avg_slip_days: number | null; reply_hours: number | null;
  quantity_accuracy_pct: number | null; discrepancy_count: number; fault_count: number;
  negotiation_difficulty: number | null; benchmark: 'faster' | 'average' | 'slower' | 'unknown';
  metrics: import('./backend/learning').SupplierMetrics; contacts?: ProcurementContact[];
}
export interface ProcurementContact {
  supplier_id: string; name: string; email: string; language: string; tone: string;
  worked_strategies: string[]; avoid_strategies: string[];
}
export interface ProcurementCustomer {
  customer: string; workflows: Record<string, unknown>; preferences: Record<string, string>;
  guardrails: Record<string, unknown>; headroom?: import('./backend/headroom').BuyerHeadroom[];
}
export interface PeerCohort {
  category: string | null; suppliers: number; sample_sizes: Record<string, number>;
  reply_hours: number | null; avg_slip_days: number | null;
  on_time_pct: number | null; quantity_accuracy_pct: number | null;
}
export interface BenchmarkReport {
  scope: string; statistic: string; global: PeerCohort; categories: Record<string, PeerCohort>;
}
export interface StrategyOutcome { strategy: string; worked: boolean; contact_email?: string; part_id?: string; observation_id?: string; evidence?: string }
export interface ContractTerm {
  supplier_id: string; part_id: string; source: string; quote: string; currency: string;
  effective_from: string | null; effective_to: string | null; unit_price: number | null;
  details: Record<string, unknown>;
}
export interface ContractAudit {
  supplier_id: string; part_id: string; po_number: string; po_line: number | null;
  kind: string; reason: string; currency: string; exposure: number | null;
  approver: string; evidence: Partial<Evidence>[]; details: Record<string, unknown>;
}
export interface TransitionPath {
  supplier_id: string; part_id: string; alternative_id: string;
  path: 'hold_renegotiate' | 'dual_source_70_30' | 'full_switch';
  switching_cost_eur: number | null; annual_savings_eur: number | null;
  avoided_cost_eur: number | null; net_12m_eur: number | null; payback_weeks: number | null;
  lead_time_delta_days: number | null; buyer_hours: number; risk_rating: string;
  milestones: string[]; advantages: string[]; disadvantages: string[]; details: Record<string, unknown>;
}
export interface NegotiationBrief {
  supplier_id: string; profile: ProcurementProfile | null; contact: ProcurementContact | null;
  headroom?: import('./backend/headroom').BuyerHeadroom | null;
  supplier: string; part_id: string; strategy: string; audit_count: number;
  agreement: ContractTerm | null; agreement_as_of: string | null;
  notice: Record<string, unknown> | null; requires_approval: true;
  price_history: {po_number: string; po_line: number | null; date: string | null;
    unit_price: number | null; currency: string; source: string}[];
  alternative_status: 'unavailable' | 'blocked' | 'requires_quote';
  audits: ContractAudit[]; batna: TransitionPath | null; draft: string;
}
export interface OutreachRequest {
  supplier_id: string; category: 'routine_status' | 'quote_request' | 'positive_benchmark'
    | 'commercial_dispute' | 'price_pushback' | 'slower_benchmark' | 'escalation';
  po_number?: string; part_id?: string; draft_only?: boolean;
}
export interface ReviewDraft { action: 'approve' | 'edit' | 'reject'; buyer: string; body?: string }

export interface FindingAgentAssignment {
  issue_id: number;
  agent: string;
  status: string;
  issue_status: string;
  timeline: { at: string | null; text: string; kind: string; body?: string; outbox_id?: number }[];
  messages: OutboxMessage[];
}
// GET /api/assignments returns FindingAgentAssignment[].
// POST /api/assignments/:issue_id/prepare reserves an unsent draft and returns its assignment.

export * from './backend/learning'
export * from './backend/headroom'
export * from './backend/portfolio'
export * from './backend/roadmap'
export * from './backend/discovery'
export * from './backend/savings'
export * from './backend/reply_review'
export * from './backend/recovery'
export * from './backend/advisor'
export * from './backend/watch_plan'
export * from './backend/amendments'
export * from './backend/capacity'
export * from './backend/supplier_updates'
export interface OpportunityReport {
  interval_minutes: number
  state: 'pending' | 'current' | 'stale'
  checked_at: string | null
  trigger: string | null
  last_change: null | {
    at: string; run_id: string; opened: string[]; revised: string[]; withdrawn: string[]
  }
  opportunities: (import('./backend/watch_plan').WatchOpportunity | {
    id: string; part_id: string; reason: string; action: string; evidence: string[]
    part_ids?: string[]; change_id?: string; owner?: string; supplier_id?: string | null; case_id?: string | null; due_on?: string | null
    allocation?: Record<string, number>; lead_days_saved?: number | null
    annual_gross?: {currency: string; amount: number} | null; blockers: string[]
  })[]
}
export interface OpenRound {
  part_id: string; specification: string; quantity: number; currency: string;
  deadline: string; buyer: string; supplier_ids: string[]; additional_quantities?: number[];
  max_unit_price?: number; max_lead_days?: number;
}
export interface InviteSupplier { supplier_id: string }
export interface CounterOffer extends InviteSupplier {
  target_price: number; target_lead_days: number; strategy: string;
}
export interface VerifyOffer {
  inbox_id: number; buyer: string; unit_price: number; lead_days: number; capacity: number;
  currency: string; valid_until: string; specification: string; quantity: number;
  confirmed_landed: true; evidence: string;
}
export interface CloseRound {
  buyer: string; reason: string; preferred_inbox_id?: number;
  outcomes?: {supplier_id: string; worked: boolean; strategy: string}[];
}
export interface SourcingRound extends OpenRound {
  id: string; mock: boolean; status: 'open' | 'closed'; created_at: string;
  timeline: {at: string; action: string; [key: string]: unknown}[];
  offers: (VerifyOffer & {supplier_id: string; blockers: string[]; annual_cost: number})[];
  actions: {supplier_id: string; next: string; outbox_id: number | null; inbox_id: number | null;
    review_flags: {check: string; excerpt: string; action: string}[];
    status: string | null; playbook: string[]; candidates: Omit<VerifyOffer, 'confirmed_landed' | 'buyer'>[]}[];
  recommendation: {inbox_id: number; reason: string} | null;
  decision: CloseRound | null;
}

export interface NegotiationAdvice {
  supplier_id: string; headroom: import('./backend/headroom').BuyerHeadroom | null;
  next: string; playbook: string[]; rationale: string[];
  source: 'model_selection' | 'evidence_rules'; tactic: string;
  counter: CounterOffer | null;
}

export type OrderMode = 'live_email';
export type OrderStage = 'spec' | 'selecting' | 'negotiating' | 'awaiting_approval' | 'approved' | 'cancelled';

export interface OrderLiveStatus {
  ready: boolean;
  mock_mode: boolean;
  chaser_send: boolean;
  llm_ready: boolean;
  llm_provider: string;
  mail_ready: boolean;
  mail_address: string;
  missing: string[];
  catalog_parts: { id: string; name: string }[];
}

export interface OrderSpec {
  part_id: string;
  part_name: string;
  category: string;
  is_custom_item: boolean;
  quantity: number;
  target_unit_price: number | null;
  currency: string;
  target_date: string | null;
  max_lead_days: number | null;
  required_revision: string | null;
  urgency: 'standard' | 'urgent';
  policy_checks: { code: string; label: string; detail: string; severity: 'info' | 'warning'; source?: string }[];
  evidence: string[];
  parser_source: 'llm' | 'rules';
}

export interface OrderSupplierCandidate {
  supplier_id: string;
  name: string;
  city: string;
  country: string;
  contact_name: string;
  contact_email: string;
  on_time_pct: number | null;
  avg_slip_days: number | null;
  lead_days: number;
  unit_price: number;
  currency: string;
  unit_price_eur: number;
  risk_rating: string;
  qualification: string;
  score: number;
  selected: boolean;
  rationale: string;
  warnings: string[];
  is_discovered?: boolean;
}

export interface NegotiationTurn {
  id: string;
  round: number;
  sender: 'walter' | 'supplier' | 'system';
  actor_name: string;
  text: string;
  proposed_price: number | null;
  currency: string;
  proposed_lead_days: number | null;
  delta_pct: number | null;
  citations: string[];
  created_at: string;
  outbox_id?: number | null;
  inbox_id?: number | null;
}

export interface OrderProposal {
  supplier_id: string;
  supplier_name: string;
  part_id: string;
  part_name: string;
  revision: string | null;
  quantity: number;
  opening_unit_price: number;
  negotiated_unit_price: number;
  currency: string;
  total_cost: number;
  total_cost_eur: number;
  savings_amount: number;
  savings_pct: number;
  lead_days: number;
  promised_date: string;
  approvers: string[];
  policy_basis: string;
  evidence: string[];
  po_number?: string | null;
}

export interface OrderNotification {
  id: string;
  at: string;
  stage: OrderStage;
  title: string;
  detail: string;
  tone: 'info' | 'active' | 'success' | 'warning';
}

export interface AutonomousOrder {
  id: string;
  prompt: string;
  mode: OrderMode;
  stage: OrderStage;
  status_message: string;
  unread: boolean;
  is_custom_item: boolean;
  part_id: string;
  part_name: string;
  spec: OrderSpec | Record<string, never>;
  candidates: OrderSupplierCandidate[];
  selected_supplier_id: string;
  selected_supplier_name: string;
  messages: NegotiationTurn[];
  proposal: OrderProposal | Record<string, never>;
  notifications: OrderNotification[];
  buyer: string;
  po_number: string;
  outbox_id: number | null;
  mock: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateOrderRequest {
  prompt: string;
  custom_email?: string | null;
}

export interface PushOrderRequest {
  instruction: string;
}

export interface ApproveOrderRequest {
  buyer: string;
}
