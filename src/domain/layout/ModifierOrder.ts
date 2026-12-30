import { validateEditScope } from "../formatting/EditPolicy";
import { LineRange, ParsedDocument } from "../formatting/Model";
import { LayoutUnit } from "./LayoutModel";

const RANK: Readonly<Record<string, number>> = { abstract: 0, final: 0, public: 1, protected: 1, private: 1, static: 2 };
const DECLARATIONS = new Set(["method", "propertystatement", "constantstatement", "class"]);

/** Maps complete declaration modifier prefixes to PSR-12 order, never moving comments or names. */
export function orderedModifiers(source: string, document: ParsedDocument, units: readonly LayoutUnit[], ranges?: readonly LineRange[]): Map<number, LayoutUnit> {
  const replacements = new Map<number, LayoutUnit>();
  for (const node of document.syntax) {
    if (!DECLARATIONS.has(node.kind)) continue;
    const start = units.findIndex((unit) => unit.start === node.start);
    if (start < 0) continue;
    const prefix: LayoutUnit[] = [];
    let index = start;
    while (index < units.length) {
      const unit = units[index]!;
      if (unit.opaque || RANK[unit.text.toLowerCase()] === undefined || !/^T_(ABSTRACT|FINAL|PUBLIC|PROTECTED|PRIVATE|STATIC)$/.test(unit.kind)) break;
      prefix.push(unit); index++;
    }
    const next = units[index];
    if (prefix.length < 2 || !next || next.opaque || next.kind === "T_READONLY") continue;
    try { validateEditScope(source, [{ start: prefix[0]!.start, end: prefix[prefix.length - 1]!.end, replacement: "" }], ranges); }
    catch { continue; }
    const sorted = [...prefix].sort((a, b) => RANK[a.text.toLowerCase()]! - RANK[b.text.toLowerCase()]!);
    prefix.forEach((unit, position) => replacements.set(unit.start, sorted[position]!));
  }
  return replacements;
}
