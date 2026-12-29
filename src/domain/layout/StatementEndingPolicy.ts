import { LayoutFacts, LayoutUnit } from "./LayoutModel";

/** Rejects EOF termination that php-parser accepts but PHP itself requires a semicolon for. */
export function hasSafeStatementEnding(units: readonly LayoutUnit[], facts: LayoutFacts): boolean {
  const last = [...units].reverse().find((unit) => unit.opaque !== "comment" && unit.kind !== "T_CLOSE_TAG");
  if (!last || last.kind === "T_OPEN_TAG" || last.text === ";") return true;
  return last.text === "}" && [...facts.blocks.values()].some((block) =>
    block.close === last.start && ["declaration", "function", "control", "namespace", "switch"].includes(block.kind));
}
