import type { ReceiptLine } from "../receipt.js";
import { sleep } from "../sleep.js";
import type { Printer } from "./types.js";

type Options = {
  width: number;
  pauseScale: number;
  pauseFeedLines: number;
};

/** Draws the receipt in the terminal, as wide as the real paper, and waits at pauses like the real printer. */
export class ConsolePrinter implements Printer {
  readonly name = "console";

  constructor(private readonly options: Options) {}

  async print(lines: ReceiptLine[]): Promise<void> {
    const { width: w, pauseScale, pauseFeedLines } = this.options;
    const framed = (content: string) => `│${content.padEnd(w)}│`;

    let pending: string[] = [`┌${"─".repeat(w)}┐`];
    let first = true;
    const flush = () => {
      console.log(`${first ? "\n" : ""}${pending.join("\n")}`);
      first = false;
      pending = [];
    };

    for (const line of lines) {
      switch (line.kind) {
        case "text": {
          const free = Math.max(0, w - line.text.length);
          const pad = line.align === "center" ? Math.floor(free / 2) : line.align === "right" ? free : 0;
          pending.push(framed(" ".repeat(pad) + line.text));
          break;
        }
        case "row": {
          const gap = Math.max(1, w - line.left.length - line.right.length);
          pending.push(framed(line.left + " ".repeat(gap) + line.right));
          break;
        }
        case "rule":
          pending.push(framed((line.heavy ? "=" : "-").repeat(w)));
          break;
        case "blank":
          pending.push(framed(""));
          break;
        case "pause":
          for (let i = 0; i < pauseFeedLines; i++) pending.push(framed(""));
          flush();
          await sleep(line.ms * pauseScale);
          break;
      }
    }

    pending.push(`└${"─".repeat(w)}┘`);
    flush();
    console.log();
  }
}
