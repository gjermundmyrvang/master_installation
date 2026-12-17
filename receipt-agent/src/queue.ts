/** Runs jobs one at a time, in the order they were added. */
export class SerialQueue {
  private tail: Promise<void> = Promise.resolve();

  push(job: () => Promise<void>): void {
    this.tail = this.tail
      .then(job)
      .catch((error) => console.error("[queue] job failed:", error));
  }

  /** Resolves when every job added so far has finished. */
  idle(): Promise<void> {
    return this.tail;
  }
}
