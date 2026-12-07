import { Link, Navigate, Route, Routes } from "react-router-dom";

function PageLink({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <Link
      className="inline-flex border border-current px-4 py-2 text-sm uppercase tracking-[0.12em] transition-colors hover:bg-stone-900 hover:text-stone-50"
      to={to}
    >
      {children}
    </Link>
  );
}

function LivePage() {
  return (
    <main className="flex min-h-screen flex-col items-start justify-center gap-6 bg-stone-200 p-12 text-stone-900">
      <p className="text-sm uppercase tracking-[0.18em]">Module 2</p>
      <h1 className="text-5xl font-semibold">Live display</h1>
      <p className="max-w-prose text-lg">Coming soon.</p>
      <PageLink to="/totals">View aggregate invoice</PageLink>
    </main>
  );
}

function TotalsPage() {
  return (
    <main className="flex min-h-screen flex-col items-start justify-center gap-6 bg-stone-200 p-12 text-stone-900">
      <p className="text-sm uppercase tracking-[0.18em]">Module 2</p>
      <h1 className="text-5xl font-semibold">Aggregate invoice</h1>
      <p className="max-w-prose text-lg">Coming soon.</p>
      <PageLink to="/live">View live display</PageLink>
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
