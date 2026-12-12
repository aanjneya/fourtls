/** Capacity is in individual units. The workbook supplies no binding annual commitment. */
export interface CapacityMonth {
  month: string
  line: string | null
  available_units: number | null
  nameplate_units: number | null
  committed_units: number | null
  free_units: number | null
  planning_ceiling_units: number | null
  lead_days: number | null
  comment: string | null
  conflict: boolean
  blockers: string[]
  evidence: string[]
}

export interface CapacityReport {
  supplier_id: string
  part_id: string
  award_year: number
  workbook: string
  status: 'conflict' | 'incomplete' | 'indicative'
  months: CapacityMonth[]
  missing_months: string[]
  observed_available_units: number | null
  observed_free_units: number | null
  annual_capacity_units: null
  action: string
  evidence: string[]
  blockers: string[]
}
