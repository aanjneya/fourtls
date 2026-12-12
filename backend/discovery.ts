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
export interface DiscoveryQuery {
  part_id: string;
  catalogue?: SupplierCatalogue;
  countries?: string[];
  annual_units?: number;
  max_lead_days?: number;
  required_certifications?: string[];
}
export interface DiscoveryReport {
  part_id: string;
  category: string;
  origin: 'buyer' | 'external' | 'unavailable';
  warning: string | null;
  searched: number;
  excluded: Record<string, number>;
  candidates: (DirectorySupplier & {
    match: 'part' | 'category';
    reasons: string[];
    verification_required: string[];
    status: 'unverified';
  })[];
}
