import { Link, Navigate, Route, Routes } from "react-router-dom";
import { GenerationOverview } from "./components/GenerationOverview";
import { useEffect, useRef, useState } from "react";
import {
  fetchGeneratedAttachment,
  fetchGeneratedItemsCount,
  fetchMostRecentGeneratedItem,
} from "./data/generatedItem";
import type { GeneratedItem } from "./types/generatedItem";
import { supabase } from "./lib/supabase";
import { GenerationDocumentSet } from "./components/GenerationDocumentSet";

const ACTIVE_GENERATION_DURATION_MS = 60_000;

type ActiveGeneration = {
  item: GeneratedItem;
  attachmentContent: string;
  attachmentWordCount: number;
};

function Navigation() {
  return (
    <nav className="fixed left-5 top-5 z-10 flex gap-2 font-mono text-xs uppercase tracking-[0.12em]">
      <Link
        className="border border-stone-700 bg-stone-100/90 px-3 py-2 text-stone-800 shadow-sm transition hover:bg-stone-900 hover:text-stone-100"
        to="/live"
      >
        Live
      </Link>
      <Link
        className="border border-stone-700 bg-stone-100/90 px-3 py-2 text-stone-800 shadow-sm transition hover:bg-stone-900 hover:text-stone-100"
        to="/totals"
      >
        Totals
      </Link>
    </nav>
  );
}

function LivePage() {
  const [mostRecentItem, setMostRecentItem] = useState<GeneratedItem | null>(
    null,
  );
  const [mostRecentAttachmentContent, setMostRecentAttachmentContent] =
    useState<string | null>(null);

  const [totalRecorded, setTotalRecorded] = useState<number | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeGeneration, setActiveGeneration] =
    useState<ActiveGeneration | null>(null);

  const activeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const eventSequenceRef = useRef(0);

  useEffect(() => {
    let cancelled = false;

    async function loadInitialData() {
      try {
        const [count, latestItem] = await Promise.all([
          fetchGeneratedItemsCount(),
          fetchMostRecentGeneratedItem(),
        ]);
        const latestAttachment = latestItem
          ? await fetchGeneratedAttachment(latestItem.storage_path)
          : null;

        if (cancelled) {
          return;
        }

        setTotalRecorded(count);
        setMostRecentItem(latestItem);
        setMostRecentAttachmentContent(latestAttachment?.content ?? null);
      } catch (error) {
        if (!cancelled) {
          setLoadError(
            error instanceof Error
              ? error.message
              : "Could not load contribution data.",
          );
        }
      }
    }

    void loadInitialData();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    const channel = supabase
      .channel("generated-items-inserts")
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "generated_items",
        },
        (payload) => {
          void handleNewGeneratedItem(payload.new as GeneratedItem);
        },
      )
      .subscribe();

    async function handleNewGeneratedItem(item: GeneratedItem) {
      const eventSequence = ++eventSequenceRef.current;

      try {
        const [count, attachment] = await Promise.all([
          fetchGeneratedItemsCount(),
          fetchGeneratedAttachment(item.storage_path),
        ]);

        if (cancelled || eventSequence !== eventSequenceRef.current) {
          return;
        }

        setTotalRecorded(count);
        setMostRecentItem(item);
        setMostRecentAttachmentContent(attachment.content);
        setActiveGeneration({
          item,
          attachmentContent: attachment.content,
          attachmentWordCount: attachment.wordCount,
        });

        if (activeTimeoutRef.current) {
          clearTimeout(activeTimeoutRef.current);
        }

        activeTimeoutRef.current = setTimeout(() => {
          setActiveGeneration(null);
          activeTimeoutRef.current = null;
        }, ACTIVE_GENERATION_DURATION_MS);
      } catch (error) {
        // The archive should still update even if the attachment download fails.
        if (cancelled || eventSequence !== eventSequenceRef.current) {
          return;
        }

        console.error("Could not display the new generated item:", error);

        setMostRecentItem(item);
        setMostRecentAttachmentContent(null);

        try {
          const count = await fetchGeneratedItemsCount();

          if (!cancelled && eventSequence === eventSequenceRef.current) {
            setTotalRecorded(count);
          }
        } catch (countError) {
          console.error(
            "Could not refresh the generated item count:",
            countError,
          );
        }
      }
    }

    return () => {
      cancelled = true;
      eventSequenceRef.current += 1;

      if (activeTimeoutRef.current) {
        clearTimeout(activeTimeoutRef.current);
        activeTimeoutRef.current = null;
      }

      void supabase.removeChannel(channel);
    };
  }, []);

  if (loadError) {
    return <main>Unable to load the contribution archive.</main>;
  }

  if (totalRecorded === null) {
    return <main>Loading contribution archive…</main>;
  }

  if (activeGeneration) {
    return (
      <main className="wall-scene min-h-screen overflow-hidden p-5 sm:p-8">
        <div className="flex min-h-[calc(100dvh-2.5rem)] items-start justify-center sm:min-h-[calc(100dvh-4rem)]">
          <GenerationDocumentSet
            attachmentContent={activeGeneration.attachmentContent}
            attachmentWordCount={activeGeneration.attachmentWordCount}
            item={activeGeneration.item}
          />
        </div>
      </main>
    );
  }

  return (
    <GenerationOverview
      totalRecorded={totalRecorded}
      mostRecentItem={mostRecentItem}
      attachmentContent={mostRecentAttachmentContent}
    />
  );
}

function TotalsPage() {
  return (
    <main className="wall-scene flex min-h-screen items-center justify-center p-8 text-center">
      <Navigation />
      <section className="invoice-paper max-w-xl p-10">
        <p className="font-mono text-xs uppercase tracking-[0.16em] text-stone-600">
          Module 2
        </p>
        <h1 className="mt-3 font-serif text-5xl">Aggregate invoice</h1>
        <p className="mt-5 text-stone-700">
          The cumulative invoice will be built in a later step.
        </p>
      </section>
    </main>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/live" element={<LivePage />} />
      <Route path="/totals" element={<TotalsPage />} />
      <Route path="*" element={<Navigate replace to="/live" />} />
    </Routes>
  );
}
