import { coalesceEdits, validateEditScope } from "../formatting/EditPolicy";
import { FormattingPlanner, LineRange, ParsedDocument, TextEdit } from "../formatting/Model";
import { annotateSyntax } from "./AnnotateSyntax";
import { matchDelimiters } from "./DelimiterPairs";
import { getLayoutUnits } from "./LayoutUnits";
import { renderGaps } from "./LayoutRenderer";
import { unitText } from "./SpacingPolicy";
import { structuralBreaks } from "./StructuralBreaks";
import { hasSafeStatementEnding } from "./StatementEndingPolicy";
import { selectAtomicRangeEdits } from "../scope/AtomicRangeEdits";
import { orderedModifiers } from "./ModifierOrder";

/** Plans PSR-12 whitespace and approved token normalization against original offsets. */
export class Psr12Planner implements FormattingPlanner {
  readonly profile = "psr12" as const;

  /** Uses one immutable syntax snapshot and rejects ungrouped expression continuations. */
  plan(source: string, document: ParsedDocument, ranges?: readonly LineRange[], options?: { allowStructuralRanges?: boolean; retainEditBoundaries?: boolean }): TextEdit[] {
    if (ranges !== undefined && options?.allowStructuralRanges) {
      const local = this.plan(source, document, ranges, { retainEditBoundaries: true });
      let full: TextEdit[];
      try { full = this.plan(source, document, undefined, { retainEditBoundaries: true }); } catch { return coalesceEdits(local); }
      return selectAtomicRangeEdits(source, document, ranges, local, full);
    }
    const structural = ranges === undefined;
    const units = getLayoutUnits(source, document).filter((unit) => !structural || unit.kind !== "T_CLOSE_TAG");
    const facts = annotateSyntax(source, document, units);
    const modifiers = orderedModifiers(source, document, units, ranges);
    if ((structural || !document.tokens.some((token) => token.kind === "T_CLOSE_TAG")) && !hasSafeStatementEnding(units, facts)) {
      throw new Error("Cannot safely format a missing or implicit statement terminator.");
    }
    const pairs = matchDelimiters(source, units, facts);
    for (const range of document.continuations) {
      if (range.kind === "chain" || !/[\r\n]/.test(source.slice(range.start, range.end))) continue;
      const grouped = [...pairs.values()].some((pair) => !pair.block && units[pair.open]!.start < range.start && units[pair.close]!.start >= range.end);
      if (!grouped) throw new Error("Unsupported AST expression continuation outside a delimited expression.");
    }
    const gaps = renderGaps(source, units, pairs, facts, structuralBreaks(units, pairs, facts, document, source), structural, document);
    const edits: TextEdit[] = [];
    const add = (start: number, end: number, replacement: string) => {
      const edit = minimalEdit(source, start, end, replacement);
      if (!edit) return;
      if (ranges !== undefined && JSON.stringify(source.slice(edit.start, edit.end).match(/\r\n|\r|\n/g)) !== JSON.stringify(edit.replacement.match(/\r\n|\r|\n/g))) return;
      try { validateEditScope(source, [edit], ranges); } catch { return; }
      const previous = edits[edits.length - 1];
      if (previous?.end === edit.start && !options?.retainEditBoundaries) { previous.end = edit.end; previous.replacement += edit.replacement; }
      else edits.push(edit);
    };
    for (let i = 0; i < units.length; i += 1) {
      const unit = units[i]!;
      const start = units[i - 1]?.end ?? 0;
      const gap = gaps[i] ?? "";
      const original = source.slice(start, unit.start);
      if (ranges !== undefined && /[\r\n]/.test(original)) {
        const before = original.split(/(\r\n|\r|\n)/);
        const after = gap.split(/(\r\n|\r|\n)/);
        if (JSON.stringify(before.filter((_, index) => index % 2)) !== JSON.stringify(after.filter((_, index) => index % 2))) throw new Error("Range layout changed original newlines.");
        let offset = start;
        for (let part = 0; part < before.length; part += 1) {
          if (part % 2 === 0) add(offset, offset + before[part]!.length, after[part] ?? "");
          offset += before[part]!.length;
        }
      } else add(start, unit.start, gap);
      add(unit.start, unit.end, unitText(modifiers.get(unit.start) ?? unit, facts));
    }
    const last = units[units.length - 1];
    if (last) add(last.end, source.length, structural ? "\n" : source.slice(last.end));
    return edits;
  }
}

/** Trims unchanged bytes so a shared newline does not accidentally widen edit scope. */
function minimalEdit(source: string, start: number, end: number, replacement: string): TextEdit | undefined {
  const original = source.slice(start, end);
  let prefix = 0;
  while (prefix < original.length && prefix < replacement.length && original[prefix] === replacement[prefix]) prefix += 1;
  let suffix = 0;
  while (suffix < original.length - prefix && suffix < replacement.length - prefix && original[original.length - 1 - suffix] === replacement[replacement.length - 1 - suffix]) suffix += 1;
  if (prefix === original.length && prefix === replacement.length) return undefined;
  return { start: start + prefix, end: end - suffix, replacement: replacement.slice(prefix, replacement.length - suffix) };
}
