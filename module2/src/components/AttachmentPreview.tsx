import { useEffect, useRef } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

const PREVIEW_SCROLL_PIXELS_PER_SECOND = 30;
const PAUSE_AT_BOTTOM_MS = 2_500;
const PAUSE_AT_TOP_MS = 1_000;

type AttachmentPreviewProps = {
  content: string;
  autoScroll?: boolean;
};

export default function AttachmentPreview({
  content,
  autoScroll = false,
}: AttachmentPreviewProps) {
  const previewRef = useRef<HTMLDivElement | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const previousTimestampRef = useRef<number | null>(null);
  const pauseUntilRef = useRef<number | null>(null);

  useEffect(() => {
    const preview = previewRef.current;

    if (!preview) {
      return;
    }

    preview.scrollTop = 0;
    previousTimestampRef.current = null;
    pauseUntilRef.current = null;

    if (!autoScroll) {
      return;
    }

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    function scrollPreview(timestamp: number) {
      const currentPreview = previewRef.current;

      if (!currentPreview) {
        return;
      }

      if (previousTimestampRef.current === null) {
        previousTimestampRef.current = timestamp;
      }

      if (pauseUntilRef.current !== null) {
        if (timestamp < pauseUntilRef.current) {
          animationFrameRef.current =
            window.requestAnimationFrame(scrollPreview);
          return;
        }

        pauseUntilRef.current = null;
        previousTimestampRef.current = timestamp;
      }

      const elapsedSeconds = (timestamp - previousTimestampRef.current) / 1_000;

      previousTimestampRef.current = timestamp;

      const isScrollable =
        currentPreview.scrollHeight > currentPreview.clientHeight;

      if (!isScrollable) {
        return;
      }

      const hasReachedBottom =
        currentPreview.scrollTop + currentPreview.clientHeight >=
        currentPreview.scrollHeight - 1;

      if (hasReachedBottom) {
        pauseUntilRef.current = timestamp + PAUSE_AT_BOTTOM_MS;

        window.setTimeout(() => {
          const previewElement = previewRef.current;

          if (!previewElement) {
            return;
          }

          previewElement.scrollTop = 0;
          pauseUntilRef.current = performance.now() + PAUSE_AT_TOP_MS;
        }, PAUSE_AT_BOTTOM_MS);
      } else {
        currentPreview.scrollTop +=
          PREVIEW_SCROLL_PIXELS_PER_SECOND * elapsedSeconds;
      }

      animationFrameRef.current = window.requestAnimationFrame(scrollPreview);
    }

    animationFrameRef.current = window.requestAnimationFrame(scrollPreview);

    return () => {
      if (animationFrameRef.current !== null) {
        window.cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }

      previousTimestampRef.current = null;
      pauseUntilRef.current = null;
    };
  }, [content, autoScroll]);

  return (
    <div
      ref={previewRef}
      aria-label="Automatically scrolling preview of generated response"
      className="mt-3 max-h-40 overflow-hidden font-serif text-base leading-relaxed text-stone-700"
    >
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
    </div>
  );
}
