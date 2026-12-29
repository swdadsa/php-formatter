import * as vscode from "vscode";
import { createEditorServices } from "./editorContainer";

/** Activates our own formatting engine without calling another formatter extension. */
export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(...createEditorServices());
}
