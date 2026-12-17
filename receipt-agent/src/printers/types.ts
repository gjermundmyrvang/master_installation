import type { ReceiptLine } from "../receipt.js";

export interface Printer {
  readonly name: string;
  /** Resolves once the receipt has been handed to the printer. Rejects if it could not be printed. */
  print(lines: ReceiptLine[]): Promise<void>;
}
