import { Link, Navigate, Route, Routes } from "react-router-dom";
import { GenerationDocumentSet } from "./components/GenerationDocumentSet";
import { sampleGeneratedItem } from "./data/sampleGeneratedItem";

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
  return (
    <main className="wall-scene flex min-h-screen items-center justify-center p-5 pt-20 sm:p-10">
      <Navigation />
      <GenerationDocumentSet
        item={sampleGeneratedItem}
        attachmentWordCount={1_200}
      />
    </main>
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
