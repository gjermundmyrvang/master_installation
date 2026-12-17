import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Config } from "./config.js";
import type { GeneratedItem } from "./types.js";

// A claim older than this is assumed to belong to a crashed run and can be taken over.
const CLAIM_TIMEOUT_MS = 2 * 60_000;

export class Store {
  readonly client: SupabaseClient;

  constructor(private readonly config: Pick<Config, "supabaseUrl" | "supabaseKey" | "table" | "bucket">) {
    this.client = createClient(config.supabaseUrl, config.supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  async fetchAttachment(storagePath: string): Promise<string> {
    if (!storagePath.trim()) return "";

    const { data, error } = await this.client.storage.from(this.config.bucket).download(storagePath);
    if (error) throw new Error(`Could not download "${storagePath}": ${error.message}`);

    return data.text();
  }

  async fetchLatest(): Promise<GeneratedItem | null> {
    const { data, error } = await this.client
      .from(this.config.table)
      .select("*")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) throw new Error(`Could not load the latest row: ${error.message}`);
    return data as GeneratedItem | null;
  }

  async fetchById(id: string): Promise<GeneratedItem | null> {
    const { data, error } = await this.client.from(this.config.table).select("*").eq("id", id).maybeSingle();

    if (error) throw new Error(`Could not load row ${id}: ${error.message}`);
    return data as GeneratedItem | null;
  }

  /** Oldest first, so a backlog prints in the order it was created. */
  async fetchUnprinted(limit = 50): Promise<GeneratedItem[]> {
    const { data, error } = await this.client
      .from(this.config.table)
      .select("*")
      .is("printed_at", null)
      .order("created_at", { ascending: true })
      .limit(limit);

    if (error) throw new Error(`Could not load unprinted rows: ${error.message}`);
    return (data ?? []) as GeneratedItem[];
  }

  /** Atomically takes a row for printing. Returns false if someone else has it or it is already printed. */
  async claim(id: string): Promise<boolean> {
    const staleBefore = new Date(Date.now() - CLAIM_TIMEOUT_MS).toISOString();

    const { data, error } = await this.client
      .from(this.config.table)
      .update({ print_claimed_at: new Date().toISOString() })
      .eq("id", id)
      .is("printed_at", null)
      .or(`print_claimed_at.is.null,print_claimed_at.lt.${staleBefore}`)
      .select("id");

    if (error) throw new Error(`Could not claim ${id}: ${error.message}`);
    return (data?.length ?? 0) > 0;
  }

  async markPrinted(id: string): Promise<void> {
    const { error } = await this.client
      .from(this.config.table)
      .update({ printed_at: new Date().toISOString() })
      .eq("id", id);

    if (error) throw new Error(`Could not mark ${id} as printed: ${error.message}`);
  }

  async releaseClaim(id: string): Promise<void> {
    const { error } = await this.client
      .from(this.config.table)
      .update({ print_claimed_at: null })
      .eq("id", id)
      .is("printed_at", null);

    if (error) console.error(`Could not release claim on ${id}: ${error.message}`);
  }
}
