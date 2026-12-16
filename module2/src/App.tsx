import { Navigate, Route, Routes } from "react-router-dom";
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
import {
  AggregateInvoice,
  type TaskImpactTotals,
} from "./components/AggregateInvoice";
import ReceiptPrinter from "./components/ReceiptPrinter";

const ACTIVE_GENERATION_DURATION_MS = 60_000;

type ActiveGeneration = {
  item: GeneratedItem;
  attachmentContent: string;
  attachmentWordCount: number;
};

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
  const [rows, setRows] = useState<TaskImpactTotals[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let requestSequence = 0;

    async function loadTotals() {
      const sequence = ++requestSequence;
      const { data, error: queryError } = await supabase.rpc(
        "get_task_impact_totals",
      );

      if (cancelled || sequence !== requestSequence) return;

      if (queryError) {
        console.error("Could not load aggregate invoice:", queryError);
        setError("Could not refresh the aggregate invoice.");
        return;
      }

      setRows(data as TaskImpactTotals[]);
      setError(null);
    }

    const channel = supabase
      .channel("generated-items-totals")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "generated_items" },
        () => {
          void loadTotals();
        },
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          void loadTotals();
        }
      });

    void loadTotals();

    return () => {
      cancelled = true;
      void supabase.removeChannel(channel);
    };
  }, []);

  if (!rows) {
    return (
      <main className="wall-scene flex min-h-screen items-center justify-center p-8">
        {error ?? "Loading aggregate invoice…"}
      </main>
    );
  }

  return (
    <main className="wall-scene min-h-screen p-5 sm:p-8">
      <div className="flex justify-center">
        <AggregateInvoice rows={rows} />
      </div>
      {error && (
        <p role="alert" className="mx-auto mt-4 max-w-3xl text-sm text-red-700">
          {error} Showing the last successfully loaded totals.
        </p>
      )}
    </main>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/live" element={<LivePage />} />
      <Route path="/totals" element={<TotalsPage />} />
      <Route path="/receipt" element={<ReceiptPrinter />} />
      <Route path="*" element={<Navigate replace to="/live" />} />
    </Routes>
  );
}
