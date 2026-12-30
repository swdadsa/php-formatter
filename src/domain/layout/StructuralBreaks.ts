import { ParsedDocument } from "../formatting/Model";
import { DelimiterPair } from "./DelimiterPairs";
import { LayoutFacts, LayoutUnit } from "./LayoutModel";

/** Plans structural newlines independently of indentation and token spelling. */
export function structuralBreaks(units: readonly LayoutUnit[], pairs: ReadonlyMap<number, DelimiterPair>, facts: LayoutFacts, document: ParsedDocument, source: string): Map<number, string> {
  const gaps = new Map<number, string>();
  let previousHeaderGroup = "opening";
  for (let i = 1; i < units.length; i += 1) {
    const left = units[i - 1]!;
    const right = units[i]!;
    const block = facts.blocks.get(right.start);
    const leftBlock = facts.blocks.get(left.start);
    const closing = pairs.get(i);
    const headerPair = block?.headerOpen === undefined ? undefined : pairs.get(units.findIndex((unit) => unit.start === block.headerOpen));
    if (block) gaps.set(i, block.kind === "declaration" || block.kind === "function" && !(headerPair?.multiline ?? block.multilineHeader) ? "\n" : " ");
    if (leftBlock) gaps.set(i, "\n");
    if (closing?.close === i && closing.block) gaps.set(i, "\n");
    if (facts.statements.has(right.start) && left.kind !== "T_OPEN_TAG") gaps.set(i, "\n");
    const headerGroup = facts.headerGroups.get(right.start);
    if (headerGroup) {
      const attachedLineComment = previousHeaderGroup === "opening" && headerGroup === "remainder" && left.opaque === "comment" && !left.text.startsWith("/**");
      if (headerGroup !== previousHeaderGroup && !attachedLineComment) gaps.set(i, "\n\n");
      previousHeaderGroup = headerGroup;
    }
    if (["else", "elseif", "catch", "finally"].includes(right.text.toLowerCase()) && left.text === "}") gaps.set(i, " ");
    if (facts.doWhileTails.has(right.start) && left.text === "}") gaps.set(i, " ");
    if (facts.caseStarts.has(right.start) || facts.matchArms.has(right.start)) gaps.set(i, "\n");
    if (["caseColon", "alternativeColon"].includes(facts.roles.get(left.start) ?? "")) gaps.set(i, "\n");
    if (/^T_END(?:IF|FOR|FOREACH|WHILE|SWITCH|DECLARE)$/.test(right.kind) || ["else", "elseif"].includes(right.text.toLowerCase()) && facts.roles.get(left.start) !== undefined) gaps.set(i, "\n");
    if (facts.alternativeBranches.has(right.start)) gaps.set(i, "\n");
    const parent = pairs.get(i - 1);
    if (parent?.open === i - 1 && parent.multiline && !parent.block) gaps.set(i, "\n");
    if (closing?.close === i && closing.multiline && !closing.block) gaps.set(i, "\n");
    if (left.text === ",") {
      const containing = [...pairs.values()].filter((pair) => pair.open < i && pair.close >= i && pair.multiline && !pair.block)
        .sort((a, b) => b.open - a.open)[0];
      if (containing && !units.slice(containing.open + 1, i - 1).some((unit) => unit.opaque === "comment" && unit.text.startsWith("//"))) {
        // A comma belongs to the nearest pair, not a multiline ancestor of an inline array.
        const nearest = [...pairs.values()].filter((pair) => pair.open < i - 1 && pair.close >= i).sort((a, b) => b.open - a.open)[0];
        if (nearest?.open === containing.open) gaps.set(i, "\n");
      }
    }
    if (right.kind === "T_EXTENDS" || right.kind === "T_IMPLEMENTS") gaps.set(i, " ");
    if (facts.headerBreaks.has(right.start)) gaps.set(i, "\n");
    if (facts.headerJoins.has(right.start)) gaps.set(i, " ");
    if (leftBlock) gaps.set(i, "\n");
  }
  // Alternative branch keywords end the previous virtual body, even without a brace.
  for (const fact of document.syntax) {
    if (fact.kind === "if" && fact.edge === "alternate" && fact.attributes.shortForm) {
      const index = units.findIndex((unit) => unit.start === fact.start);
      if (index > 0) gaps.set(index, "\n");
    }
    if (fact.kind === "traituse") {
      const nextMember = document.syntax.find((next) => next.parent === fact.parent && next.edge === "body" && next.start >= fact.end);
      if (!nextMember || nextMember.kind === "traituse") continue;
      // Keep attached comments/attributes with the member, adding separation before them.
      let next = units.findIndex((unit) => unit.start >= fact.end);
      // A trailing ordinary comment belongs to the trait statement; PHPDoc belongs to the member.
      while (next > 0 && units[next]?.opaque === "comment" && !units[next]!.text.startsWith("/**") &&
          !/[\r\n]/.test(source.slice(units[next - 1]!.end, units[next]!.start))) next++;
      if (next > 0) gaps.set(next, "\n\n");
    }
  }
  return gaps;
}
