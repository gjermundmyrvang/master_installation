import { useCallback, useEffect, useState } from "react";
import { tasks } from "./data/prompt";
import { TypeWriter } from "./components/TypeWriter";

function App() {
  const [generatedResult, setGeneratedResult] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);

  const [taskIndex, setTaskIndex] = useState(0);
  const [subjectIndex, setSubjectIndex] = useState(0);
  const [isTaskTyping, setIsTaskTyping] = useState(true);

  const currentTask = tasks[taskIndex];
  const currentSubject = currentTask.subjects[subjectIndex];
  const prompt = `${currentTask.label} ${currentSubject}`;

  const handleTaskComplete = useCallback(() => {
    setIsTaskTyping(false);
  }, []);

  function selectTask(nextTaskIndex: number) {
    setIsTaskTyping(true);
    setTaskIndex(nextTaskIndex);
    setSubjectIndex(0);
  }

  async function runPrompt() {
    setIsGenerating(true);
    setGenerationError(null);
    setGeneratedResult(null);

    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/generate`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            prompt: `${currentTask.label} ${currentSubject}`,
          }),
        },
      );

      if (!response.ok) {
        throw new Error(`Backend returned ${response.status}`);
      }

      const data: { result: string } = await response.json();
      setGeneratedResult(data.result);
    } catch (error) {
      console.error("Could not generate prompt:", error);
      setGenerationError(
        "Could not generate a result. Check that the backend is running.",
      );
    } finally {
      setIsGenerating(false);
    }
  }

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "ArrowUp") {
        event.preventDefault();

        const nextTaskIndex = (taskIndex + 1) % tasks.length;

        selectTask(nextTaskIndex);
      }

      if (event.key === "ArrowDown") {
        event.preventDefault();

        const nextTaskIndex = (taskIndex - 1 + tasks.length) % tasks.length;

        selectTask(nextTaskIndex);
      }

      if (event.key === "ArrowRight") {
        event.preventDefault();

        setSubjectIndex(
          (currentIndex) => (currentIndex + 1) % currentTask.subjects.length,
        );
      }

      if (event.key === "ArrowLeft") {
        event.preventDefault();

        setSubjectIndex(
          (currentIndex) =>
            (currentIndex - 1 + currentTask.subjects.length) %
            currentTask.subjects.length,
        );
      }

      if (event.key === "Enter") {
        event.preventDefault();
        runPrompt();
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [taskIndex, currentTask, prompt]);

  return (
    <main className="flex min-h-screen flex-col bg-stone-50 text-zinc-900">
      <section className="flex flex-1 items-center justify-center p-8">
        <div className="max-w-6xl text-center text-5xl leading-tight tracking-tight md:text-7xl">
          <p className="min-h-[1.25em] text-violet-600">
            <TypeWriter
              key={currentTask.label}
              text={currentTask.label}
              characterDelay={30}
              onComplete={handleTaskComplete}
            />
          </p>

          <p className="mt-4 min-h-[2.5em] text-teal-600">
            <TypeWriter
              key={`${taskIndex}-${subjectIndex}`}
              text={currentSubject}
              characterDelay={20}
              start={!isTaskTyping}
            />
          </p>
        </div>
      </section>

      <section className="border-t border-zinc-200 bg-white p-6">
        <div className="mx-auto grid max-w-4xl gap-6 md:grid-cols-2">
          <label className="grid gap-2">
            <span className="text-sm font-medium">Task dial</span>

            <input
              type="range"
              min="0"
              max={tasks.length - 1}
              value={taskIndex}
              onChange={(event) => selectTask(Number(event.target.value))}
            />

            <span className="text-sm text-zinc-600">{currentTask.label}</span>
          </label>

          <label className="grid gap-2">
            <span className="text-sm font-medium">Subject dial</span>

            <input
              type="range"
              min="0"
              max={currentTask.subjects.length - 1}
              value={subjectIndex}
              onChange={(event) => setSubjectIndex(Number(event.target.value))}
            />

            <span className="text-sm text-zinc-600">{currentSubject}</span>
          </label>
        </div>

        <div className="mx-auto mt-6 flex max-w-4xl items-center justify-between gap-4">
          <p className="text-sm text-zinc-500">
            Keyboard: ↑/↓ task · ←/→ subject · Enter to run
          </p>

          <button
            type="button"
            onClick={runPrompt}
            className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700"
            disabled={isGenerating}
          >
            {isGenerating ? "Generating…" : "Run prompt"}
          </button>
          <div className="mt-6 min-h-12 text-center" aria-live="polite">
            {isGenerating && (
              <p className="text-sm text-zinc-500">Generating…</p>
            )}

            {generationError && (
              <p className="text-sm text-red-600">{generationError}</p>
            )}

            {generatedResult && (
              <p className="text-sm text-zinc-700">{generatedResult}</p>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}

export default App;
