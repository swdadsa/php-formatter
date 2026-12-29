import { ParsedDocument } from "./Model";

const DEFERRED_NODES = new Set(["switch", "match", "label", "goto", "halt", "propertyhook"]);

/** Defines milestone-one capabilities without coupling the parser to product decisions. */
export function getUnsupportedReasons(document: ParsedDocument, profile?: "psr12"): string[] {
  const reasons: string[] = [];
  for (const feature of document.syntaxFeatures) {
    if (DEFERRED_NODES.has(feature) && !(profile === "psr12" && ["switch", "match"].includes(feature))) reasons.push(`Unsupported syntax: ${feature}.`);
    if (feature === "nonstandard-php-boundaries") {
      reasons.push("Only single-block pure PHP with a full opening tag is supported.");
    }
    if (feature === "alternative-syntax" && profile !== "psr12") reasons.push("Alternative syntax is deferred to the structured planner.");
    if (feature === "unbraced-control") reasons.push("Unsupported unbraced control body.");
    if (feature === "unbraced-alternate") reasons.push("Unsupported unbraced alternate body.");
  }
  return reasons;
}
