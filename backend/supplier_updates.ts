/** Read-only buyer evidence, never authority to amend SAP or a confirmation. */
interface SupplierUpdateBase {
  id: string; part_id: string; supplier_id: string; source: string;
  evidence: string[]; blockers: string[]; action: string;
  buyer_approval_required: true; delta_days: number | null;
}

export interface RevisedSchedule extends SupplierUpdateBase {
  kind: 'revised_schedule'; status: 'review' | 'sap_pending' | 'confirmation_pending' | 'aligned';
  po_number: string; supplier_item: number | null; po_line: number | null;
  match: 'exact' | 'scaled' | 'unresolved'; quantity: number | null;
  confirmed_old: string | null; confirmed_new: string | null;
  sap_promised: string | null; oa_delivery: string | null; confirmation_id: string | null;
  remark: string;
}

export interface LeadTimeNotice extends SupplierUpdateBase {
  kind: 'lead_time_notice'; status: 'review' | 'planning_change';
  supplier_ref: string; effective_from: string | null;
  old_days: number | null; new_days: number | null; master_days: number | null;
  scope: 'new_orders_only' | 'unverified';
}
export type SupplierUpdate = RevisedSchedule | LeadTimeNotice;
