import { useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import {
  fetchGeneratedAttachment,
  fetchMostRecentGeneratedItem,
} from "../data/generatedItem";
import type { GeneratedItem } from "../types/generatedItem";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

const WORLD_POPULATION = 8_000_000_000;
const PARTICIPANTS = WORLD_POPULATION / 100; // 1% of the world population
const DAYS_PER_YEAR = 365;
const YEARLY_MULTIPLIER = PARTICIPANTS * DAYS_PER_YEAR;

// Conversion factors used by the EcoLogits calculator.
const WIND_TURBINE_KWH_PER_YEAR = 4_200_000; // 2 MW turbine, 4.2 GWh a year
const RETURN_FLIGHT_KG_CO2EQ = 177_000; // Paris to NYC and back (derived, see notes)
const OLYMPIC_POOL_LITERS = 2_500_000;

// type Scale = { factor: number; unit: string };

// Ordered largest to smallest. The base unit of each metric has factor 1.
/* const ENERGY_SCALES: Scale[] = [
  { factor: 1e9, unit: "TWh" },
  { factor: 1e6, unit: "GWh" },
  { factor: 1e3, unit: "MWh" },
  { factor: 1, unit: "kWh" },
];

const GWP_SCALES: Scale[] = [
  { factor: 1e9, unit: "million tonnes CO2eq" },
  { factor: 1e6, unit: "thousand tonnes CO2eq" },
  { factor: 1e3, unit: "tonnes CO2eq" },
  { factor: 1, unit: "kg CO2eq" },
];

const WATER_SCALES: Scale[] = [
  { factor: 1e12, unit: "trillion L" },
  { factor: 1e9, unit: "billion L" },
  { factor: 1e6, unit: "million L" },
  { factor: 1, unit: "L" },
]; */

type Status = "loading" | "empty" | "ready" | "error";
type Receipt = { item: GeneratedItem; content: string | null };

const numberFormat = new Intl.NumberFormat("en-GB", {
  maximumSignificantDigits: 4,
});

const wholeNumberFormat = new Intl.NumberFormat("en-GB");

function formatValue(value: number | null): string {
  return value === null ? "n/a" : numberFormat.format(value);
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Europe/Oslo",
  }).format(new Date(value));
}

function formatTime(value: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: "Europe/Oslo",
  }).format(new Date(value));
}

function formatLabel(value: string): string {
  return value
    .replaceAll("-", " ")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

/* function scaleRange(
  min: number | null,
  max: number | null,
  scales: Scale[],
): { min: string; max: string; unit: string } | null {
  if (min === null || max === null) return null;

  const scaledMin = min * YEARLY_MULTIPLIER;
  const scaledMax = max * YEARLY_MULTIPLIER;
  const largest = Math.max(scaledMin, scaledMax);
  const scale =
    scales.find((candidate) => largest / candidate.factor >= 1) ??
    scales[scales.length - 1];

  return {
    min: numberFormat.format(scaledMin / scale.factor),
    max: numberFormat.format(scaledMax / scale.factor),
    unit: scale.unit,
  };
} */

function Rule({ heavy = false }: { heavy?: boolean }) {
  return <hr className={heavy ? "tp-rule tp-rule-heavy" : "tp-rule"} />;
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="tp-row">
      <span>{label}</span>
      <span className="tp-row-value">{value}</span>
    </div>
  );
}

/* function ImpactBlock({
  title,
  min,
  max,
  unit,
}: {
  title: string;
  min: string;
  max: string;
  unit: string;
}) {
  return (
    <div className="tp-block">
      <p className="tp-block-title">{title}</p>
      <Row label="min" value={`${min} ${unit}`} />
      <Row label="max" value={`${max} ${unit}`} />
    </div>
  );
} */

function PerItemImpacts({ item }: { item: GeneratedItem }) {
  return (
    <>
      <div className="tp-block">
        <p className="tp-block-title">Energy use</p>
        <Row label="min" value={`${formatValue(item.energy_kwh_min)} kWh`} />
        <Row label="max" value={`${formatValue(item.energy_kwh_max)} kWh`} />
      </div>
      <div className="tp-block">
        <p className="tp-block-title">Global warming potential</p>
        <Row
          label="min"
          value={`${formatValue(item.gwp_kgco2eq_min)} kg CO2eq`}
        />
        <Row
          label="max"
          value={`${formatValue(item.gwp_kgco2eq_max)} kg CO2eq`}
        />
      </div>
      <div className="tp-block">
        <p className="tp-block-title">Water footprint</p>
        <Row label="min" value={`${formatValue(item.wcf_liters_min)} L`} />
        <Row label="max" value={`${formatValue(item.wcf_liters_max)} L`} />
      </div>
    </>
  );
}

