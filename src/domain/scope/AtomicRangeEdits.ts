import { coalesceEdits, validateEditScope } from "../formatting/EditPolicy";
import { LineRange, ParsedDocument, SourceRange, TextEdit } from "../formatting/Model";
import { mergeLineRanges } from "./LineScope";

const OWNERS = new Set(["class", "interface", "trait", "enum", "function", "method", "closure", "if", "for", "foreach", "while", "do", "switch", "try", "namespace", "expressionstatement", "return", "echo", "throw", "break", "continue", "usegroup", "propertystatement", "constantstatement", "traituse"]);

/** Chooses complete changed syntax regions atomically and keeps local edits everywhere else. */
export function selectAtomicRangeEdits(source: string, document: ParsedDocument, ranges: readonly LineRange[], local: readonly TextEdit[], full: readonly TextEdit[]): TextEdit[] {
  const scopes = mergeLineRanges(ranges);
  const starts = [0];
  for (let i = 0; i < source.length; i += 1) if (source[i] === "\n") starts.push(i + 1);
  const lineAt = (offset: number) => { let line = 0; while (line + 1 < starts.length && starts[line + 1]! <= offset) line += 1; return line; };
  const opening = document.tokens.find((token) => token.kind === "T_OPEN_TAG");
  const first = opening && document.tokens.find((token) => token.start >= opening.end && !token.whitespace);
  // A file-header gap belongs to the tag and first token, not solely to the next statement.
  const headerSelected = opening && first && scopes.some((scope) => scope.startLine <= lineAt(opening.start) + 1 && scope.endLine >= lineAt(first.start) + 1);
  const headerGap = (edit: SourceRange) => !!opening && !!first && edit.start >= opening.start + 5 && edit.end <= first.start;
  const scopedFull = full.filter((edit) => !headerGap(edit) || headerSelected);
  const selected = (edit: TextEdit) => { try { validateEditScope(source, [edit], ranges); return true; } catch { return false; } };
  const owners = document.syntax.filter((node) => OWNERS.has(node.kind)).map((node) => {
    const first = lineAt(node.start);
    const last = lineAt(Math.max(node.start, node.end - 1));
    return { start: starts[first]!, end: starts[last + 1] === undefined ? source.length : starts[last + 1]! - 1,
      first: first + 1, last: last + 1, size: node.end - node.start };
  }).filter((owner) => scopes.some((scope) => scope.startLine <= owner.first && scope.endLine >= owner.last));
  const eligible: SourceRange[] = [];
  for (const edit of scopedFull) {
    if ((source.slice(edit.start, edit.end).match(/\r\n|\r|\n/g) ?? []).join("") === (edit.replacement.match(/\r\n|\r|\n/g) ?? []).join("")) continue;
    const owner = owners.filter((candidate) => contains(candidate, edit)).sort((a, b) => a.size - b.size)[0];
    if (!owner) continue;
    const group = scopedFull.filter((candidate) => touches(owner, candidate));
    if (group.every((candidate) => contains(owner, candidate) && selected(candidate))) eligible.push(owner);
  }
  const regions: SourceRange[] = [];
  for (const region of eligible.sort((a, b) => a.start - b.start || b.end - a.end)) {
    if (!regions.some((outer) => contains(outer, region))) regions.push(region);
  }
  const result = [...local.filter((edit) => !headerSelected && headerGap(edit) || !regions.some((region) => touches(region, edit))),
    ...scopedFull.filter((edit) => regions.some((region) => contains(region, edit)))].sort((a, b) => a.start - b.start || a.end - b.end);
  return coalesceEdits(result);
}

/** Includes zero-width insertions at a region's boundaries. */
function contains(region: SourceRange, edit: SourceRange): boolean { return edit.start >= region.start && edit.end <= region.end; }

/** Treats boundary insertions as touching so mixed planning cannot introduce duplicate edits. */
function touches(region: SourceRange, edit: SourceRange): boolean {
  return edit.start === edit.end ? edit.start >= region.start && edit.start <= region.end : edit.start < region.end && edit.end > region.start;
}
