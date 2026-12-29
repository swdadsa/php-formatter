import { LayoutFacts, LayoutUnit } from "./LayoutModel";

/** Describes an immutable lexical pair and whether its own contents span lines. */
export type DelimiterPair = { open: number; close: number; multiline: boolean; block: boolean };
const CLOSE = new Map([["(", ")"], ["[", "]"], ["#[", "]"], ["{", "}"]]);

/** Matches delimiters once while ignoring all opaque payloads. */
export function matchDelimiters(source: string, units: readonly LayoutUnit[], facts: LayoutFacts): Map<number, DelimiterPair> {
  const pairs = new Map<number, DelimiterPair>();
  const stack: Array<{ index: number; multiline: boolean }> = [];
  for (let i = 0; i < units.length; i += 1) {
    const unit = units[i]!;
    if (i > 0 && stack.length > 0 && /\n/.test(source.slice(units[i - 1]!.end, unit.start))) {
      stack[stack.length - 1]!.multiline = true;
    }
    if (unit.opaque) continue;
    if (CLOSE.has(unit.text)) stack.push({ index: i, multiline: false });
    else if ([")", "]", "}"].includes(unit.text)) {
      const open = stack.pop();
      if (!open || CLOSE.get(units[open.index]!.text) !== unit.text) throw new Error("Unbalanced layout delimiters.");
      const pair = { open: open.index, close: i, multiline: open.multiline, block: facts.blocks.has(units[open.index]!.start) };
      pairs.set(open.index, pair);
      pairs.set(i, pair);
    }
  }
  if (stack.length > 0) throw new Error("Unclosed layout delimiters.");
  return pairs;
}
