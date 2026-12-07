import { useCallback, useEffect, useState } from "react";
import { TypeWriter } from "./components/TypeWriter";

type PromptTask = {
  id: string;
  effortLabel: string;
  instruction: string;
  subjects: string[];
};

function App() {
  const [tasks, setTasks] = useState<PromptTask[]>([]);
  const [isLoadingTasks, setIsLoadingTasks] = useState(true);
  const [tasksError, setTasksError] = useState<string | null>(null);

  const [taskIndex, setTaskIndex] = useState(0);
  const [subjectIndex, setSubjectIndex] = useState(0);
  const [isTaskTyping, setIsTaskTyping] = useState(true);

  const [generatedModel, setGeneratedModel] = useState<string | null>(null);
  const [generationStatus, setGenerationStatus] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);

  useEffect(() => {
    async function loadTasks() {
      try {
        const response = await fetch(
          `${import.meta.env.VITE_API_BASE_URL}/tasks`,
        );

        if (!response.ok) {
          throw new Error(`Backend returned ${response.status}`);
        }

        const loadedTasks: PromptTask[] = await response.json();

        if (loadedTasks.length === 0) {
          throw new Error("Backend returned no tasks.");
        }

        setTasks(loadedTasks);
        setTaskIndex(0);
        setSubjectIndex(0);
      } catch (error) {
        console.error("Could not load tasks:", error);
        setTasksError("Could not load the available tasks.");
      } finally {
        setIsLoadingTasks(false);
      }
    }

    void loadTasks();
  }, []);

  const currentTask = tasks[taskIndex];
  const currentSubject = currentTask?.subjects[subjectIndex] ?? "";

  const handleTaskComplete = useCallback(() => {
    setIsTaskTyping(false);
  }, []);

  const selectTask = useCallback((nextTaskIndex: number) => {
    setIsTaskTyping(true);
    setTaskIndex(nextTaskIndex);
    setSubjectIndex(0);
  }, []);

  const runPrompt = useCallback(async () => {
    if (!currentTask || !currentSubject) {
      return;
    }

    setIsGenerating(true);
    setGenerationError(null);
    setGenerationStatus(null);

    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/generate`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            task_id: currentTask.id,
            subject: currentSubject,
          }),
        },
      );

      if (!response.ok) {
        throw new Error(`Backend returned ${response.status}`);
      }

      const data: {
        status?: string;
        detail?: string;
        model?: string;
      } = await response.json();

      if (!response.ok) {
        throw new Error(data.detail ?? `Backend returned ${response.status}`);
      }

      if (data.status !== "stored") {
        throw new Error("Backend did not confirm that the result was stored.");
      }
      if (!data.model) {
        throw new Error("Backend did not return the model information.");
      }

      setGeneratedModel(data.model);

      setGenerationStatus("Generated content was stored successfully.");
    } catch (error) {
      console.error("Could not generate prompt:", error);
      setGenerationError(
        "Could not generate a result. Check that the backend is running.",
      );
    } finally {
      setIsGenerating(false);
    }
  }, [currentSubject, currentTask]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (!currentTask || tasks.length === 0) {
        return;
      }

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

      if (event.key === "ArrowRight" && currentTask.subjects.length > 0) {
        event.preventDefault();

        setSubjectIndex(
          (currentIndex) => (currentIndex + 1) % currentTask.subjects.length,
        );
      }

      if (event.key === "ArrowLeft" && currentTask.subjects.length > 0) {
        event.preventDefault();

        setSubjectIndex(
          (currentIndex) =>
            (currentIndex - 1 + currentTask.subjects.length) %
            currentTask.subjects.length,
        );
      }

      if (event.key === "Enter") {
        event.preventDefault();
        void runPrompt();
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [currentTask, runPrompt, selectTask, taskIndex, tasks.length]);

  if (isLoadingTasks) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-stone-50 p-8 text-zinc-500">
        Loading tasks…
      </main>
    );
  }

  if (tasksError || !currentTask) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-stone-50 p-8 text-red-600">
        {tasksError ?? "No tasks are available."}
      </main>
    );
  }

  return (
    <main className="flex min-h-screen flex-col bg-stone-50 text-zinc-900">
      <section className="flex flex-1 items-center justify-center p-8">
        <div className="max-w-6xl text-center text-5xl leading-tight tracking-tight md:text-7xl">
          <p className="mb-4 text-sm font-medium uppercase tracking-[0.2em] text-zinc-500 md:text-base">
            {currentTask.effortLabel}
          </p>

          <p className="min-h-[1.25em] text-violet-600">
            <TypeWriter
              key={currentTask.id}
              text={currentTask.instruction}
              characterDelay={30}
              onComplete={handleTaskComplete}
            />
          </p>

          <p className="mt-4 min-h-[2.5em] text-teal-600">
            <TypeWriter
              key={`${currentTask.id}-${subjectIndex}`}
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

            <span className="text-sm text-zinc-600">
              {currentTask.effortLabel}: {currentTask.instruction}
            </span>
          </label>

          <label className="grid gap-2">
            <span className="text-sm font-medium">Subject dial</span>

            <input
              type="range"
              min="0"
              max={Math.max(currentTask.subjects.length - 1, 0)}
              value={subjectIndex}
              onChange={(event) => setSubjectIndex(Number(event.target.value))}
              disabled={currentTask.subjects.length === 0}
            />

            <span className="text-sm text-zinc-600">{currentSubject}</span>
          </label>
        </div>

        <div className="mx-auto mt-6 max-w-4xl">
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm text-zinc-500">
              Keyboard: ↑/↓ task · ←/→ subject · Enter to run
            </p>

            <button
              type="button"
              onClick={() => void runPrompt()}
              disabled={isGenerating || !currentSubject}
              className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isGenerating ? "Generating…" : "Run prompt"}
            </button>
          </div>

          <div className="mt-6 min-h-12 text-center" aria-live="polite">
            {isGenerating && (
              <p className="text-sm text-zinc-500">Generating…</p>
            )}

            {generationError && (
              <p className="text-sm text-red-600">{generationError}</p>
            )}

            {generationStatus && (
              <div className="text-sm text-green-700">
                <p>{generationStatus}</p>

                {generatedModel && (
                  <p className="mt-1 text-zinc-600">
                    Model used:{" "}
                    <span className="font-medium">{generatedModel}</span>
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}

export default App;
