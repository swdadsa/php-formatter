import { PhpParser } from "../ports/PhpParser";
import { applyEdits, haveEquivalentTokens, validateEditScope, validateRanges } from "../../domain/formatting/EditPolicy";
import { FormatResult, FormattingPlanner, LineRange } from "../../domain/formatting/Model";
import { getUnsupportedReasons } from "../../domain/formatting/SupportedSyntaxPolicy";
import { verifyPsr12Output } from "../../domain/formatting/OutputVerification";
import { lineDiagnostics } from "../../domain/formatting/LineDiagnostics";

/** Defines caller-controlled scope without importing editor or Git APIs. */
export type FormatRequest = {
  source: string;
  enabled?: boolean;
  ranges?: readonly LineRange[];
  allowStructuralRanges?: boolean;
};

/** Coordinates syntax validation, pure planning, scope and output verification. */
export class FormatSource {
  /** Accepts syntax infrastructure through a port and pure formatting policy directly. */
  constructor(private readonly parser: PhpParser, private readonly planner: FormattingPlanner) {}

  /** Returns an immutable formatting result; never saves or partially applies failed work. */
  execute({ source, enabled = true, ranges, allowStructuralRanges = false }: FormatRequest): FormatResult {
    const skip = (message: string): FormatResult => ({
      status: "skipped", text: source, edits: [], diagnostics: [message],
    });
    if (!enabled) return skip("Formatter disabled.");
    try {
      if (ranges !== undefined) validateRanges(ranges);
      const parsed = this.parser.parse(source);
      if (!parsed.ok) return skip(`Invalid or unsupported PHP: ${parsed.message}`);
      const unsupportedReasons = getUnsupportedReasons(parsed.document, this.planner.profile);
      if (unsupportedReasons.length > 0) {
        return skip(unsupportedReasons.join(" "));
      }
      const edits = this.planner.plan(source, parsed.document, ranges, { allowStructuralRanges });
      validateEditScope(source, edits, ranges);
      if (edits.length === 0) return { status: "unchanged", text: source, edits, diagnostics: lineDiagnostics(source, ranges) };
      const text = applyEdits(source, edits);
      if (ranges !== undefined && !allowStructuralRanges &&
          JSON.stringify(source.match(/\r\n|\r|\n/g)) !== JSON.stringify(text.match(/\r\n|\r|\n/g))) {
        return skip("Range formatting attempted to change original line boundaries.");
      }
      const verified = this.parser.parse(text);
      if (!verified.ok || !(this.planner.profile === "psr12"
        ? verifyPsr12Output(source, parsed.document, text, verified.document)
        : haveEquivalentTokens(parsed.document.tokens, verified.document.tokens))) {
        return skip("Output verification rejected a syntax or non-whitespace token change.");
      }
      // Range diagnostics use original line numbers; structural edits may change output numbering.
      return { status: "formatted", text, edits, diagnostics: lineDiagnostics(ranges === undefined ? text : source, ranges) };
    } catch (error) {
      return skip(error instanceof Error ? error.message : "Formatting failed.");
    }
  }
}
