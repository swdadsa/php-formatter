import * as vscode from "vscode";
import { realpath } from "node:fs/promises";

/** Reuses dirty documents reached through canonical-parent aliases such as macOS /var. */
export async function openPhpDocument(file: string): Promise<vscode.TextDocument> {
  const matches: vscode.TextDocument[] = [];
  for (const document of vscode.workspace.textDocuments) {
    if (document.uri.scheme !== "file" || document.isClosed) continue;
    try { if (await realpath(document.uri.fsPath) === file) matches.push(document); }
    catch { /* A removed document cannot match an enumerated regular file. */ }
  }
  if (matches.length > 1) throw new Error("Ambiguous editor aliases for one PHP file.");
  if (matches[0]) return matches[0];
  return vscode.workspace.openTextDocument(vscode.Uri.file(file));
}
