import { marked, type Token, type Tokens } from "marked";
import { toPrintable, wrap } from "./format.js";

export type MdLine = { text: string; bold?: boolean };

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&nbsp;": " ",
};

function decode(text: string): string {
  return text.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (match) => ENTITIES[match] ?? match);
}

function inlineToText(tokens: Token[] | undefined): string {
  if (!tokens) return "";

  return tokens
    .map((token): string => {
      switch (token.type) {
        case "strong":
        case "em":
        case "del":
        case "link":
          return inlineToText((token as Tokens.Generic).tokens);
        case "codespan":
          return decode((token as Tokens.Codespan).text);
        case "image":
          return (token as Tokens.Image).text;
        case "br":
          return "\n";
        case "html":
          return "";
        case "text":
        case "escape": {
          const inner = (token as Tokens.Text).tokens;
          return inner ? inlineToText(inner) : decode((token as Tokens.Text).text);
        }
        default:
          return decode((token as Tokens.Generic).raw ?? "");
      }
    })
    .join("");
}

function textLines(text: string, width: number, bold = false): MdLine[] {
  return wrap(toPrintable(text), width).map((line) => ({ text: line, bold }));
}

function prefixed(lines: MdLine[], first: string, rest: string): MdLine[] {
  return lines.map((line, index) => ({ ...line, text: (index === 0 ? first : rest) + line.text }));
}

function render(tokens: Token[], width: number): MdLine[] {
  const blocks: MdLine[][] = [];

  for (const token of tokens) {
    switch (token.type) {
      case "heading":
        blocks.push(textLines(inlineToText((token as Tokens.Heading).tokens).toUpperCase(), width, true));
        break;

      case "paragraph":
      case "text": {
        const t = token as Tokens.Paragraph;
        blocks.push(textLines(inlineToText(t.tokens) || decode(t.text), width));
        break;
      }

      case "list": {
        const list = token as Tokens.List;
        const start = typeof list.start === "number" ? list.start : 1;
        const items: MdLine[] = [];

        list.items.forEach((item, index) => {
          const marker = list.ordered ? `${start + index}. ` : "- ";
          const inner = render(item.tokens, width - marker.length);
          items.push(...prefixed(inner, marker, " ".repeat(marker.length)));
        });
        blocks.push(items);
        break;
      }

      case "blockquote":
        blocks.push(prefixed(render((token as Tokens.Blockquote).tokens, width - 2), "> ", "> "));
        break;

      case "code": {
        const code = toPrintable((token as Tokens.Code).text);
        const lines = code.split("\n").flatMap((line) => wrap(line || " ", width - 2));
        blocks.push(lines.map((text) => ({ text: `  ${text}` })));
        break;
      }

      case "table": {
        const table = token as Tokens.Table;
        const rows = [table.header, ...table.rows].map((row) =>
          row.map((cell) => inlineToText(cell.tokens)).join(" | "),
        );
        blocks.push(rows.flatMap((row, i) => textLines(row, width, i === 0)));
        break;
      }

      case "hr":
        blocks.push([{ text: "-".repeat(width) }]);
        break;

      default:
        break; // space, html and anything unknown are skipped
    }
  }

  // One blank line between blocks.
  return blocks
    .filter((block) => block.length > 0)
    .flatMap((block, index) => (index === 0 ? block : [{ text: "" }, ...block]));
}

/** Converts markdown into wrapped, printable plain-text lines. */
export function markdownToLines(markdown: string, width: number): MdLine[] {
  return render(marked.lexer(markdown), width);
}
