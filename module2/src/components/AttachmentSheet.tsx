import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

type AttachmentSheetProps = {
  content: string;
  filePath: string;
  wordCount: number;
};

const AUTO_SCROLL_PIXELS_PER_SECOND = 10;

export function AttachmentSheet({
  content,
  filePath,
  wordCount,
}: AttachmentSheetProps) {
  const previewRef = useRef<HTMLElement | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const previousTimestampRef = useRef<number | null>(null);
  const [isPaused, setIsPaused] = useState(false);

  const remainingWords = Math.max(wordCount - 180, 0);

  useEffect(() => {
    if (isPaused) {
      return;
    }

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    if (reducedMotion) {
      return;
    }

    function scrollAttachment(timestamp: number) {
      const preview = previewRef.current;

      if (!preview) {
        return;
      }

      if (previousTimestampRef.current === null) {
        previousTimestampRef.current = timestamp;
      }

      const elapsedSeconds = (timestamp - previousTimestampRef.current) / 1_000;

      previousTimestampRef.current = timestamp;

      const hasReachedBottom =
        preview.scrollTop + preview.clientHeight >= preview.scrollHeight - 1;

      if (!hasReachedBottom) {
        preview.scrollTop += AUTO_SCROLL_PIXELS_PER_SECOND * elapsedSeconds;

        animationFrameRef.current =
          window.requestAnimationFrame(scrollAttachment);
      }
    }

    animationFrameRef.current = window.requestAnimationFrame(scrollAttachment);

    return () => {
      if (animationFrameRef.current !== null) {
        window.cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }

      previousTimestampRef.current = null;
    };
  }, [content, isPaused]);

  return (
    <article className="attachment-paper relative flex h-[calc(100dvh-2.5rem)] w-full max-w-2xl flex-col overflow-hidden px-7 py-8 text-stone-900 sm:h-[calc(100dvh-4rem)] sm:px-10 sm:py-11">
      <header className="relative z-10 shrink-0 border-b-2 border-stone-900 pb-6">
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

      <section
        ref={previewRef}
        aria-label="Generated response preview"
        className="attachment-preview relative mt-7 min-h-0 flex-1 overflow-y-auto pr-2"
        onFocus={() => setIsPaused(true)}
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
      >
        <div className="space-y-5 pb-10 font-serif text-lg leading-relaxed text-stone-800">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
        </div>

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-linear-to-t from-[#eee8da] via-[#eee8da]/90 to-transparent"
        />
      </section>

      <footer className="mt-5 shrink-0 border-t border-stone-400/70 pt-4">
        <p className="font-mono text-[0.65rem] font-bold uppercase tracking-[0.12em] text-stone-700">
          {isPaused
            ? "Attachment paused · move pointer away to resume"
            : remainingWords > 0
              ? "Attachment scrolling automatically"
              : "End of attachment"}
        </p>
      </footer>
    </article>
  );
}
