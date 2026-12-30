import { BackgroundFormatter, CancellationLike } from "../ports/BackgroundFormatter";
import { EditorFormatRequest } from "../types/editor";
import { FormatResult } from "../../domain/formatting/Model";

/** Applies editor policies without importing VS Code, Node, or concrete workers. */
export class FormatEditorSnapshot {
  constructor(private readonly background: BackgroundFormatter) {}

  /** Returns edits only for supported, trusted snapshots within a bounded request budget. */
  async execute({ snapshot, settings, reason, selectionRanges }: EditorFormatRequest, token: CancellationLike): Promise<FormatResult> {
    const skip = (message: string): FormatResult => ({ status: "skipped", text: snapshot.source, edits: [], diagnostics: [message] });
    if (!settings.enabled) return skip("Formatter disabled.");
    if (reason === "save" && !settings.formatOnSave) return skip("Extension save formatting disabled.");
    if (token.isCancellationRequested) return skip("Formatting cancelled.");
    if (!snapshot.trusted) return skip("Workspace trust is required.");
    if (snapshot.languageId !== "php" || !["file", "untitled"].includes(snapshot.scheme)) return skip("Unsupported document scheme or language.");
    if (snapshot.scheme === "untitled" && settings.gitChangedLinesOnly) return skip("Git mode requires a saved file path.");
    if (snapshot.source.length > 1024 * 1024) return skip("Document exceeds the source size limit.");
    const result = await this.background.format({ filePath: snapshot.filePath, source: snapshot.source, enabled: settings.enabled,
      gitChangedLinesOnly: settings.gitChangedLinesOnly, selectionRanges: selectionRanges?.map((range) => ({ ...range })),
      workspaceRoots: snapshot.workspaceRoots === undefined ? undefined : [...snapshot.workspaceRoots] }, token, reason === "save" ? 800 : 5000);
    return token.isCancellationRequested ? skip("Formatting cancelled.") : result;
  }
}
