type AttachmentSheetProps = {
  filePath: string;
  wordCount: number;
};

const placeholderParagraphs = [
  "This attached document represents the generated response connected to this environmental impact record. In the completed display, Markdown content from the generated text file will appear here.",
  "The attachment is deliberately treated as its own physical page. This lets the impact receipt remain readable while also showing that each estimate corresponds to a concrete AI-generated output.",
  "Longer responses will continue beyond the visible document area, as though further pages were placed underneath this sheet.",
];

export function AttachmentSheet({ filePath, wordCount }: AttachmentSheetProps) {
  const remainingWords = Math.max(wordCount - 180, 0);

  return (
    <article className="attachment-paper relative flex w-full max-w-2xl flex-col overflow-hidden px-7 py-8 text-stone-900 sm:px-10 sm:py-11">
      <header className="relative z-10 border-b-2 border-stone-900 pb-6">
        <p className="font-mono text-[0.65rem] font-bold uppercase tracking-[0.2em] text-stone-600">
          Attached document
        </p>

        <h2 className="mt-3 font-serif text-4xl leading-none tracking-tight sm:text-5xl">
          Generated response
        </h2>

        <p className="mt-5 break-all border-t border-stone-400/70 pt-4 font-mono text-[0.65rem] leading-relaxed text-stone-600">
          FILE: {filePath}
        </p>
      </header>

      <section className="attachment-preview relative mt-7 flex-1 overflow-hidden">
        <div className="space-y-5 font-serif text-lg leading-relaxed text-stone-800">
          {placeholderParagraphs.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}

          <h3 className="pt-2 text-2xl">Attached output</h3>

          <p>
            The actual content may be a short sentence, a poem, an email, or a
            longer report. This preview is intentionally constrained so that
            exceptionally long responses do not overwhelm the receipt.
          </p>

          <ul className="list-disc space-y-1 pl-6">
            <li>Markdown headings will become readable headings.</li>
            <li>Lists and emphasis will retain their structure.</li>
            <li>Raw HTML will not be rendered.</li>
          </ul>
        </div>

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#eee8da] via-[#eee8da]/90 to-transparent"
        />
      </section>

      <footer className="mt-5 border-t border-stone-400/70 pt-4">
        <p className="font-mono text-[0.65rem] font-bold uppercase tracking-[0.12em] text-stone-700">
          {remainingWords > 0
            ? `Attachment continues · approximately ${remainingWords.toLocaleString("en-GB")} words remaining`
            : "End of attachment"}
        </p>
      </footer>
    </article>
  );
}
