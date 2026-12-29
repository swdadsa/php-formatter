import { realpath } from "node:fs/promises";
import * as path from "node:path";
import { GitChangeProvider, PhpCandidateProvider } from "../../application/ports/GitChangeProvider";
import { GitChangeResult, GitDocumentRequest, PhpCandidateResult } from "../../application/types/git";
import { nulFields, parseIndex, parseNameStatus } from "../../domain/git/GitOutputParser";
import { GitBufferDiff } from "./GitBufferDiff";
import { canonicalPhpFile, isInside } from "./GitPaths";
import { GitFailure, GitProcess, GitRunner, gitText } from "./GitProcess";

/** Reads immutable HEAD/index plumbing without running working-tree content filters. */
export class GitRepository implements GitChangeProvider, PhpCandidateProvider {
  private readonly diff: GitBufferDiff;
  constructor(private readonly runner: GitRunner = new GitProcess(), private readonly maximumSourceBytes = 1024 * 1024, temporaryRoot?: string) {
    this.diff = new GitBufferDiff(runner, temporaryRoot);
  }

  /** Resolves new/existing/conflicted files and diffs HEAD directly against the supplied source. */
  async inspect(request: GitDocumentRequest): Promise<GitChangeResult> {
    const { filePath, source } = request;
    const workspaceRoots = request.workspaceRoots ? [...request.workspaceRoots] : undefined;
    try {
      this.checkText(source);
      const file = await canonicalPhpFile(filePath);
      if (workspaceRoots) {
        const roots = await Promise.all(workspaceRoots.map((root) => realpath(root)));
        if (!roots.some((root) => isInside(root, file))) throw new GitFailure("outside-workspace", "File is outside the supplied workspace roots.");
      }
      const root = await this.repositoryRoot(path.dirname(file));
      const relativePath = path.relative(root, file).split(path.sep).join("/");
      if (!isInside(root, file)) throw new GitFailure("unsafe-path", "File is outside the discovered repository.");
      const head = await this.head(root);
      const index = await this.index(root, relativePath);
      if (index.some((entry) => entry.stage !== 0)) throw new GitFailure("conflict", "Unmerged PHP files are skipped.");
      if (index.some((entry) => !["100644", "100755"].includes(entry.mode))) throw new GitFailure("unsafe-path", "Unsupported Git file mode.");
      const ignored = await gitText(this.runner, ["check-ignore", "--quiet", "--", relativePath], root, [0, 1]);
      if (ignored.code === 0) throw new GitFailure("ignored", "Git-ignored files are skipped.");
      const attributes = nulFields((await gitText(this.runner, ["check-attr", "-z", "filter", "--", relativePath], root)).text);
      if (attributes[2] && !["unspecified", "unset"].includes(attributes[2])) throw new GitFailure("unsupported-filter", "Git content-filtered files are skipped.");
      const staged = await this.stagedEntry(root, head, relativePath);
      if (staged?.status === "D") throw new GitFailure("deleted", "Staged-deleted files are skipped.");
      const baselinePath = staged?.previousPath ?? relativePath;
      const tree = head ? nulFields((await gitText(this.runner, ["ls-tree", "-z", head, "--", baselinePath], root)).text) : [];
      if (tree.length > 1) throw new GitFailure("git-error", "Ambiguous Git baseline path.");
      let result: GitChangeResult;
      if (!head || tree.length === 0) result = { kind: "new", repositoryRoot: root, relativePath, baselineRevision: head };
      else {
        const entry = /^(100644|100755) blob ([a-f0-9]{40,64})\t/.exec(tree[0]!);
        if (!entry) throw new GitFailure("unsafe-path", "Baseline is not a regular PHP blob.");
        const blob = entry[2]!;
        const size = (await gitText(this.runner, ["cat-file", "-s", blob], root)).text.trim();
        if (!/^\d+$/.test(size) || Number(size) > this.maximumSourceBytes) throw new GitFailure("too-large", "Git baseline exceeds the source size limit.");
        const baseline = (await gitText(this.runner, ["cat-file", "blob", blob], root)).text;
        this.checkText(baseline);
        result = { kind: "existing", repositoryRoot: root, relativePath, baselineRevision: head, ranges: await this.diff.ranges(baseline, source) };
      }
      if (await this.head(root) !== head || JSON.stringify(await this.index(root, relativePath)) !== JSON.stringify(index) ||
          JSON.stringify(await this.stagedEntry(root, head, relativePath)) !== JSON.stringify(staged)) throw new GitFailure("stale-repository", "Git HEAD or index state changed during inspection; retry formatting.");
      return result;
    } catch (error) {
      return { kind: "skipped", code: error instanceof GitFailure ? error.code : "git-error", message: error instanceof GitFailure ? error.message : "Could not obtain a reliable Git scope." };
    }
  }

