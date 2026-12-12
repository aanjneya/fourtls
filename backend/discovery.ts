/** POST /api/sourcing/discover. Unverified leads stay outside the approved supplier master. */
export interface DirectorySupplier {
  supplier_id: string;
  name: string;
  country: string;
  source: string;
  part_ids?: string[];
  categories?: string[];
  annual_capacity?: number | null;
  lead_days?: number | null;
  certifications?: string[];
}
export interface SupplierCatalogue {
  suppliers: DirectorySupplier[];
}
/** Only this standardized capability leaves the buyer workspace for a public search. */
export type PublicCapability = 'aluminium_die_casting' | 'plastic_injection_molding'
  | 'pcb_assembly' | 'industrial_labels' | 'corrugated_packaging'
  | 'commercial_printing' | 'permanent_magnets' | 'rotor_assembly';
export interface DiscoveryQuery {
  part_id: string;
  public_capability?: PublicCapability | null;
  catalogue?: SupplierCatalogue;
  countries?: string[];
  annual_units?: number;
  max_lead_days?: number;
  required_certifications?: string[];
}
export interface DiscoveryReport {
  part_id: string;
  category: string;
  origin: 'buyer' | 'external' | 'public_search' | 'unavailable';
  public_capability: PublicCapability | null;
  warning: string | null;
  searched: number;
  excluded: Record<string, number>;
  candidates: (DirectorySupplier & {
    match: 'part' | 'category' | 'capability';
    reasons: string[];
    verification_required: string[];
    status: 'unverified';
  })[];
}

export interface BackupScoutReport {
  state: 'pending' | 'complete';
  checked_at: string | null;
  internal_records_checked: number;
  external_status: 'pending' | 'searched' | 'unavailable';
  candidates: DiscoveryReport['candidates'];
}
