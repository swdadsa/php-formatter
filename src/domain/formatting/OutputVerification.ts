import { annotateSyntax } from "../layout/AnnotateSyntax";
import { getLayoutUnits } from "../layout/LayoutUnits";
import { unitText } from "../layout/SpacingPolicy";
import { ParsedDocument } from "./Model";
import { hasSafeStatementEnding } from "../layout/StatementEndingPolicy";
import { orderedModifiers } from "../layout/ModifierOrder";

/** Requires identical syntax plus exact token text except for explicitly approved normalization. */
export function verifyPsr12Output(beforeText: string, before: ParsedDocument, afterText: string, after: ParsedDocument): boolean {
  if (before.semanticKey !== after.semanticKey) return false;
  const outputUnits = getLayoutUnits(afterText, after);
  if (!outputUnits.some((unit) => unit.kind === "T_CLOSE_TAG") &&
      !hasSafeStatementEnding(outputUnits, annotateSyntax(afterText, after, outputUnits))) return false;
  const canonical = (source: string, document: ParsedDocument) => {
    const units = getLayoutUnits(source, document);
    const facts = annotateSyntax(source, document, units);
    const modifiers = orderedModifiers(source, document, units);
    return units.filter((unit) => unit.kind !== "T_CLOSE_TAG").map((original) => {
      const unit = modifiers.get(original.start) ?? original;
      return [unit.opaque ?? unit.kind, unitText(unit, facts)];
    });
  };
  return JSON.stringify(canonical(beforeText, before)) === JSON.stringify(canonical(afterText, after));
}
