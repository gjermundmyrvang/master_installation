import type { GeneratedItem } from "../types.js";
import type { ReceiptFormat, ReceiptLine, ReceiptOptions } from "../receipt.js";
import { standard } from "./standard.js";
import { talking } from "./talking.js";

/** Register new formats here. The key is what you put in RECEIPT_FORMAT. */
export const formats: Record<string, ReceiptFormat> = {
  standard,
  talking,
};

export const formatNames = Object.keys(formats);

export function getFormat(name: string): ReceiptFormat {
  const format = formats[name];
  if (!format) {
    throw new Error(`Unknown receipt format "${name}". Available formats: ${formatNames.join(", ")}.`);
  }
  return format;
}

export function buildReceipt(
  formatName: string,
  item: GeneratedItem,
  content: string | null,
  options: ReceiptOptions,
): ReceiptLine[] {
  return getFormat(formatName)({ item, content, options });
}
