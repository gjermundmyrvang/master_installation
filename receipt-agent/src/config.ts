export type PrintSettings = {
  /** Which layout to print. See src/formats. */
  receiptFormat: string;
  printerMode: "console" | "thermal";
  printerInterface: string;
  characterSet: string;
  width: number;
  timezone: string;
  maxResponseChars: number;
  /** Multiplies every pause. 1 = as written, 0.2 = five times faster, 0 = no waiting. */
  pauseScale: number;
  /** Blank lines fed at each pause, so the text slides out past the cutter. */
  pauseFeedLines: number;
};

export type Config = PrintSettings & {
  supabaseUrl: string;
  supabaseKey: string;
  table: string;
  bucket: string;
  trackPrinted: boolean;
};

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing environment variable ${name}. Copy .env.example to .env and fill it in.`);
  }
  return value;
}

function optional(name: string, fallback: string): string {
  return process.env[name]?.trim() || fallback;
}

function number(name: string, fallback: string): number {
  const raw = optional(name, fallback);
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) throw new Error(`${name} must be a number of 0 or more, got "${raw}".`);
  return value;
}

/** Everything that does not need a Supabase connection. The demo uses just this. */
export function loadPrintSettings(): PrintSettings {
  const printerMode = optional("PRINTER_MODE", "console");
  if (printerMode !== "console" && printerMode !== "thermal") {
    throw new Error(`PRINTER_MODE must be "console" or "thermal", got "${printerMode}".`);
  }

  return {
    receiptFormat: optional("RECEIPT_FORMAT", "standard"),
    printerMode,
    printerInterface: printerMode === "thermal" ? required("PRINTER_INTERFACE") : "",
    characterSet: optional("CHARACTER_SET", "PC865_NORDIC"),
    width: number("PRINTER_WIDTH", "48"),
    timezone: optional("TIMEZONE", "Europe/Oslo"),
    maxResponseChars: number("MAX_RESPONSE_CHARS", "0"),
    pauseScale: number("PAUSE_SCALE", "1"),
    pauseFeedLines: number("PAUSE_FEED_LINES", "3"),
  };
}

export function loadConfig(): Config {
  return {
    ...loadPrintSettings(),
    supabaseUrl: required("SUPABASE_URL"),
    supabaseKey: required("SUPABASE_KEY"),
    table: optional("SUPABASE_TABLE", "generated_items"),
    bucket: optional("SUPABASE_BUCKET", "generated-content"),
    trackPrinted: optional("TRACK_PRINTED", "false") === "true",
  };
}