function formatCount(value: number): string {
  if (value >= 10) return wholeNumberFormat.format(Math.round(value));
  if (value >= 1) return String(Math.round(value * 10) / 10);
  return new Intl.NumberFormat("en-GB", {
    maximumSignificantDigits: 2,
  }).format(value);
}

function equivalentRange(
  min: number | null,
  max: number | null,
  unitSize: number,
): string {
  if (min === null || max === null) return "n/a";

  const low = formatCount((min * YEARLY_MULTIPLIER) / unitSize);
  const high = formatCount((max * YEARLY_MULTIPLIER) / unitSize);

  return low === high ? low : `${low} to ${high}`;
}

function Equivalent({
  emoji,
  name,
  value,
  basis,
}: {
  emoji: string;
  name: string;
  value: string;
  basis: string;
}) {
  return (
    <div className="tp-block">
      <p className="tp-block-title">
        {emoji} {name}
      </p>
      <p className="tp-equivalent-value">{value}</p>
      <p className="tp-small">{basis}</p>
    </div>
  );
}

function WorldScale({ item }: { item: GeneratedItem }) {
  return (
    <>
      <p className="tp-heading">
        What if 1% of the planet does the same every day for 1 year?
      </p>
      <p className="tp-small tp-math">
        1% of 8 billion people x {DAYS_PER_YEAR} days
      </p>

      {/* <p className="tp-subheading">Impacts at scale</p> */}

      <Equivalent
        emoji="💨"
        name="Wind turbines"
        value={equivalentRange(
          item.energy_kwh_min,
          item.energy_kwh_max,
          WIND_TURBINE_KWH_PER_YEAR,
        )}
        basis="yearly energy production"
      />
      <Equivalent
        emoji="✈️"
        name="Paris ↔ NYC"
        value={equivalentRange(
          item.gwp_kgco2eq_min,
          item.gwp_kgco2eq_max,
          RETURN_FLIGHT_KG_CO2EQ,
        )}
        basis="based on GHG emissions"
      />
      <Equivalent
        emoji="🏊"
        name="Olympic pools"
        value={equivalentRange(
          item.wcf_liters_min,
          item.wcf_liters_max,
          OLYMPIC_POOL_LITERS,
        )}
        basis="based on water use"
      />
    </>
  );
}

export function ReceiptPrinter() {
  const [status, setStatus] = useState<Status>("loading");
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const sequenceRef = useRef(0);

  useEffect(() => {
    let cancelled = false;

    // Shows an item once its response text is downloaded. A newer request
    // (higher sequence) always wins over an older one still in flight.
    async function present(item: GeneratedItem, sequence: number) {
      let content: string | null = null;

      try {
        const attachment = await fetchGeneratedAttachment(item.storage_path);
        content = attachment.content;
      } catch (error) {
        console.error("Could not load the response text:", error);
      }

      if (cancelled || sequence !== sequenceRef.current) return;

      setReceipt({ item, content });
      setStatus("ready");
    }

    async function loadLatest() {
      const sequence = ++sequenceRef.current;

      try {
        const latest = await fetchMostRecentGeneratedItem();

        if (cancelled || sequence !== sequenceRef.current) return;

        if (!latest) {
          setStatus("empty");
          return;
        }

        await present(latest, sequence);
      } catch (error) {
        console.error("Could not load the latest generated item:", error);

        if (!cancelled && sequence === sequenceRef.current) {
          setStatus("error");
        }
      }
    }

    const channel = supabase
      .channel("receipt-printer-inserts")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "generated_items" },
        (payload) => {
          void present(payload.new as GeneratedItem, ++sequenceRef.current);
        },
      )
      .subscribe();

    void loadLatest();

    return () => {
      cancelled = true;
      sequenceRef.current += 1;
      void supabase.removeChannel(channel);
    };
  }, []);

  return (
    <div className="tp-root">
      <style>{STYLES}</style>

      {status === "loading" && (
        <p className="tp-message">Loading the printer...</p>
      )}
      {status === "empty" && (
        <p className="tp-message">Waiting for the first receipt.</p>
      )}
      {status === "error" && (
        <p className="tp-message" role="alert">
          Could not load the latest receipt.
        </p>
      )}

      {status === "ready" && receipt && (
        <div className="tp-shadow">
          {/* key restarts the paper feed animation for every new row */}
          <div className="tp-feed" key={receipt.item.id}>
            <article className="tp-paper" aria-live="polite">
              <header className="tp-center">
                <p className="tp-title">Impact receipt</p>
                <p className="tp-small">ref {receipt.item.id.slice(0, 8)}</p>
              </header>

              <Rule heavy />

              <Row label="Date" value={formatDate(receipt.item.created_at)} />
              <Row label="Time" value={formatTime(receipt.item.created_at)} />
              <Row label="Model" value={formatLabel(receipt.item.model)} />
              <Row label="Task" value={formatLabel(receipt.item.task_id)} />

              <div className="tp-subject">
                <span>Subject:</span>
                <blockquote className="border-l-2 bg-gray-200 pl-2">
                  {receipt.item.subject}
                </blockquote>
              </div>

              <Rule />

              <p className="tp-heading">Response</p>

              <div className="border-l-2 pl-2">
                {receipt.content?.trim() ? (
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {receipt.content}
                  </ReactMarkdown>
                ) : (
                  <p className="tp-response">"[response text unavailable]"</p>
                )}
              </div>

              <Rule />

              <p className="tp-heading">
                estimated impacts related to this request
              </p>
              <PerItemImpacts item={receipt.item} />

              <Rule heavy />

              <WorldScale item={receipt.item} />

              <Rule heavy />

              <footer className="tp-center tp-small">
                <p>{receipt.item.impact_estimation_method}</p>
                <p className="tp-thanks">Thank you</p>
              </footer>
            </article>
          </div>
        </div>
      )}
    </div>
  );
}

