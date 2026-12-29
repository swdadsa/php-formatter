import { ParsedDocument } from "../formatting/Model";
import { DelimiterPair } from "./DelimiterPairs";
import { LayoutFacts, LayoutUnit } from "./LayoutModel";
import { spaceBetween } from "./SpacingPolicy";

type Frame = { close: number | string; base: number; content: number; kind: string; caseActive?: boolean };
const ENDINGS = /^T_END(?:IF|WHILE|FOR|FOREACH|SWITCH|DECLARE)$/;

/** Calculates every desired gap using the same planned layout, before any edit is applied. */
export function renderGaps(source: string, units: readonly LayoutUnit[], pairs: ReadonlyMap<number, DelimiterPair>, facts: LayoutFacts,
  breaks: ReadonlyMap<number, string>, structural: boolean, document: ParsedDocument): string[] {
  const gaps = [""];
  const frames: Frame[] = [];
  let currentLineDepth = 0;
  const depth = () => {
    const frame = frames[frames.length - 1];
    return frame ? frame.content + (frame.caseActive ? 1 : 0) : 0;
  };
  for (let i = 0; i < units.length; i += 1) {
    const right = units[i]!;
    const left = units[i - 1];
    const original = source.slice(left?.end ?? 0, right.start);
    let targetDepth = depth();
    const top = frames[frames.length - 1];
    const isAlternativeBranch = facts.alternativeBranches.has(right.start) && typeof top?.close === "string";
    if ((ENDINGS.test(right.kind) || isAlternativeBranch) && typeof top?.close === "string") {
      const frame = frames.pop()!;
      targetDepth = frame.base;
      if (ENDINGS.test(right.kind) && frame.close !== right.kind) throw new Error("Mismatched alternative syntax layout.");
    }
    const pair = pairs.get(i);
    if (pair?.close === i) {
      const closing = frames[frames.length - 1];
      if (!closing || closing.close !== i) throw new Error("Mismatched closing layout frame.");
      targetDepth = closing.base;
    }
    if (facts.caseStarts.has(right.start)) {
      const activeSwitch = [...frames].reverse().find((frame) => frame.kind === "switch");
      if (activeSwitch) { activeSwitch.caseActive = false; targetDepth = activeSwitch.content; }
    }
    let gap = original;
    if (left) {
      const forced = structural ? breaks.get(i) : undefined;
      if (forced !== undefined) gap = forced;
      else if (!/[\r\n]/.test(original) && left.opaque !== "comment" && right.opaque !== "comment") gap = spaceBetween(left, right, facts);
      if (left.opaque === "comment" && /^(?:\/\/|#(?!\[))/.test(left.text) && !/[\r\n]/.test(gap)) gap = "\n";
      if (right.opaque === "comment" && !/[\r\n]/.test(gap) && gap.length === 0) gap = " ";
      if (left.kind === "T_OPEN_TAG") gap = structural ? "\n\n" : original;
    }
    const freshLine = /[\r\n]/.test(gap);
    if (freshLine || i === 0) {
      if (["->", "?->"].includes(right.text) && freshLine) targetDepth += 1;
      const inHeader = facts.headerRanges.some((range) => right.start > range.start && right.start < range.end);
      if (inHeader && !pair && !["T_EXTENDS", "T_IMPLEMENTS"].includes(right.kind) && frames.every((frame) => frame.kind !== "group")) targetDepth += 1;
      currentLineDepth = targetDepth;
      const lineBreaks = structural
        ? "\n".repeat(Math.min(2, (gap.match(/\n/g) ?? []).length))
        : (original.match(/\r\n|\n|\r/g) ?? []).join("");
      gap = lineBreaks + "    ".repeat(targetDepth);
    }
    gaps[i] = gap;
    if (pair?.close === i) frames.pop();
    if (pair?.open === i) {
      const block = facts.blocks.get(right.start);
      // Real blocks nest even on one original line; call/array grouping may share a line base.
      const enclosingBlock = [...frames].reverse().find((frame) => frame.kind !== "group");
      const blockDepth = enclosingBlock ? enclosingBlock.content + (enclosingBlock.caseActive ? 1 : 0) : 0;
      const base = block ? Math.max(currentLineDepth, blockDepth) : currentLineDepth;
      frames.push({ close: pair.close, base, content: base + 1, kind: block?.kind ?? "group" });
    }
    if (facts.roles.get(right.start) === "caseColon") {
      const activeSwitch = [...frames].reverse().find((frame) => frame.kind === "switch");
      if (activeSwitch) activeSwitch.caseActive = true;
    }
    if (facts.roles.get(right.start) === "alternativeColon") {
      const owner = document.syntax.filter((fact) => fact.attributes.shortForm && fact.start < right.start && fact.end > right.start)
        .sort((a, b) => b.start - a.start)[0];
      const kind = owner?.kind === "if" ? "if" : owner?.kind ?? "if";
      frames.push({ close: `T_END${kind.toUpperCase()}`, base: currentLineDepth, content: currentLineDepth + 1, kind: kind === "switch" ? "switch" : "alternative" });
    }
  }
  if (frames.length > 0) throw new Error("Unclosed layout frames.");
  return gaps;
}
