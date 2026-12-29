import { parentPort, workerData } from "node:worker_threads";
import { createFormatter } from "../../container";
import { FormatDocument } from "../../application/useCases/FormatDocument";
import { FormatDocumentRequest } from "../../application/useCases/FormatDocument";
import { GitProcess } from "../git/GitProcess";
import { GitRepository } from "../git/GitRepository";

/** Runs one bounded formatting task with cooperative Git cancellation. */
async function main(): Promise<void> {
  const { request, temporaryRoot } = workerData as { request: FormatDocumentRequest; temporaryRoot: string };
  const abort = new AbortController();
  parentPort?.on("message", (message) => { if (message === "cancel") abort.abort(); });
  try {
    if (Buffer.byteLength(request.source, "utf8") > 1024 * 1024) throw new Error("Source too large.");
    const runner = new GitProcess("git", 10000, 8 * 1024 * 1024, abort.signal, (kind, pid) => parentPort?.postMessage({ kind, pid }));
    const workflow = new FormatDocument(createFormatter(), new GitRepository(runner, 1024 * 1024, temporaryRoot));
    const result = await workflow.execute(request);
    parentPort?.postMessage({ kind: "result", result });
  } catch {
    parentPort?.postMessage({ kind: "result", result: { status: "skipped", text: request.source, edits: [], diagnostics: ["Background formatter failed."] } });
  } finally { parentPort?.close(); }
}

void main();
