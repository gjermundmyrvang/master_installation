import type { GeneratedItem } from "../types/generatedItem";

export const sampleGeneratedItem: GeneratedItem = {
  id: "067bc907-3916-4278-a621-c0ff165dddec",
  task_id: "email",
  subject: "thanking a colleague for their help",
  content_type: "text/plain; charset=utf-8",
  storage_path: "email/88668f43-4163-4bd1-b6d8-0f8baaed7147.txt",
  created_at: "2026-12-07T13:40:58.718955Z",
  model: "gpt-6-astra",
  impact_estimation_method:
    "EcoLogits 0.12.0; provider=openai; electricity_mix_zone=NOR; estimates are ranges; lower precision warning may apply",
  energy_kwh_min: 0.0009426632470249862,
  energy_kwh_max: 0.002121213333934051,
  gwp_kgco2eq_min: 0.00006772667923848171,
  gwp_kgco2eq_max: 0.00010085572218149551,
  wcf_liters_min: 0.006728227503532604,
  wcf_liters_max: 0.015140089463843157,
};
