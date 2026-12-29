import { Worker } from "node:worker_threads";
import { chmod, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { BackgroundFormatter, CancellationLike } from "../../application/ports/BackgroundFormatter";
import { FormatResult } from "../../domain/formatting/Model";
import { FormatDocumentRequest } from "../../application/useCases/FormatDocument";

/** Owns per-request workers, child Git processes and private temporary snapshots. */
export class WorkerFormatter implements BackgroundFormatter {
  private readonly active = new Set<() => void>();
  private disposed = false;

  /** Cancels outstanding jobs when the extension is deactivated. */
  dispose(): void { this.disposed = true; for (const cancel of this.active) cancel(); }

  /** Never blocks the extension host while parsing; deadline/cancellation results carry no edits. */
  async format(request: FormatDocumentRequest, token: CancellationLike, timeoutMs: number): Promise<FormatResult> {
    const skip = (reason: string): FormatResult => ({ status: "skipped", text: request.source, edits: [], diagnostics: [reason] });
    if (this.disposed || token.isCancellationRequested) return skip("Formatting cancelled.");
    const root = await mkdtemp(path.join(tmpdir(), "php-formatter-job-"));
    let worker: Worker | undefined;
    try {
      await chmod(root, 0o700);
      if (this.disposed || token.isCancellationRequested) return skip("Formatting cancelled.");
      worker = new Worker(path.join(__dirname, "formatterWorker.js"), { workerData: { request, temporaryRoot: root } });
      const current = worker;
      return await new Promise<FormatResult>((resolve) => {
        let settled = false;
        let stopping = false;
        let force: ReturnType<typeof setTimeout> | undefined;
        const children = new Set<number>();
        const finish = (result: FormatResult) => {
          if (settled) return;
          settled = true; clearTimeout(timer); if (force) clearTimeout(force); subscription.dispose(); this.active.delete(cancel);
          for (const pid of children) { try { process.kill(pid, "SIGKILL"); } catch { /* Already exited. */ } }
          resolve(result);
        };
        const stop = (reason: string) => {
          if (stopping || settled) return;
          stopping = true; current.postMessage("cancel");
          force = setTimeout(() => finish(skip(reason)), 100);
        };
        const cancel = () => stop("Formatting cancelled.");
        const timer = setTimeout(() => stop("Formatting request timed out."), timeoutMs);
        const subscription = token.onCancellationRequested(cancel);
        this.active.add(cancel);
        current.on("message", (message) => {
          if (message.kind === "git-start") children.add(message.pid);
          else if (message.kind === "git-end") children.delete(message.pid);
          else if (message.kind === "result") finish(stopping ? skip("Formatting cancelled or timed out.") : message.result);
        });
        current.on("error", () => finish(skip("Background worker failed.")));
        current.on("exit", () => finish(skip("Background worker exited without a result.")));
        if (token.isCancellationRequested || this.disposed) cancel();
      });
    } finally {
      if (worker) await worker.terminate();
      await rm(root, { recursive: true, force: true });
    }
  }
}