  /** Enumerates tracked and untracked PHP candidates without reading current PHP contents. */
  async listPhpCandidates(workspaceRoots: readonly string[], cancelled: () => boolean = () => false): Promise<PhpCandidateResult> {
    const files = new Set<string>();
    const diagnostics: string[] = [];
    const repositories = new Map<string, string[]>();
    for (const workspace of workspaceRoots) {
      if (cancelled()) return { files: [], diagnostics: ["Candidate discovery cancelled."] };
      try {
        const canonical = await realpath(workspace);
        const root = await this.repositoryRoot(canonical);
        repositories.set(root, [...(repositories.get(root) ?? []), canonical]);
      } catch { diagnostics.push(`Cannot discover Git repository for workspace: ${workspace}`); }
    }
    for (const [root, scopes] of repositories) {
      if (cancelled()) return { files: [], diagnostics: ["Candidate discovery cancelled."] };
      try {
        const paths = nulFields((await gitText(this.runner, ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], root)).text);
        for (const relative of paths) {
          if (cancelled()) return { files: [], diagnostics: ["Candidate discovery cancelled."] };
          if (!/\.php$/i.test(relative)) continue;
          try {
            const file = await canonicalPhpFile(path.join(root, relative));
            if (scopes.some((scope) => isInside(scope, file)) && await this.repositoryRoot(path.dirname(file)) === root) files.add(file);
          } catch { /* Missing, linked or unsafe candidates are intentionally excluded. */ }
        }
      } catch { diagnostics.push(`Cannot enumerate PHP candidates in repository: ${root}`); }
    }
    return { files: [...files].sort(), diagnostics };
  }

  /** Uses fatal decoding and conservative size/binary limits before parsing or diffing. */
  private checkText(source: string): void {
    if (source.includes("\0")) throw new GitFailure("binary", "Binary PHP buffers are skipped.");
    if (Buffer.byteLength(source, "utf8") > this.maximumSourceBytes) throw new GitFailure("too-large", "PHP source exceeds the size limit.");
    if (Buffer.from(source, "utf8").toString("utf8") !== source) throw new GitFailure("unsupported-encoding", "PHP source contains invalid Unicode.");
  }

  /** Discovers canonical repository roots, including linked worktrees and nested repositories. */
  private async repositoryRoot(directory: string): Promise<string> {
    const result = await gitText(this.runner, ["rev-parse", "--show-toplevel"], directory, [0, 128]);
    if (result.code !== 0) throw new GitFailure("not-repository", "Git-only mode requires a repository.");
    return realpath(result.text.replace(/\n$/, ""));
  }

  /** Distinguishes a genuine unborn branch from a corrupt/detached invalid HEAD. */
  private async head(root: string): Promise<string | null> {
    const result = await gitText(this.runner, ["rev-parse", "--verify", "--quiet", "HEAD^{commit}"], root, [0, 1, 128]);
    if (result.code === 0 && /^[a-f0-9]{40,64}\n$/.test(result.text)) return result.text.slice(0, -1);
    const branch = await gitText(this.runner, ["symbolic-ref", "--quiet", "HEAD"], root, [0, 1, 128]);
    if (branch.code === 0 && (await gitText(this.runner, ["show-ref", "--verify", "--quiet", branch.text.replace(/\n$/, "")], root, [0, 1])).code === 1) return null;
    throw new GitFailure("git-error", "Git HEAD could not be resolved safely.");
  }

  /** Includes object IDs so concurrent staging cannot be mistaken for the original index snapshot. */
  private async index(root: string, relative: string): Promise<ReturnType<typeof parseIndex>> {
    const raw = (await gitText(this.runner, ["ls-files", "--stage", "-z", "--", relative], root)).text;
    return parseIndex(raw);
  }

  /** Includes rename origins in the final snapshot check, not only destination blob identities. */
  private async stagedEntry(root: string, head: string | null, relative: string): Promise<ReturnType<typeof parseNameStatus>[number] | undefined> {
    if (!head) return undefined;
    const output = await gitText(this.runner, ["diff", "--cached", "--no-ext-diff", "--no-textconv", "--find-renames", "--name-status", "-z", head, "--"], root);
    return parseNameStatus(output.text).find((entry) => entry.path === relative);
  }
}
