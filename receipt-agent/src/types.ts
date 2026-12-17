export type GeneratedItem = {
  id: string;
  task_id: string;
  subject: string;
  content_type: string;
  storage_path: string;
  created_at: string;
  model: string;
  impact_estimation_method: string | null;
  energy_kwh_min: number | null;
  energy_kwh_max: number | null;
  gwp_kgco2eq_min: number | null;
  gwp_kgco2eq_max: number | null;
  wcf_liters_min: number | null;
  wcf_liters_max: number | null;
  // Only present after supabase/migration.sql has been applied.
  print_claimed_at?: string | null;
  printed_at?: string | null;
};
