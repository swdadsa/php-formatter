import { LayoutFacts, LayoutUnit } from "./LayoutModel";

const CONTROL = new Set(["if", "elseif", "while", "for", "foreach", "switch", "catch", "match"]);
const PAREN_KEYWORDS = new Set(["function", "use", "return", "throw", "echo", "print", "yield", "include", "include_once", "require", "require_once", "clone"]);
const MEMBER = new Set(["->", "?->", "::", "\\"]);
const CAST = /^T_(?:INT|DOUBLE|STRING|ARRAY|OBJECT|BOOL|UNSET)_CAST$/;

/** Chooses intra-line spacing from syntax roles; line breaks are handled separately. */
export function spaceBetween(left: LayoutUnit, right: LayoutUnit, facts: LayoutFacts): string {
  const a = left.text.toLowerCase();
  const b = right.text.toLowerCase();
  const ar = facts.roles.get(left.start);
  const br = facts.roles.get(right.start);
  if (ar === "typeColon" || ar === "namedColon") return " ";
  if (br === "typeColon" || br === "namedColon" || br === "caseColon" || br === "alternativeColon") return "";
  if (ar === "typeSeparator" || br === "typeSeparator" || ar === "nullable") return "";
  if (br === "nullable") return a === "(" || a === "," ? (a === "," ? " " : "") : " ";
  if (ar === "reference" || a === "..." || br === "postfix") return "";
  if (ar === "prefix") return "";
  if (ar === "ternary" && a === "?" && b === ":") return "";
  if (ar === "binary" || br === "binary" || ar === "ternary" || br === "ternary" || a === "=>" || b === "=>") return " ";
  if (MEMBER.has(a) || MEMBER.has(b)) return "";
  if (b === "," || b === ";") return "";
  if (a === ",") return " ";
  if (a === ";") return b === ")" || b === ";" ? "" : " ";
  if (["(", "[", "#["].includes(a) || [")", "]"].includes(b)) return "";
  if (CAST.test(left.kind)) return " ";
  if (b === "(") return !facts.names.has(left.start) && (CONTROL.has(a) || PAREN_KEYWORDS.has(a)) ? " " : "";
  if (b === "[") return /^(T_VARIABLE|T_STRING)$/.test(left.kind) && !PAREN_KEYWORDS.has(a) || [")", "]", "}"].includes(a) ? "" : " ";
  if (a === "{" || b === "}") return "";
  if (b === "{") return a.endsWith("\\") ? "" : " ";
  if (a === "}") return [";", ",", ")", "]"].includes(b) ? "" : " ";
  return " ";
}

/** Canonicalizes only approved keywords and PHP's single-token casts. */
export function unitText(unit: LayoutUnit, facts: LayoutFacts): string {
  if (unit.opaque) return unit.text;
  if (unit.kind === "T_OPEN_TAG") return "<?php";
  if (CAST.test(unit.kind)) {
    const cast = unit.text.replace(/\s/g, "").toLowerCase();
    return cast.replace("integer", "int").replace("boolean", "bool").replace(/(?:double|real)/, "float");
  }
  return facts.lowercase.has(unit.start) ? unit.text.toLowerCase() : unit.text;
}
