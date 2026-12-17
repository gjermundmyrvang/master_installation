import type { GeneratedItem } from "./types.js";
import { markdownToLines } from "./markdown.js";
import { toPrintable, wrap } from "./format.js";

/** A printer-independent description of the receipt. Every printer renders this. */
export type ReceiptLine =
  | { kind: "text"; text: string; align: "left" | "center" | "right"; bold?: boolean; large?: boolean }
  | { kind: "row"; left: string; right: string }
  | { kind: "rule"; heavy: boolean }
  | { kind: "blank" }
  /** Everything before this is printed now, then the printer waits before continuing. */
  | { kind: "pause"; ms: number };

export type ReceiptOptions = {
  width: number;
  timezone: string;
  /** 0 means no limit. */
  maxResponseChars: number;
};

export type FormatInput = {
  item: GeneratedItem;
  /** The downloaded response text, or null if it could not be loaded. */
  content: string | null;
  options: ReceiptOptions;
};

/** A receipt format turns one database row into receipt lines. Add new ones in src/formats. */
export type ReceiptFormat = (input: FormatInput) => ReceiptLine[];

type TextStyle = { align?: "left" | "center" | "right"; bold?: boolean; large?: boolean };

/** Small helper that every format uses to build its lines. */
export class ReceiptWriter {
  readonly lines: ReceiptLine[] = [];

  constructor(readonly options: ReceiptOptions) {}

  get width(): number {
    return this.options.width;
  }

  rule(heavy = false): void {
    this.lines.push({ kind: "rule", heavy });
  }

  blank(): void {
    this.lines.push({ kind: "blank" });
  }

  pause(ms: number): void {
    this.lines.push({ kind: "pause", ms });
  }

  text(value: string, style: TextStyle = {}): void {
    for (const line of wrap(toPrintable(value), this.width)) {
      this.lines.push({
        kind: "text",
        text: line,
        align: style.align ?? "left",
        bold: style.bold,
        large: style.large,
      });
    }
  }

  /** Label on the left, value on the right. Falls back to two lines if it does not fit. */
  row(label: string, value: string): void {
    const left = toPrintable(label);
    const right = toPrintable(value);

    if (left.length + right.length + 1 <= this.width) {
      this.lines.push({ kind: "row", left, right });
    } else {
      this.text(`${left}:`);
      this.text(right, { align: "right" });
    }
  }

  /** Text with a "| " margin, like a quote. */
  quoted(value: string): void {
    for (const line of wrap(toPrintable(value), this.width - 2)) {
      this.lines.push({ kind: "text", text: `| ${line}`, align: "left" });
    }
  }

  /** The response text, rendered from markdown, with the "| " margin. Honors maxResponseChars. */
  response(content: string | null): void {
    let responseText = content?.trim() ?? "";
    let truncated = false;

    const { maxResponseChars } = this.options;
    if (maxResponseChars > 0 && responseText.length > maxResponseChars) {
      responseText = responseText.slice(0, maxResponseChars).trimEnd();
      truncated = true;
    }

    if (!responseText) {
      this.text("[response text unavailable]");
      return;
    }

    for (const line of markdownToLines(responseText, this.width - 2)) {
      this.lines.push({ kind: "text", text: `| ${line.text}`.trimEnd(), align: "left", bold: line.bold });
    }
    if (truncated) this.lines.push({ kind: "text", text: "| [response shortened]", align: "left" });
  }
}
