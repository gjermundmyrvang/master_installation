import type { GeneratedItem } from "../types/generatedItem";
import { GenerationInvoice } from "./GenerationInvoice";

type GenerationOverviewProps = {
  totalRecorded: number;
  mostRecentItem: GeneratedItem | null;
  attachmentContent: string | null;
};

const MAX_VISIBLE_SHEETS = 200;

export function GenerationOverview({
  totalRecorded,
  mostRecentItem,
  attachmentContent,
}: GenerationOverviewProps) {
  const visibleSheetCount = Math.min(totalRecorded, MAX_VISIBLE_SHEETS);
  const hiddenSheetCount = Math.max(0, totalRecorded - visibleSheetCount);

  return (
    <main className="generation-overview">
      <section
        aria-label={`${totalRecorded} generations recorded`}
        className="generation-overview__archive"
      >
        <div aria-hidden="true" className="paper-edge-stack">
          {Array.from({ length: visibleSheetCount }, (_, index) => (
            <div className="paper-edge-stack__sheet" key={index} />
          ))}

          {hiddenSheetCount > 0 ? (
            <span className="paper-edge-stack__more">
              + {hiddenSheetCount.toLocaleString("en-GB")} more
            </span>
          ) : null}
        </div>

        <p className="generation-overview__archive-legend">
          Each paper represents one recorded contribution at this installation.
        </p>

        <h1 className="generation-overview__archive-title">
          {totalRecorded.toLocaleString("en-GB")} generations recorded
        </h1>
      </section>

      <section
        aria-labelledby="most-recent-heading"
        className="generation-overview__recent"
      >
        <h2
          className="generation-overview__recent-title"
          id="most-recent-heading"
        >
          Most recent
        </h2>

        {mostRecentItem && attachmentContent ? (
          <GenerationInvoice
            item={mostRecentItem}
            attachmentContent={attachmentContent}
            autoScrollAttachmentPreview={true}
          />
        ) : mostRecentItem ? (
          <GenerationInvoice item={mostRecentItem} />
        ) : (
          <p>No contributions have been recorded yet.</p>
        )}
      </section>
    </main>
  );
}
