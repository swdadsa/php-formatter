import { LineRange } from "../formatting/Model";

/** Merges one-based inclusive scopes without enlarging them across unchanged gaps. */
export function mergeLineRanges(ranges: readonly LineRange[]): LineRange[] {
  const result: LineRange[] = [];
  for (const range of [...ranges].sort((a, b) => a.startLine - b.startLine)) {
    const previous = result[result.length - 1];
    if (previous && range.startLine <= previous.endLine + 1) previous.endLine = Math.max(previous.endLine, range.endLine);
    else result.push({ ...range });
  }
  return result;
}

/** Applies explicit editor selection as an intersection, never an expansion of Git scope. */
export function intersectLineRanges(git: readonly LineRange[], selection?: readonly LineRange[]): LineRange[] {
  if (selection === undefined) return mergeLineRanges(git);
  const intersections: LineRange[] = [];
  for (const a of git) for (const b of selection) {
    const startLine = Math.max(a.startLine, b.startLine);
    const endLine = Math.min(a.endLine, b.endLine);
    if (startLine <= endLine) intersections.push({ startLine, endLine });
  }
  return mergeLineRanges(intersections);
}
