import { LineRange } from "./Model";

/** Reports soft length limits without exposing source text or automatically wrapping literals. */
export function lineDiagnostics(source: string, ranges?: readonly LineRange[]): string[] {
  const diagnostics: string[] = [];
  source.split(/\r\n|\r|\n/).forEach((line, index) => {
    if (ranges && !ranges.some((range) => index + 1 >= range.startLine && index + 1 <= range.endLine)) return;
    if ([...line].length > 120) diagnostics.push(`[LONG_LINE] Line ${index + 1} exceeds the 120-character soft limit.`);
  });
  return diagnostics;
}
