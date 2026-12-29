import { ParsedDocument } from "../formatting/Model";
import { LayoutUnit } from "./LayoutModel";

/** Collapses protected spans and separates tag whitespace from code for gap planning. */
export function getLayoutUnits(source: string, document: ParsedDocument): LayoutUnit[] {
  const ranges = [...document.protectedRanges].sort((a, b) => a.start - b.start || b.end - a.end);
  const units: LayoutUnit[] = [];
  let coveredUntil = -1;
  for (const token of document.tokens) {
    if (token.start < coveredUntil || token.whitespace) continue;
    const range = ranges.find((candidate) => candidate.start === token.start);
    if (range) {
      const original = source.slice(range.start, range.end);
      const text = range.kind === "comment" && /^(?:\/\/|#(?!\[))/.test(original) ? original.replace(/\r?\n$/, "") : original;
      units.push({ ...token, end: range.start + text.length, text, opaque: range.kind });
      coveredUntil = range.end;
    } else if (token.kind === "T_OPEN_TAG") {
      units.push({ ...token, end: token.start + 5, text: source.slice(token.start, token.start + 5) });
    } else if (token.kind === "T_CLOSE_TAG") {
      units.push({ ...token, end: token.start + 2, text: "?>" });
    } else {
      units.push(token);
    }
  }
  return units;
}
