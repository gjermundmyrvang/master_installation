const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function retry<T>(
  label: string,
  fn: () => Promise<T>,
  { attempts = 5, baseMs = 1000, maxMs = 30_000 } = {},
): Promise<T> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (attempt === attempts) break;

      const delay = Math.min(baseMs * 2 ** (attempt - 1), maxMs);
      const message = error instanceof Error ? error.message : String(error);
      console.warn(`[retry] ${label} failed (attempt ${attempt}/${attempts}): ${message}. Retrying in ${delay} ms.`);
      await sleep(delay);
    }
  }

  throw lastError;
}
