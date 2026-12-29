import { LineRange, SourceToken, TextEdit } from "./Model";

/** Rejects malformed ranges instead of broadening the caller's scope. */
export function validateRanges(ranges: readonly LineRange[]): void {
  for (const range of ranges) {
    if (!Number.isSafeInteger(range.startLine) || !Number.isSafeInteger(range.endLine) ||
        range.startLine < 1 || range.endLine < range.startLine) {
      throw new Error("Invalid one-based inclusive line range.");
    }
  }
}

/** Applies ordered non-overlapping edits using original offsets exactly once. */
export function applyEdits(source: string, edits: readonly TextEdit[]): string {
  let cursor = 0;
  const parts: string[] = [];
  for (const edit of edits) {
    if (!Number.isSafeInteger(edit.start) || !Number.isSafeInteger(edit.end) ||
        edit.start < cursor || edit.end < edit.start || edit.end > source.length) {
      throw new Error("Invalid or overlapping source edits.");
    }
    parts.push(source.slice(cursor, edit.start), edit.replacement);
    cursor = edit.end;
  }
  parts.push(source.slice(cursor));
  return parts.join("");
}

/** Combines adjacent replacements only after scope/group decisions have been made. */
export function coalesceEdits(edits: readonly TextEdit[]): TextEdit[] {
  const merged: TextEdit[] = [];
  for (const edit of edits) {
    const previous = merged[merged.length - 1];
    if (previous?.end === edit.start) { previous.end = edit.end; previous.replacement += edit.replacement; }
    else merged.push({ ...edit });
  }
  return merged;
}

/** Rejects edits touching any original line outside the caller's selected ranges. */
export function validateEditScope(source: string, edits: readonly TextEdit[], ranges?: readonly LineRange[]): void {
  if (ranges === undefined) return;
  const starts = [0];
  for (let offset = 0; offset < source.length; offset += 1) {
    if (source[offset] === "\n") starts.push(offset + 1);
  }
  for (const edit of edits) {
    for (let index = 0; index < starts.length; index += 1) {
      const start = starts[index]!;
      const end = starts[index + 1] ?? source.length + 1;
      const touches = edit.start === edit.end
        ? edit.start >= start && edit.start < end
        : edit.start < end && edit.end > start;
      if (touches && !ranges.some((range) => index + 1 >= range.startLine && index + 1 <= range.endLine)) {
        throw new Error("Edit would change an out-of-scope original line.");
      }
    }
  }
}

/** Compares all non-whitespace token text, including comments and literal contents. */
export function haveEquivalentTokens(
  before: readonly SourceToken[],
  after: readonly SourceToken[]
): boolean {
  const significant = (tokens: readonly SourceToken[]) => tokens
    .filter((token) => !token.whitespace)
    .map((token) => [token.kind, token.text]);
  return JSON.stringify(significant(before)) === JSON.stringify(significant(after));
}
