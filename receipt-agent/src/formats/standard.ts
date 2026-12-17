import { ReceiptWriter, type ReceiptFormat } from "../receipt.js";
import { formatCount, formatDate, formatLabel, formatTime, formatValue } from "../format.js";

// Conversion factors used by the EcoLogits calculator.
const WORLD_POPULATION = 8_000_000_000;
const PARTICIPANTS = WORLD_POPULATION / 100; // 1% of the world population
const DAYS_PER_YEAR = 365;
const YEARLY_MULTIPLIER = PARTICIPANTS * DAYS_PER_YEAR;
const WIND_TURBINE_KWH_PER_YEAR = 4_200_000;
const RETURN_FLIGHT_KG_CO2EQ = 177_000;
const OLYMPIC_POOL_LITERS = 2_500_000;

function equivalentRange(min: number | null, max: number | null, unitSize: number): string {
  if (min === null || max === null) return "n/a";

  const low = formatCount((min * YEARLY_MULTIPLIER) / unitSize);
  const high = formatCount((max * YEARLY_MULTIPLIER) / unitSize);
  return low === high ? low : `${low} to ${high}`;
}

/** The original receipt: all the numbers, printed in one go. */
export const standard: ReceiptFormat = ({ item, content, options }) => {
  const w = new ReceiptWriter(options);
  const { timezone } = options;

  // Header
  w.text("IMPACT RECEIPT", { align: "center", bold: true, large: true });
  w.text(`ref ${item.id.slice(0, 8)}`, { align: "center" });
  w.rule(true);

  w.row("Date", formatDate(item.created_at, timezone));
  w.row("Time", formatTime(item.created_at, timezone));
  w.row("Model", formatLabel(item.model));
  w.row("Task", formatLabel(item.task_id));

  w.blank();
  w.text("Subject:");
  w.quoted(item.subject);
  w.rule();

  // Response
  w.text("RESPONSE", { bold: true });
  w.blank();
  w.response(content);
  w.rule();

  // Per-item impacts
  w.text("ESTIMATED IMPACTS RELATED TO THIS REQUEST", { bold: true });

  const impact = (title: string, min: number | null, max: number | null, unit: string) => {
    w.blank();
    w.text(title, { bold: true });
    w.row("min", `${formatValue(min)} ${unit}`);
    w.row("max", `${formatValue(max)} ${unit}`);
  };

  impact("Energy use", item.energy_kwh_min, item.energy_kwh_max, "kWh");
  impact("Global warming potential", item.gwp_kgco2eq_min, item.gwp_kgco2eq_max, "kg CO2eq");
  impact("Water footprint", item.wcf_liters_min, item.wcf_liters_max, "L");
  w.rule(true);

  // World scale
  w.text("WHAT IF 1% OF THE PLANET DOES THE SAME EVERY DAY FOR 1 YEAR?", { bold: true });
  w.text(`1% of 8 billion people x ${DAYS_PER_YEAR} days`);

  const equivalent = (name: string, value: string, basis: string) => {
    w.blank();
    w.text(name, { bold: true });
    w.text(value);
    w.text(basis);
  };

  equivalent(
    "Wind turbines",
    equivalentRange(item.energy_kwh_min, item.energy_kwh_max, WIND_TURBINE_KWH_PER_YEAR),
    "yearly energy production",
  );
  equivalent(
    "Paris <-> NYC flights",
    equivalentRange(item.gwp_kgco2eq_min, item.gwp_kgco2eq_max, RETURN_FLIGHT_KG_CO2EQ),
    "based on GHG emissions",
  );
  equivalent(
    "Olympic pools",
    equivalentRange(item.wcf_liters_min, item.wcf_liters_max, OLYMPIC_POOL_LITERS),
    "based on water use",
  );
  w.rule(true);

  // Footer
  if (item.impact_estimation_method) w.text(item.impact_estimation_method, { align: "center" });
  w.blank();
  w.text("THANK YOU", { align: "center", bold: true });

  return w.lines;
};
