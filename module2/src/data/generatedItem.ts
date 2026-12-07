import { supabase } from "../lib/supabase";
import type { GeneratedItem } from "../types/generatedItem";

const GENERATED_ITEMS_TABLE = "generated_items";
const GENERATED_CONTENT_BUCKET = "generated-content";

export async function fetchGeneratedItemsCount(): Promise<number> {
  const { count, error } = await supabase
    .from(GENERATED_ITEMS_TABLE)
    .select("*", {
      count: "exact",
      head: true,
    });

  if (error) {
    throw new Error(`Could not load generated item count: ${error.message}`);
  }

  return count ?? 0;
}

export async function fetchMostRecentGeneratedItem(): Promise<GeneratedItem | null> {
  const { data, error } = await supabase
    .from(GENERATED_ITEMS_TABLE)
    .select("*")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(
      `Could not load the most recent generated item: ${error.message}`,
    );
  }

  return data as GeneratedItem | null;
}

type GeneratedAttachment = {
  content: string;
  wordCount: number;
};

export async function fetchGeneratedAttachment(
  storagePath: string,
): Promise<GeneratedAttachment> {
  if (!storagePath.trim()) {
    return {
      content: "",
      wordCount: 0,
    };
  }

  const { data, error } = await supabase.storage
    .from(GENERATED_CONTENT_BUCKET)
    .download(storagePath);

  if (error) {
    throw new Error(
      `Could not download generated attachment "${storagePath}": ${error.message}`,
    );
  }

  const content = await data.text();

  return {
    content,
    wordCount: countWords(content),
  };
}

function countWords(text: string): number {
  const trimmedText = text.trim();

  return trimmedText ? trimmedText.split(/\s+/).length : 0;
}
