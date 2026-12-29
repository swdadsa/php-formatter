import { spawn } from "node:child_process";

export type GitProcessResult = { code: number; stdout: Buffer; stderr: Buffer };
export interface GitRunner {
  run(args: readonly string[], cwd: string): Promise<GitProcessResult>;
}

/** Provides stable failure codes without exposing document contents through process diagnostics. */
export class GitFailure extends Error {
  constructor(readonly code: string, message: string) { super(message); }
}

/** Runs bounded read-only Git commands without a shell, pager or inherited repository overrides. */
export class GitProcess implements GitRunner {
  constructor(private readonly executable = "git", private readonly timeoutMs = 10000, private readonly maximumBytes = 8 * 1024 * 1024,
    private readonly signal?: AbortSignal, private readonly observe?: (kind: "git-start" | "git-end", pid: number) => void) {}

  /** Waits for process closure, including after timeout/overflow termination. */
  run(args: readonly string[], cwd: string): Promise<GitProcessResult> {
    if (this.signal?.aborted) return Promise.reject(new GitFailure("cancelled", "Git command cancelled."));
    return new Promise((resolve, reject) => {
      const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")));
      env.GIT_OPTIONAL_LOCKS = "0";
      env.GIT_TERMINAL_PROMPT = "0";
      // check-ignore/check-attr already take literal paths and reject pathspec magic on Git 2.39.
      const literal = ["ls-files", "ls-tree", "diff"].includes(args[0] ?? "") ? ["--literal-pathspecs"] : [];
      const child = spawn(this.executable, ["--no-pager", "--no-optional-locks", ...literal, "-c", "core.fsmonitor=false", "-c", "core.autocrlf=false", ...args], {
        cwd, env, shell: false, stdio: ["ignore", "pipe", "pipe"],
      });
      let failure: GitFailure | undefined;
      if (child.pid) this.observe?.("git-start", child.pid);
      const cancel = () => { failure = new GitFailure("cancelled", "Git command cancelled."); child.kill("SIGKILL"); };
      this.signal?.addEventListener("abort", cancel, { once: true });
      if (this.signal?.aborted) cancel();
      let bytes = 0;
      const stdout: Buffer[] = [];
      const stderr: Buffer[] = [];
      const timer = setTimeout(() => { failure = new GitFailure("timeout", "Git command timed out."); child.kill("SIGKILL"); }, this.timeoutMs);
      const receive = (target: Buffer[]) => (chunk: Buffer) => {
        bytes += chunk.length;
        if (bytes > this.maximumBytes) { failure = new GitFailure("too-large", "Git command output exceeded the size limit."); child.kill("SIGKILL"); }
        else target.push(chunk);
      };
      child.stdout.on("data", receive(stdout));
      child.stderr.on("data", receive(stderr));
      child.on("error", (error: NodeJS.ErrnoException) => {
        failure = new GitFailure(error.code === "ENOENT" ? "git-unavailable" : "git-error", "Git executable could not be started.");
      });
      child.on("close", (code) => {
        clearTimeout(timer);
        this.signal?.removeEventListener("abort", cancel);
        if (child.pid) this.observe?.("git-end", child.pid);
        if (failure) reject(failure);
        else if (code === null) reject(new GitFailure("git-error", "Git command terminated without an exit code."));
        else resolve({ code, stdout: Buffer.concat(stdout), stderr: Buffer.concat(stderr) });
      });
    });
  }
}

/** Enforces expected exit codes and fatal UTF-8 decoding at the external boundary. */
export async function gitText(runner: GitRunner, args: readonly string[], cwd: string, expected: readonly number[] = [0]): Promise<{ code: number; text: string }> {
  const result = await runner.run(args, cwd);
  if (!expected.includes(result.code)) throw new GitFailure("git-error", `Git command failed with exit code ${result.code}.`);
  try { return { code: result.code, text: new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(result.stdout) }; }
  catch { throw new GitFailure("unsupported-encoding", "Git data is not valid UTF-8."); }
}
