import * as vscode from "vscode";
import { FormatEditorSnapshot } from "./application/useCases/FormatEditorSnapshot";
import { WorkerFormatter } from "./infrastructure/workers/WorkerFormatter";
import { GitRepository } from "./infrastructure/git/GitRepository";
import { GitProcess } from "./infrastructure/git/GitProcess";
import { EditorController } from "./presentation/EditorController";
import { readSettings } from "./infrastructure/config/VscodeConfig";
import { openPhpDocument } from "./infrastructure/vscode/OpenPhpDocument";

/** Keeps VS Code dependencies out of the reusable CLI/core composition root. */
export function createEditorServices(): vscode.Disposable[] {
  const output = vscode.window.createOutputChannel("PHP Formatter V2");
  const worker = new WorkerFormatter();
  const abort = new AbortController();
  const controller = new EditorController(new FormatEditorSnapshot(worker),
    new GitRepository(new GitProcess("git", 10000, 8 * 1024 * 1024, abort.signal)), output,
    { readSettings, openDocument: openPhpDocument }).register();
  return [output, worker, { dispose: () => abort.abort() }, controller];
}
