/**
 * Turns the abstract impact numbers into things people can picture.
 * Every comparison is driven by the assumptions below, so they are easy to change.
 */
export const ASSUMPTIONS = {
  /** A drinking glass of water. */
  glassLiters: 0.25,
  /** Battery of a typical smartphone, roughly 15 Wh. */
  phoneBatteryKwh: 0.015,
  /** Tailpipe emissions of an average petrol or diesel car. */
  carKgCo2PerKm: 0.12,
  /** Energy use of an average electric car. */
  electricCarKwhPerKm: 0.17,
  earthCircumferenceKm: 40_075,
  olympicPoolLiters: 2_500_000,
  /** Paris to New York and back, same figure as the standard receipt uses. */
  returnFlightKgCo2eq: 177_000,
  /** How many people send the same request in the "at scale" part of the script. */
  peopleAtScale: 1_000_000_000,
};

/** One number from a min/max range. Null if either end is missing. */
export function mid(min: number | null, max: number | null): number | null {
  return min === null || max === null ? null : (min + max) / 2;
}

/** Rounds to two significant digits: 0.152 -> 0.15, 1234 -> 1,200, 20,600,000 -> "21 million". */
export function spoken(value: number): string {
  const abs = Math.abs(value);
  const sig2 = (n: number) => Number(n.toPrecision(2));
  const plain = (n: number) => n.toLocaleString("en-GB", { maximumFractionDigits: 8 });

  if (abs >= 1e9) return `${plain(sig2(value / 1e9))} billion`;
  if (abs >= 1e6) return `${plain(sig2(value / 1e6))} million`;
  return plain(sig2(value));
}

// Amounts, in units people recognise -------------------------------------------------

export function energyAmount(kwh: number): string {
  const wh = kwh * 1000;
  if (wh >= 1000) return `${spoken(kwh)} kilowatt-hours`;
  if (wh >= 1) return `${spoken(wh)} watt-hours`;
  return `${spoken(wh * 1000)} milliwatt-hours`;
}

export function waterAmount(liters: number): string {
  if (liters >= 1) return `${spoken(liters)} liters`;
  return `${spoken(liters * 1000)} milliliters`;
}

export function gasAmount(kgCo2eq: number): string {
  const grams = kgCo2eq * 1000;
  if (grams >= 1000) return `${spoken(kgCo2eq)} kilograms`;
  if (grams >= 1) return `${spoken(grams)} grams`;
  return `${spoken(grams * 1000)} milligrams`;
}

// Comparisons for a single request ----------------------------------------------------

export function glassesOfWater(liters: number): number {
  return liters / ASSUMPTIONS.glassLiters;
}

/** Percent of one full phone charge. Can be above 100. */
export function phoneChargePercent(kwh: number): number {
  return (kwh / ASSUMPTIONS.phoneBatteryKwh) * 100;
}

export function percentPhrase(percent: number): string {
  if (percent < 1) return "less than 1%";
  if (percent < 10) return `${Number(percent.toPrecision(2))}%`;
  return `${Math.round(percent)}%`;
}

export function carDistanceKm(kgCo2eq: number): number {
  return kgCo2eq / ASSUMPTIONS.carKgCo2PerKm;
}

export function distancePhrase(km: number): string {
  if (km < 1) return `${spoken(km * 1000)} meters`;
  return `${spoken(km)} km`;
}

// Comparisons at scale ----------------------------------------------------------------

export function atScale(value: number): number {
  return value * ASSUMPTIONS.peopleAtScale;
}

export function electricCarKm(kwh: number): number {
  return kwh / ASSUMPTIONS.electricCarKwhPerKm;
}

export function lapsAroundEarth(km: number): number {
  return km / ASSUMPTIONS.earthCircumferenceKm;
}

export function olympicPools(liters: number): number {
  return liters / ASSUMPTIONS.olympicPoolLiters;
}

export function returnFlights(kgCo2eq: number): number {
  return kgCo2eq / ASSUMPTIONS.returnFlightKgCo2eq;
}

/** "about 50 times", "about once", "less than once" */
export function timesPhrase(count: number): string {
  if (count < 0.9) return "less than once";
  if (count < 1.5) return "about once";
  return `about ${spoken(count)} times`;
}

/** "about 100 Olympic pools", "about one Olympic pool" */
export function countPhrase(count: number, singular: string, plural: string): string {
  if (count < 0.9) return `less than one ${singular}`;
  if (count < 1.5) return `about one ${singular}`;
  return `about ${spoken(count)} ${plural}`;
}
