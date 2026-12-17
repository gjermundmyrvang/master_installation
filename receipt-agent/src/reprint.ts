// Prints an existing row again, in any format, without touching its printed status.
// Usage: pnpm reprint [latest|<row id>] [format]
import { loadConfig } from "./config.js";
import { buildReceipt, formatNames, getFormat } from "./formats/index.js";
import { createPrinter } from "./printers/index.js";
import { Store } from "./store.js";

const [target = "latest", formatArg] = process.argv.slice(2);

const config = loadConfig();
const formatName = formatArg ?? config.receiptFormat;
getFormat(formatName);

const store = new Store(config);
const item = target === "latest" ? await store.fetchLatest() : await store.fetchById(target);

if (!item) {
  console.error(target === "latest" ? "The table has no rows yet." : `No row with id ${target}.`);
  process.exit(1);
}

let content: string | null = null;
try {
  content = await store.fetchAttachment(item.storage_path);
} catch (error) {
  console.warn(`Printing without response text: ${error instanceof Error ? error.message : error}`);
}

const printer = createPrinter(config);
console.log(`Printing ${item.id.slice(0, 8)} as "${formatName}" on ${printer.name}. Formats: ${formatNames.join(", ")}.`);

await printer.print(buildReceipt(formatName, item, content, config));
process.exit(0);
