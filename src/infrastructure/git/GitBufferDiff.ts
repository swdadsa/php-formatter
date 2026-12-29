import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { LineRange } from "../../domain/formatting/Model";
import { parseChangedLines } from "../../domain/git/GitOutputParser";
import { GitRunner, gitText } from "./GitProcess";

/** Uses Git's established diff engine on private temporary copies of two immutable snapshots. */
export class GitBufferDiff {
  constructor(private readonly runner: GitRunner, private readonly temporaryRoot = tmpdir()) {}

  /** Never reads the current disk file as a replacement for the caller's editor buffer. */
  async ranges(baseline: string, source: string): Promise<LineRange[]> {
    if (baseline === source) return [];
    const directory = await mkdtemp(path.join(this.temporaryRoot, "php-formatter-diff-"));
    try {
      await chmod(directory, 0o700);
      const before = path.join(directory, "baseline.php");
      const after = path.join(directory, "buffer.php");
      await writeFile(before, baseline, { mode: 0o600 });
      await writeFile(after, source, { mode: 0o600 });
      const result = await gitText(this.runner, ["diff", "--no-index", "--no-ext-diff", "--no-textconv", "--no-renames", "--text", "--no-color", "--diff-algorithm=myers", "--no-indent-heuristic", "--unified=0", "--inter-hunk-context=0", "--output-indicator-new=+", "--output-indicator-old=-", "--output-indicator-context= ", "--", before, after], directory, [0, 1]);
      const ranges = parseChangedLines(result.text, source);
      if (result.code === 1 && ranges.length === 0 && !/^@@ .* \+\d+,0 @@/m.test(result.text)) throw new Error("Git returned differences without valid current-side hunks.");
      return ranges;
    } finally { await rm(directory, { recursive: true, force: true }); }
  }
}
