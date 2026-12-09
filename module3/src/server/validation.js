const MAX_WORDS = 500;
const MAX_CHARACTERS = 10_000;

export function validateNodeText(value) {
  if (typeof value !== "string") {
    return {
      ok: false,
      error: "Text must be a string.",
    };
  }

  const text = value.trim();

  if (text.length === 0) {
    return {
      ok: false,
      error: "Text cannot be empty.",
    };
  }

  if (text.length > MAX_CHARACTERS) {
    return {
      ok: false,
      error: `Text must contain at most ${MAX_CHARACTERS} characters.`,
    };
  }

  const wordCount = text.split(/\s+/).length;

  if (wordCount > MAX_WORDS) {
    return {
      ok: false,
      error: `Text must contain at most ${MAX_WORDS} words.`,
    };
  }

  return {
    ok: true,
    text,
    wordCount,
  };
}
