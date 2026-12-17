import { loadConfig } from "./config.js";
import { createPrinter } from "./printers/index.js";
import { SerialQueue } from "./queue.js";
import { buildReceipt, getFormat } from "./formats/index.js";
import { retry } from "./retry.js";
import { Store } from "./store.js";
import type { GeneratedItem } from "./types.js";

const config = loadConfig();
getFormat(config.receiptFormat); // fail early on a typo in RECEIPT_FORMAT
const store = new Store(config);
const printer = createPrinter(config);
const queue = new SerialQueue();

// Ids that are queued or printed in this run, so a catch-up and a live event never print the same row twice.
const seen = new Set<string>();

const log = (message: string) => console.log(`[${new Date().toISOString()}] ${message}`);

function enqueue(item: GeneratedItem): void {
  if (seen.has(item.id)) return;
  seen.add(item.id);

  log(`Queued ${item.id.slice(0, 8)}`);
  queue.push(() => processItem(item));
}

async function processItem(item: GeneratedItem): Promise<void> {
  const shortId = item.id.slice(0, 8);
  let claimed = false;

  try {
    if (config.trackPrinted) {
      claimed = await store.claim(item.id);
      if (!claimed) {
        log(`Skipped ${shortId} (already printed or claimed elsewhere)`);
        return;
      }
    }

    // The row can arrive a moment before its file is readable, so try a few times.
    let content: string | null = null;
    try {
      content = await retry(`download ${shortId}`, () => store.fetchAttachment(item.storage_path), {
        attempts: 3,
        baseMs: 1000,
      });
    } catch (error) {
      log(`Printing ${shortId} without response text: ${error instanceof Error ? error.message : error}`);
    }

    const receipt = buildReceipt(config.receiptFormat, item, content, config);
    await retry(`print ${shortId}`, () => printer.print(receipt), { attempts: 5, baseMs: 2000, maxMs: 30_000 });

    if (config.trackPrinted) await store.markPrinted(item.id);
    log(`Printed ${shortId}`);
  } catch (error) {
    log(`Giving up on ${shortId}: ${error instanceof Error ? error.message : error}`);

    // Let a later catch-up try this row again.
    seen.delete(item.id);
    if (claimed) await store.releaseClaim(item.id);
  }
}

async function catchUp(): Promise<void> {
  try {
    const rows = await store.fetchUnprinted();
    if (rows.length > 0) log(`Catch-up found ${rows.length} unprinted row(s)`);
    rows.forEach(enqueue);
  } catch (error) {
    log(`Catch-up failed: ${error instanceof Error ? error.message : error}`);
  }
}

const channel = store.client
  .channel("receipt-agent")
  .on("postgres_changes", { event: "INSERT", schema: "public", table: config.table }, (payload) => {
    enqueue(payload.new as GeneratedItem);
  })
  .subscribe((status, error) => {
    log(`Realtime status: ${status}${error ? ` (${error.message})` : ""}`);

    if (status === "SUBSCRIBED") {
      if (config.trackPrinted) {
        // Runs on the first connect and after every reconnect, to pick up anything missed.
        void catchUp();
      } else {
        log("TRACK_PRINTED=false: only rows inserted while this is running will print.");
      }
    }
  });

log(`Receipt agent started. Printer: ${printer.name}. Format: ${config.receiptFormat}. Table: ${config.table}.`);

async function shutdown(): Promise<void> {
  log("Shutting down...");
  await store.client.removeChannel(channel);
  await queue.idle();
  process.exit(0);
}

process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());
