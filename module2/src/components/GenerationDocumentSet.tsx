import type { GeneratedItem } from "../types/generatedItem";
import { AttachmentSheet } from "./AttachmentSheet";
import { GenerationInvoice } from "./GenerationInvoice";

export const LONG_ATTACHMENT_WORD_THRESHOLD = 250;

type GenerationDocumentSetProps = {
  item: GeneratedItem;
  attachmentContent: string;
  attachmentWordCount: number;
};

export function GenerationDocumentSet({
  item,
  attachmentContent,
  attachmentWordCount,
}: GenerationDocumentSetProps) {
  const hasLongAttachment =
    attachmentWordCount >= LONG_ATTACHMENT_WORD_THRESHOLD;

  if (!hasLongAttachment) {
    return (
      <GenerationInvoice item={item} attachmentContent={attachmentContent} />
    );
  }

  return (
    <section
      aria-label="Generation impact receipt and attached generated response"
      className="document-set grid w-full max-w-7xl items-start gap-7 xl:grid-cols-[minmax(0,1.18fr)_minmax(0,0.82fr)] xl:gap-10"
    >
      <GenerationInvoice item={item} attachmentContent={attachmentContent} />

      <AttachmentSheet
        content={attachmentContent}
        filePath={item.storage_path}
        wordCount={attachmentWordCount}
      />
    </section>
  );
}
