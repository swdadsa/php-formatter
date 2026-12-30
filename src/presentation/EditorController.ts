import * as vscode from "vscode";
import { FormatEditorSnapshot } from "../application/useCases/FormatEditorSnapshot";
import { EditorFormatRequest, FormatterSettings } from "../application/types/editor";
import { LineRange } from "../domain/formatting/Model";
import { PhpCandidateProvider } from "../application/ports/GitChangeProvider";
import { COMMANDS, EXTENSION_ID, EXTENSION_SECTION } from "../constants";

/** Supplies editor-specific I/O from the composition root rather than concrete adapters. */
export type EditorAdapters = {
  readSettings(document: vscode.TextDocument): FormatterSettings;
  openDocument(file: string): Promise<vscode.TextDocument>;
};

/** Translates VS Code snapshots and verified offset edits at the editor boundary. */
export class EditorController implements vscode.Disposable {
  private readonly registrations: vscode.Disposable[] = [];
  private readonly cancellation = new vscode.CancellationTokenSource();

  constructor(private readonly formatter: FormatEditorSnapshot, private readonly candidates: PhpCandidateProvider,
    private readonly output: vscode.OutputChannel, private readonly adapters: EditorAdapters) {}

  /** Registers independent providers and exactly one extension-owned save entrypoint. */
  register(): this {
    const selector = [{ language: "php", scheme: "file" }, { language: "php", scheme: "untitled" }];
    this.registrations.push(
      vscode.languages.registerDocumentFormattingEditProvider(selector, {
        provideDocumentFormattingEdits: (document, _options, token) => this.plan(document, "provider", token),
      }),
      vscode.languages.registerDocumentRangeFormattingEditProvider(selector, {
        provideDocumentRangeFormattingEdits: (document, range, _options, token) => this.plan(document, "provider", token, [{
          startLine: range.start.line + 1,
          endLine: Math.max(range.start.line + 1, range.end.line + (range.end.character === 0 ? 0 : 1)),
        }]),
      }),
      vscode.workspace.onWillSaveTextDocument((event) => {
        if (event.document.languageId !== "php") return;
        const native = vscode.workspace.getConfiguration("editor", { uri: event.document.uri, languageId: event.document.languageId });
        // When native save explicitly selects us, let its provider request be the sole entry.
        if (native.get<boolean>("formatOnSave", false) && native.get<string>("defaultFormatter") === EXTENSION_ID) return;
        event.waitUntil(this.plan(event.document, "save", this.cancellation.token));
      }),
      vscode.commands.registerCommand(COMMANDS.formatCurrentFile, async () => {
        const document = vscode.window.activeTextEditor?.document;
        if (document) await this.apply(document, this.cancellation.token);
      }),
      vscode.commands.registerCommand(COMMANDS.formatChangedFiles, () => this.formatChangedFiles()),
    );
    return this;
  }

  /** Cancels asynchronous requests before disposing editor registrations. */
  dispose(): void {
    this.cancellation.cancel(); this.cancellation.dispose();
    for (const registration of this.registrations) registration.dispose();
  }

  /** Discards results after typing, settings changes, cancellation or trust changes. */
  private async plan(document: vscode.TextDocument, reason: EditorFormatRequest["reason"], token: vscode.CancellationToken,
    selectionRanges?: readonly LineRange[], forceGit = false): Promise<vscode.TextEdit[]> {
    const settings = this.adapters.readSettings(document);
    const source = document.getText();
    const version = document.version;
    const folders = vscode.workspace.workspaceFolders;
    const workspaceRoots = folders?.length ? folders.filter((folder) => folder.uri.scheme === "file").map((folder) => folder.uri.fsPath) : undefined;
    let configurationChanged = false;
    const listener = vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration(EXTENSION_SECTION, document.uri)) configurationChanged = true;
    });
    try {
      const result = await this.formatter.execute({ reason, settings: forceGit ? { ...settings, gitChangedLinesOnly: true } : settings,
        selectionRanges, snapshot: { filePath: document.uri.fsPath, source, version, languageId: document.languageId,
          scheme: document.uri.scheme, trusted: vscode.workspace.isTrusted,
          workspaceRoots } }, token);
      if (token.isCancellationRequested || this.cancellation.token.isCancellationRequested || configurationChanged || document.isClosed ||
          document.version !== version || document.getText() !== source || !vscode.workspace.isTrusted) return [];
      if (settings.debug) this.output.appendLine(`${reason}: ${result.status}; ${result.diagnostics.join("; ")}`);
      if (reason === "command" && settings.showNotifications) void vscode.window.showInformationMessage(`PHP Formatter V2: ${result.status}${result.diagnostics[0] ? ` (${result.diagnostics[0]})` : ""}`);
      return result.edits.map((edit) => vscode.TextEdit.replace(new vscode.Range(document.positionAt(edit.start), document.positionAt(edit.end)), edit.replacement));
    } catch {
      this.output.appendLine("Formatting failed safely; no edits applied.");
      return [];
    } finally { listener.dispose(); }
  }

  /** Applies one version-bound workspace edit without saving or invoking other providers. */
  private async apply(document: vscode.TextDocument, token: vscode.CancellationToken, forceGit = false): Promise<void> {
    const version = document.version;
    const edits = await this.plan(document, "command", token, undefined, forceGit);
    if (!edits.length || token.isCancellationRequested || document.isClosed || document.version !== version) return;
    const batch = new vscode.WorkspaceEdit();
    batch.set(document.uri, edits);
    await vscode.workspace.applyEdit(batch);
  }

  /** Enumerates candidates but authorizes only HEAD-to-buffer changes, including dirty editors. */
  private async formatChangedFiles(): Promise<void> {
    if (!vscode.workspace.isTrusted) return;
    await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "Format changed PHP files", cancellable: true }, async (progress, token) => {
      const roots = (vscode.workspace.workspaceFolders ?? []).filter((folder) => folder.uri.scheme === "file").map((folder) => folder.uri.fsPath);
      const candidates = await this.candidates.listPhpCandidates(roots, () => token.isCancellationRequested || this.cancellation.token.isCancellationRequested);
      for (const diagnostic of candidates.diagnostics) this.output.appendLine(diagnostic);
      for (let index = 0; index < candidates.files.length; index++) {
        if (token.isCancellationRequested || this.cancellation.token.isCancellationRequested) break;
        progress.report({ message: `${index + 1}/${candidates.files.length}` });
        try { await this.apply(await this.adapters.openDocument(candidates.files[index]!), token, true); }
        catch { this.output.appendLine("A PHP candidate could not be opened; skipped."); }
      }
    });
  }

}
