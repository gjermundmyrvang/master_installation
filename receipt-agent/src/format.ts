const numberFormat = new Intl.NumberFormat("en-GB", { maximumSignificantDigits: 4 });
const wholeNumberFormat = new Intl.NumberFormat("en-GB");

export function formatValue(value: number | null): string {
  return value === null ? "n/a" : numberFormat.format(value);
}

export function formatCount(value: number): string {
  if (value >= 10) return wholeNumberFormat.format(Math.round(value));
  if (value >= 1) return String(Math.round(value * 10) / 10);
  return new Intl.NumberFormat("en-GB", { maximumSignificantDigits: 2 }).format(value);
}

export function formatDate(value: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone,
  }).format(new Date(value));
}

export function formatTime(value: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone,
  }).format(new Date(value));
}

export function formatLabel(value: string): string {
  return value
    .replaceAll("-", " ")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

/**
 * Makes text safe for a thermal printer. Typographic characters become ASCII,
 * emoji are dropped, and anything outside Latin-1 becomes "?". Latin-1 letters
 * such as æ ø å are kept, so set a matching code page on the printer.
 */
export function toPrintable(text: string): string {
  return text
    .replace(/[\u2018\u2019\u201A\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201E\u2033]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/[\u2192\u21D2]/g, "->")
    .replace(/[\u2190\u21D0]/g, "<-")
    .replace(/\u2194/g, "<->")
    .replace(/[\u2022\u25CF\u25E6]/g, "*")
    .replace(/\u00D7/g, "x")
    .replace(/\t/g, "  ")
    .replace(/\r/g, "")
    .replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, "")
    .replace(/[^\n\x20-\x7E\u00C0-\u00FF]/g, "?");
}

/** Word-wraps text to the given width. Words longer than the width are split. Keeps explicit newlines. */
export function wrap(text: string, width: number): string[] {
  const lines: string[] = [];

  for (const paragraph of text.split("\n")) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }

    let current = "";
    for (let word of words) {
      while (word.length > width) {
        if (current) {
          lines.push(current);
          current = "";
        }
        lines.push(word.slice(0, width));
        word = word.slice(width);
      }

      if (!current) current = word;
      else if (current.length + 1 + word.length <= width) current += ` ${word}`;
      else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }

  return lines;
}