export default ReceiptPrinter;

const PAPER = "%23f8f7f2";

const STYLES = `
.tp-root {
  --tp-paper: #f8f7f2;
  --tp-ink: #2a2a2a;
  --tp-faint: #6f6e69;
  display: flex;
  justify-content: center;
  padding: 2rem 1rem 3rem;
}

.tp-message {
  margin: 4rem 0;
  font-family: ui-monospace, "SF Mono", "Courier New", monospace;
  font-size: 0.9rem;
  color: var(--tp-ink);
}

.tp-shadow {
  width: min(100%, 22rem);
  filter: drop-shadow(0 10px 14px rgb(40 32 20 / 28%));
}

.tp-feed {
  clip-path: inset(0 0 -30px 0);
  animation: tp-print 10s steps(70, end) both;
}

@keyframes tp-print {
  from { clip-path: inset(0 0 100% 0); }
  to { clip-path: inset(0 0 -30px 0); }
}

@media (prefers-reduced-motion: reduce) {
  .tp-feed { animation: none; }
}

.tp-paper {
  position: relative;
  padding: 1.6rem 1.3rem 1.4rem;
  background: var(--tp-paper);
  color: var(--tp-ink);
  font-family: ui-monospace, "SF Mono", "Courier New", monospace;
  font-size: 0.8rem;
  line-height: 1.45;
  letter-spacing: 0.01em;
  overflow-wrap: anywhere;
}

.tp-paper::before,
.tp-paper::after {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  height: 8px;
  background-repeat: repeat-x;
  background-size: 16px 8px;
}

.tp-paper::before {
  top: -7px;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='8'%3E%3Cpolygon points='0,8 16,8 8,0' fill='${PAPER}'/%3E%3C/svg%3E");
}

.tp-paper::after {
  bottom: -7px;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='8'%3E%3Cpolygon points='0,0 16,0 8,8' fill='${PAPER}'/%3E%3C/svg%3E");
}

.tp-paper p { margin: 0; }

.tp-center { text-align: center; }

.tp-title {
  font-size: 1.1rem;
  font-weight: 700;
  letter-spacing: 0.18em;
  text-transform: uppercase;
}

.tp-small {
  font-size: 0.7rem;
  color: var(--tp-faint);
}

.tp-thanks {
  margin-top: 1rem;
  font-size: 0.8rem;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--tp-ink);
}

.tp-rule {
  height: 0;
  margin: 0.8rem 0;
  border: 0;
  border-top: 1px dashed var(--tp-faint);
}

.tp-rule-heavy {
  border-top: 2px dashed var(--tp-ink);
}

.tp-row {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
}

.tp-row-value {
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.tp-subject {
  margin-top: 0.1rem;
}

.tp-subject p {
  margin-top: 0.1rem;
}

.tp-heading {
  margin-bottom: 0.5rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  font-size: 0.9rem;
}

.tp-response {
  white-space: pre-wrap;
}

.tp-math {
  margin-bottom: 0.7rem;
  color: var(--tp-faint);
}

.tp-block {
  margin-top: 0.7rem;
}

.tp-block-title {
  font-weight: 700;
}
`;
