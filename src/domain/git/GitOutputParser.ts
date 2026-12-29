import { LineRange } from "../formatting/Model";

/** Rejects truncated NUL output instead of guessing filenames. */
export function nulFields(output: string): string[] {
  if (!output) return [];
  if (!output.endsWith("\0")) throw new Error("Truncated Git NUL output.");
  return output.slice(0, -1).split("\0");
}

/** Decodes cached name-status output, including rename/copy source and destination paths. */
export function parseNameStatus(output: string): Array<{ status: string; path: string; previousPath?: string }> {
  const fields = nulFields(output);
  const entries: Array<{ status: string; path: string; previousPath?: string }> = [];
  for (let i = 0; i < fields.length;) {
    const status = fields[i++]!;
    const first = fields[i++];
    if (!/^[ACDMRTUXB](?:\d+)?$/.test(status) || !first) throw new Error("Malformed Git name-status output.");
    if (/^[RC]/.test(status)) {
      const destination = fields[i++];
      if (!destination) throw new Error("Missing Git rename destination.");
      entries.push({ status: status[0]!, path: destination, previousPath: first });
    } else entries.push({ status, path: first });
  }
  return entries;
}

/** Reads index stage entries, preserving tabs/newlines in the filename. */
export function parseIndex(output: string): Array<{ mode: string; objectId: string; stage: number; path: string }> {
  return nulFields(output).map((entry) => {
    const match = /^(\d{6}) ([a-f0-9]{40}(?:[a-f0-9]{24})?) ([0-3])\t([\s\S]+)$/.exec(entry);
    if (!match) throw new Error("Malformed Git index output.");
    return { mode: match[1]!, objectId: match[2]!, stage: Number(match[3]), path: match[4]! };
  });
}

/** Extracts only added/replaced current-side lines; deleted-only hunks authorize no neighbor edits. */
export function parseChangedLines(diff: string, source: string): LineRange[] {
  const maximumLine = source.length === 0 ? 0 : source.split("\n").length - (source.endsWith("\n") ? 1 : 0);
  const ranges: LineRange[] = [];
  const sourceLines = source.split("\n");
  let hunk: { old: number; current: number; line: number } | undefined;
  const complete = () => { if (hunk && (hunk.old !== 0 || hunk.current !== 0)) throw new Error("Truncated Git diff hunk."); };
  for (const line of diff.split("\n")) {
    if (!line.startsWith("@@")) {
      if (line.startsWith("\\ No newline at end of file")) continue;
      if (!hunk || hunk.old === 0 && hunk.current === 0) continue;
      const marker = line[0];
      if (marker !== "+" && marker !== "-" && marker !== " ") throw new Error("Malformed Git diff body.");
      if (marker !== "+") hunk.old -= 1;
      if (marker !== "-") {
        if (line.slice(1) !== sourceLines[hunk.line - 1]) throw new Error("Git diff does not match the buffer snapshot.");
        if (marker === "+") {
          const previous = ranges[ranges.length - 1];
          if (previous && hunk.line === previous.endLine + 1) previous.endLine = hunk.line;
          else ranges.push({ startLine: hunk.line, endLine: hunk.line });
        }
        hunk.current -= 1; hunk.line += 1;
      }
      if (hunk.old < 0 || hunk.current < 0) throw new Error("Invalid Git diff body counts.");
      continue;
    }
    complete();
    const match = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (!match) throw new Error("Malformed Git diff hunk.");
    const oldCount = match[2] === undefined ? 1 : Number(match[2]);
    const startLine = Number(match[3]);
    const count = match[4] === undefined ? 1 : Number(match[4]);
    if (!Number.isSafeInteger(startLine) || !Number.isSafeInteger(count) || count < 0) throw new Error("Invalid Git hunk bounds.");
    if (!Number.isSafeInteger(oldCount) || oldCount < 0) throw new Error("Invalid Git hunk bounds.");
    hunk = { old: oldCount, current: count, line: startLine };
    if (count === 0) continue;
    const endLine = startLine + count - 1;
    if (startLine < 1 || endLine > maximumLine) throw new Error("Git hunk exceeds the supplied source snapshot.");
  }
  complete();
  return ranges;
}
