import { SourceToken } from "../../domain/formatting/Model";

/** Reconstructs only omitted whitespace; every non-whitespace token must match the source exactly. */
export function locateTokens(source: string, rawTokens: readonly (string | string[])[]): SourceToken[] {
  const tokens: SourceToken[] = [];
  let offset = 0;
  for (const raw of rawTokens) {
    const kind = typeof raw === "string" ? "symbol" : String(raw[0]);
    const text = typeof raw === "string" ? raw : String(raw[1]);
    const skippedStart = offset;
    // php-parser 3.7 omits whitespace after named-argument colons inside attributes.
    while (!source.startsWith(text, offset) && /\s/.test(source[offset] ?? "") && offset < source.length) offset += 1;
    if (offset > skippedStart) tokens.push({ start: skippedStart, end: offset, kind: "T_WHITESPACE", text: source.slice(skippedStart, offset), whitespace: true });
    if (!source.startsWith(text, offset)) throw new Error("Parser token offsets do not reconstruct the source.");
    tokens.push({ start: offset, end: offset + text.length, kind, text, whitespace: kind === "T_WHITESPACE" });
    offset += text.length;
  }
  if (offset < source.length && /^\s*$/.test(source.slice(offset))) tokens.push({ start: offset, end: source.length, kind: "T_WHITESPACE", text: source.slice(offset), whitespace: true });
  if (tokens.map((token) => token.text).join("") !== source) throw new Error("Parser token offsets do not reconstruct the source.");
  return tokens;
}
