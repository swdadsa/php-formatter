import { FormatResult, LineRange } from "../../domain/formatting/Model";
import { validateRanges } from "../../domain/formatting/EditPolicy";
import { intersectLineRanges } from "../../domain/scope/LineScope";
import { GitChangeProvider } from "../ports/GitChangeProvider";
import { FormatSource } from "./FormatSource";

export type FormatDocumentRequest = {
  filePath: string;
  source: string;
  enabled?: boolean;
  gitChangedLinesOnly?: boolean;
  selectionRanges?: readonly LineRange[];
  workspaceRoots?: readonly string[];
};

/** Coordinates Git settings and explicit selection around one immutable editor snapshot. */
export class FormatDocument {
  constructor(private readonly formatter: Pick<FormatSource, "execute">, private readonly git: GitChangeProvider) {}

  /** Never falls back to whole-file formatting after Git errors or absent repositories. */
  async execute({ source, filePath, enabled = true, gitChangedLinesOnly = true, selectionRanges, workspaceRoots }: FormatDocumentRequest): Promise<FormatResult> {
    const skip = (message: string): FormatResult => ({ status: "skipped", text: source, edits: [], diagnostics: [message] });
    if (!enabled) return skip("Formatter disabled.");
    const selection = selectionRanges?.map((range) => ({ ...range }));
    const roots = workspaceRoots ? [...workspaceRoots] : undefined;
    try {
      if (selection) validateRanges(selection);
      if (!gitChangedLinesOnly) return this.formatter.execute({ source, ranges: selection });
      const info = await this.git.inspect({ filePath, source, workspaceRoots: roots });
      if (info.kind === "skipped") return skip(`[${info.code}] ${info.message}`);
      const ranges = info.kind === "new" ? selection : intersectLineRanges(info.ranges, selection);
      if (ranges !== undefined && ranges.length === 0) return { status: "unchanged", text: source, edits: [], diagnostics: [] };
      return this.formatter.execute({ source, ranges, allowStructuralRanges: info.kind === "existing" });
    } catch {
      return skip("Could not establish a safe formatting scope.");
    }
  }
}
