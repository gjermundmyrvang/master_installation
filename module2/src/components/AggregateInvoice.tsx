export type TaskImpactTotals = {
  task_id: string | null;
  is_total: boolean;
  item_count: number;
  energy_count: number;
  energy_min: number | null;
  energy_max: number | null;
  gwp_count: number;
  gwp_min: number | null;
  gwp_max: number | null;
  water_count: number;
  water_min: number | null;
  water_max: number | null;
};

type AggregateInvoiceProps = {
  rows: TaskImpactTotals[];
};

function formatLabel(value: string): string {
  return value
    .replaceAll("-", " ")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatImpactValue(value: number): string {
  return new Intl.NumberFormat("en-GB", {
    maximumSignificantDigits: 4,
  }).format(value);
}

function ImpactRow({
  label,
  minimum,
  maximum,
  unit,
  availableCount,
  totalCount,
}: {
  label: string;
  minimum: number | null;
  maximum: number | null;
  unit: string;
  availableCount: number;
  totalCount: number;
}) {
  const hasEstimate = minimum !== null && maximum !== null;

  return (
    <tr className="border-b border-stone-400/70">
      <th
        className="py-4 pr-6 text-left font-mono text-xs font-bold uppercase tracking-[0.12em]"
        scope="row"
      >
        {label}
        {availableCount < totalCount && (
          <span className="mt-1 block text-[0.6rem] font-normal normal-case tracking-normal text-stone-600">
            Available for {availableCount} of {totalCount} generations
          </span>
        )}
      </th>
      <td className="py-4 text-right font-mono text-sm tabular-nums">
        {hasEstimate
          ? `${formatImpactValue(minimum)} – ${formatImpactValue(maximum)} ${unit}`
          : "Unavailable"}
      </td>
    </tr>
  );
}

function ImpactTable({ row }: { row: TaskImpactTotals }) {
  return (
    <table className="mt-2 w-full border-collapse">
      <caption className="sr-only">
        Estimated environmental impact ranges
      </caption>
      <tbody>
        <ImpactRow
          label="Energy use"
          minimum={row.energy_min}
          maximum={row.energy_max}
          unit="kWh"
          availableCount={row.energy_count}
          totalCount={row.item_count}
        />
        <ImpactRow
          label="Global warming potential"
          minimum={row.gwp_min}
          maximum={row.gwp_max}
          unit="kgCO₂eq"
          availableCount={row.gwp_count}
          totalCount={row.item_count}
        />
        <ImpactRow
          label="Water footprint"
          minimum={row.water_min}
          maximum={row.water_max}
          unit="L"
          availableCount={row.water_count}
          totalCount={row.item_count}
        />
      </tbody>
    </table>
  );
}

function CompactTaskImpact({ task }: { task: TaskImpactTotals }) {
  const impacts = [
    {
      label: "Energy",
      min: task.energy_min,
      max: task.energy_max,
      unit: "kWh",
      count: task.energy_count,
    },
    {
      label: "Climate",
      min: task.gwp_min,
      max: task.gwp_max,
      unit: "kgCO₂eq",
      count: task.gwp_count,
    },
    {
      label: "Water",
      min: task.water_min,
      max: task.water_max,
      unit: "L",
      count: task.water_count,
    },
  ];

  return (
    <section className="border-b border-stone-400/70 py-4">
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="font-serif text-xl">
          {formatLabel(task.task_id ?? "")}
        </h3>
        <p className="whitespace-nowrap font-mono text-xs tabular-nums">
          {task.item_count} {task.item_count === 1 ? "record" : "records"}
        </p>
      </div>

      <dl className="mt-3 grid grid-cols-1 gap-3 min-[480px]:grid-cols-3">
        {impacts.map((impact) => (
          <div key={impact.label} className="min-w-0">
            <dt className="font-mono text-[0.6rem] font-bold uppercase tracking-[0.12em] text-stone-600">
              {impact.label} {impact.unit}
            </dt>
            <dd className="mt-1 font-mono text-xs tabular-nums">
              {impact.min !== null && impact.max !== null
                ? `${formatImpactValue(impact.min)} – ${formatImpactValue(impact.max)}`
                : "Unavailable"}
            </dd>
            {impact.count < task.item_count && (
              <p className="mt-1 font-mono text-[0.6rem] text-stone-600">
                {impact.count} of {task.item_count} included
              </p>
            )}
          </div>
        ))}
      </dl>
    </section>
  );
}

export function AggregateInvoice({ rows }: AggregateInvoiceProps) {
  const tasks = rows.filter((row) => !row.is_total);
  const total = rows.find((row) => row.is_total);

  if (!total) {
    return <p>Aggregate totals are unavailable.</p>;
  }

  const paperClass =
    "invoice-paper relative w-full min-w-0 overflow-hidden px-7 py-8 " +
    "text-stone-900 sm:px-10 sm:py-11";

  return (
    <div className="grid w-full max-w-7xl items-start gap-6 lg:grid-cols-2">
      {/* Page 1: impact by task */}
      <article className={paperClass}>
        <header className="border-b-2 border-stone-900 pb-7">
          <p className="font-mono text-[0.65rem] font-bold uppercase tracking-[0.16em] text-stone-600">
            Page 1 of 2
          </p>
          <h1 className="mt-3 font-serif text-4xl leading-none tracking-tight sm:text-5xl">
            Installation Invoice
          </h1>
          <p className="mt-4 font-mono text-xs uppercase tracking-widest text-stone-600">
            Impact by task
          </p>
        </header>

        <section className="py-7">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="font-mono text-[0.65rem] font-bold uppercase tracking-[0.16em] text-stone-600">
                Items
              </p>
              <h2 className="mt-1 font-serif text-2xl">
                Estimated impact by tasks
              </h2>
            </div>
          </div>

          {tasks.length === 0 ? (
            <p className="mt-5 text-sm text-stone-600">
              No generations have been recorded yet.
            </p>
          ) : (
            tasks.map((task) => (
              <section key={task.task_id} className="mt-7">
                <CompactTaskImpact task={task} />
              </section>
            ))
          )}
        </section>
      </article>

      {/* Page 2: overall totals and attachments */}
      <article className={paperClass}>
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

        <header className="border-b-2 border-stone-900 pb-7 pr-20">
          <p className="font-mono text-[0.65rem] font-bold uppercase tracking-[0.16em] text-stone-600">
            Page 2 of 2
          </p>
          <h2 className="mt-3 font-serif text-4xl leading-none tracking-tight sm:text-5xl">
            Overall total
          </h2>
          <p className="mt-4 font-mono text-xs uppercase tracking-widest text-stone-600">
            {total.item_count}{" "}
            {total.item_count === 1 ? "generation" : "generations"} recorded
          </p>
        </header>

        <section className="border-b-2 border-stone-900 py-7">
          <h3 className="font-serif text-2xl">
            Estimated environmental impact
          </h3>
          <ImpactTable row={total} />
        </section>

        <section className="pt-7">
          <div className="flex items-center gap-3">
            <span className="h-px flex-1 bg-stone-400/80" />
            <h3 className="font-mono text-[0.65rem] font-bold uppercase tracking-[0.16em] text-stone-700">
              Attached
            </h3>
            <span className="h-px flex-1 bg-stone-400/80" />
          </div>

          <div className="attachment-placeholder mt-4 border border-dashed border-stone-500/80 p-5">
            <p className="font-mono text-xs font-bold uppercase tracking-[0.12em] text-stone-700">
              Responses by task
            </p>

            {tasks.length === 0 ? (
              <p className="mt-3 text-sm text-stone-600">No attachments yet.</p>
            ) : (
              <ul className="mt-3 divide-y divide-stone-400/70">
                {tasks.map((task) => (
                  <li
                    key={task.task_id}
                    className="flex justify-between gap-4 py-3 font-mono text-xs"
                  >
                    <span>{formatLabel(task.task_id ?? "")}</span>
                    <span className="whitespace-nowrap tabular-nums">
                      {task.item_count}{" "}
                      {task.item_count === 1 ? "attachment" : "attachments"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <footer className="mt-7 border-t border-stone-400/70 pt-4">
          <p className="font-mono text-[0.6rem] leading-relaxed tracking-[0.04em] text-stone-600">
            Environmental values are estimated ranges, not precise measurements.
            Generations without a complete range are excluded from the
            corresponding impact total. Attachment counts are based on recorded
            generations.
          </p>
        </footer>
      </article>
    </div>
  );
}
