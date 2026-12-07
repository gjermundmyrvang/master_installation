import type { ReactNode } from "react";
import type { GeneratedItem } from "../types/generatedItem";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

type GenerationInvoiceProps = {
  item: GeneratedItem;
  attachmentContent?: string;
};

type ImpactRowProps = {
  label: string;
  minimum: number | null;
  maximum: number | null;
  unit: string;
};

function formatImpactValue(value: number | null): string {
  if (value === null) {
    return "Unavailable";
  }

  return new Intl.NumberFormat("en-GB", {
    maximumSignificantDigits: 4,
  }).format(value);
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Oslo",
  }).format(new Date(value));
}

function formatLabel(value: string): string {
  return value
    .replaceAll("-", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="border-b border-stone-400/70 py-3 last:border-b-0">
      <dt className="font-mono text-[0.65rem] font-bold uppercase tracking-[0.16em] text-stone-600">
        {label}
      </dt>
      <dd className="mt-1 text-sm leading-relaxed text-stone-900">
        {children}
      </dd>
    </div>
  );
}

function ImpactRow({ label, minimum, maximum, unit }: ImpactRowProps) {
  const hasEstimate = minimum !== null && maximum !== null;

  return (
    <tr className="border-b border-stone-400/70">
      <th
        className="py-4 pr-6 text-left font-mono text-xs font-bold uppercase tracking-[0.12em]"
        scope="row"
      >
        {label}
      </th>
      <td className="py-4 text-right font-mono text-sm tabular-nums">
        {hasEstimate
          ? `${formatImpactValue(minimum)} – ${formatImpactValue(maximum)} ${unit}`
          : "Unavailable"}
      </td>
    </tr>
  );
}

export function GenerationInvoice({
  item,
  attachmentContent,
}: GenerationInvoiceProps) {
  return (
    <article className="invoice-paper relative w-full max-w-3xl overflow-hidden px-7 py-8 text-stone-900 sm:px-10 sm:py-11">
      <div
        aria-hidden="true"
        className="absolute right-7 top-7 h-16 w-16 rounded-full border-2 border-dashed border-rose-800/70 sm:right-10 sm:top-10"
      >
        <div className="flex h-full rotate-[-14deg] items-center justify-center text-center font-mono text-[0.55rem] font-bold uppercase leading-tight tracking-[0.12em] text-rose-800/80">
          Impact
          <br />
          Recorded
        </div>
      </div>

      <header className="border-b-2 border-stone-900 pb-7">
        <p className="font-mono text-[0.65rem] font-bold uppercase tracking-[0.2em] text-stone-600">
          Generative AI environmental record
        </p>

        <h1 className="mt-3 max-w-md font-serif text-4xl leading-none tracking-tight sm:text-5xl">
          Impact receipt
        </h1>

        <div className="mt-7 grid gap-4 border-t border-stone-400/70 pt-4 font-mono text-[0.68rem] uppercase tracking-widest text-stone-700 sm:grid-cols-2">
          <p>
            <span className="block text-stone-500">Receipt no.</span>
            <span className="mt-1 block break-all font-bold text-stone-900">
              {item.id}
            </span>
          </p>

          <p className="sm:text-right">
            <span className="block text-stone-500">Recorded</span>
            <time
              className="mt-1 block font-bold text-stone-900"
              dateTime={item.created_at}
            >
              {formatDate(item.created_at)}
            </time>
          </p>
        </div>
      </header>

      <section className="grid gap-x-10 py-7 sm:grid-cols-2">
        <dl>
          <Detail label="Request type">{formatLabel(item.task_id)}</Detail>
          <Detail label="Subject">{item.subject}</Detail>
        </dl>

        <dl>
          <Detail label="Model">{item.model}</Detail>
          <Detail label="Content">{item.content_type}</Detail>
        </dl>
      </section>

      <section className="border-y-2 border-stone-900 py-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[0.65rem] font-bold uppercase tracking-[0.16em] text-stone-600">
              Line items
            </p>
            <h2 className="mt-1 font-serif text-2xl">
              Estimated environmental impact
            </h2>
          </div>

          <p className="hidden font-mono text-[0.6rem] uppercase tracking-[0.12em] text-stone-600 sm:block">
            Minimum – maximum
          </p>
        </div>

        <table className="mt-4 w-full border-collapse">
          <caption className="sr-only">
            Estimated environmental impact ranges for this generation
          </caption>
          <tbody>
            <ImpactRow
              label="Energy use"
              minimum={item.energy_kwh_min}
              maximum={item.energy_kwh_max}
              unit="kWh"
            />
            <ImpactRow
              label="Global warming potential"
              minimum={item.gwp_kgco2eq_min}
              maximum={item.gwp_kgco2eq_max}
              unit="kgCO₂eq"
            />
            <ImpactRow
              label="Water footprint"
              minimum={item.wcf_liters_min}
              maximum={item.wcf_liters_max}
              unit="L"
            />
          </tbody>
        </table>
      </section>

      <section className="pt-7">
        <div className="flex items-center gap-3">
          <span className="h-px flex-1 bg-stone-400/80" />
          <p className="font-mono text-[0.65rem] font-bold uppercase tracking-[0.16em] text-stone-700">
            Attached
          </p>
          <span className="h-px flex-1 bg-stone-400/80" />
        </div>

        <div className="attachment-placeholder mt-4 border border-dashed border-stone-500/80 p-5">
          <p className="font-mono text-xs font-bold uppercase tracking-[0.12em] text-stone-700">
            Generated response
          </p>

          {attachmentContent ? (
            <div className="relative mt-3 max-h-40 overflow-hidden">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {attachmentContent}
              </ReactMarkdown>

              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-linear-to-t from-[#eee8da] via-[#eee8da]/90 to-transparent"
              />
            </div>
          ) : (
            <p className="mt-3 max-w-prose font-serif text-lg leading-relaxed text-stone-700">
              Attachment preview is available when a newly generated response is
              displayed.
            </p>
          )}

          <p className="mt-5 break-all font-mono text-[0.65rem] text-stone-500">
            FILE: {item.storage_path}
          </p>
        </div>
      </section>

      <footer className="mt-7 border-t border-stone-400/70 pt-4">
        <p className="max-w-prose font-mono text-[0.6rem] leading-relaxed tracking-[0.04em] text-stone-600">
          Environmental values are estimated ranges, not precise measurements.
          {item.impact_estimation_method
            ? ` Method: ${item.impact_estimation_method}`
            : null}
        </p>
      </footer>
    </article>
  );
}
