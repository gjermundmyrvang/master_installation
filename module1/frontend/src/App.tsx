import { useCallback, useEffect, useState } from "react";
import { TypeWriter } from "./components/TypeWriter";
import "@fontsource/fraunces/500.css";
import "@fontsource/fraunces/600.css";

type PromptTask = {
  id: string;
  effortLabel: string;
  instruction: string;
  subjects: string[];
};

type GenerateResponse = {
  status?: string;
  detail?: string;
};

const displayFont = {
  fontFamily: '"Fraunces", Georgia, serif',
};

function App() {
  const [tasks, setTasks] = useState<PromptTask[]>([]);
  const [isLoadingTasks, setIsLoadingTasks] = useState(true);
  const [tasksError, setTasksError] = useState<string | null>(null);

  const [hasIntroFinished, setHasIntroFinished] = useState(false);

  const [taskIndex, setTaskIndex] = useState(0);
  const [subjectIndex, setSubjectIndex] = useState(0);

  const [isGenerating, setIsGenerating] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [generationElapsedSeconds, setGenerationElapsedSeconds] = useState(0);
  const [generationComplete, setGenerationComplete] = useState(false);

  const completionMessage =
    "Request processed successfully and the result will be shown on the screen on the wall to your right.";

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

  useEffect(() => {
    if (!isGenerating) {
      return;
    }

    const intervalId = window.setInterval(() => {
      setGenerationElapsedSeconds((seconds) => seconds + 1);
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [isGenerating]);

  useEffect(() => {
    if (!generationComplete) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setGenerationComplete(false);
    }, 10000);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [generationComplete]);

  const currentTask = tasks[taskIndex];
  const currentSubject = currentTask?.subjects[subjectIndex] ?? "";

  const generationMessage =
    generationElapsedSeconds >= 15
      ? "Still working, this prompt requires a little more work."
      : "Processing request.";

  const handleTaskComplete = useCallback(() => {
    setHasIntroFinished(true);
  }, []);

  const selectTask = useCallback((nextTaskIndex: number) => {
    setTaskIndex(nextTaskIndex);
    setGenerationError(null);
  }, []);

  const runPrompt = useCallback(async () => {
    if (!currentTask || !currentSubject || isGenerating) {
      return;
    }

    setGenerationElapsedSeconds(0);
    setIsGenerating(true);
    setGenerationError(null);
    setGenerationComplete(false);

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

      const data: GenerateResponse = await response.json();

      if (!response.ok) {
        throw new Error(data.detail ?? `Backend returned ${response.status}`);
      }

      if (data.status !== "stored") {
        throw new Error("Backend did not confirm that the result was stored.");
      }
      setGenerationComplete(true);
    } catch (error) {
      console.error("Could not generate prompt:", error);
      setGenerationError(
        "Could not generate a result. Check that the backend is running.",
      );
    } finally {
      setIsGenerating(false);
    }
  }, [currentSubject, currentTask, isGenerating]);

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

      if (event.key === "Enter" && !isGenerating) {
        event.preventDefault();
        void runPrompt();
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [
    currentTask,
    isGenerating,
    runPrompt,
    selectTask,
    taskIndex,
    tasks.length,
  ]);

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
    <main className="flex min-h-screen items-center justify-center bg-stone-50 p-8 text-zinc-900">
      <section className="flex w-full items-center justify-center">
        <div
          className="max-w-6xl text-center text-5xl font-medium leading-[1.08] tracking-[-0.045em] md:text-7xl"
          style={displayFont}
          aria-live="polite"
        >
          {isGenerating ? (
            <>
              <p className="min-h-[1.25em] text-zinc-900">
                <TypeWriter
                  key={generationMessage}
                  text={generationMessage}
                  characterDelay={30}
                />
              </p>

              <p className="mt-6 text-sm font-medium tracking-normal text-zinc-500">
                {generationElapsedSeconds}s
              </p>
            </>
          ) : generationComplete ? (
            <p className="min-h-[1.25em] text-green-500">
              <TypeWriter
                key="generation-complete"
                text={completionMessage}
                characterDelay={20}
              />
            </p>
          ) : generationError ? (
            <p className="min-h-[1.25em] text-red-600">
              <TypeWriter
                key={generationError}
                text={generationError}
                characterDelay={20}
              />
            </p>
          ) : (
            <>
              <p className="min-h-[1.25em] text-ring-cyan">
                <TypeWriter
                  key={currentTask.id}
                  text={currentTask.instruction}
                  characterDelay={30}
                  onComplete={handleTaskComplete}
                />
              </p>

              <p className="mt-4 min-h-[2.5em] text-ring-amber">
                <TypeWriter
                  key={subjectIndex}
                  text={currentSubject}
                  characterDelay={20}
                  start={hasIntroFinished}
                />
              </p>
            </>
          )}
        </div>
      </section>
    </main>
  );
}

export default App;
