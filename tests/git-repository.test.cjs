const assert = require("node:assert/strict");
const { test } = require("node:test");
const { fs, path, git, repository, write } = require("./gitHelpers.cjs");
const { GitRepository } = require("../dist/infrastructure/git/GitRepository");
const { GitProcess } = require("../dist/infrastructure/git/GitProcess");
const baseline = "<?php\n$a = 1;\n$b = 2;\n$c = 3;\n";

test("Git HEAD is compared against the editor buffer, including staged and unsaved changes", async (t) => {
  const root = await repository(t);
  const filePath = await write(root, "file.php", baseline);
  git(root, "add", "."); git(root, "commit", "-m", "baseline");
  await write(root, "file.php", baseline.replace("$a = 1", "$a=10"));
  git(root, "add", ".");
  const source = baseline.replace("$a = 1", "$a=10").replace("$c = 3", "$c=30");
  const result = await new GitRepository().inspect({ filePath, source });
  assert.equal(result.kind, "existing", JSON.stringify(result));
  assert.deepEqual(result.ranges, [{ startLine: 2, endLine: 2 }, { startLine: 4, endLine: 4 }]);
  assert.equal(await fs.readFile(filePath, "utf8"), baseline.replace("$a = 1", "$a=10"));
});

test("Git buffers reverted to HEAD are clean even when disk or index differs", async (t) => {
  const root = await repository(t);
  const filePath = await write(root, "file.php", baseline);
  git(root, "add", "."); git(root, "commit", "-m", "baseline");
  await write(root, "file.php", baseline.replace("1", "9")); git(root, "add", ".");
  const result = await new GitRepository().inspect({ filePath, source: baseline });
  assert.equal(result.kind, "existing"); assert.deepEqual(result.ranges, []);
});

test("Git new, untracked and unborn staged files are classified as whole documents", async (t) => {
  const root = await repository(t);
  const adapter = new GitRepository();
  const filePath = await write(root, "new.php", "<?php $x=1;\n");
  assert.equal((await adapter.inspect({ filePath, source: baseline })).kind, "new");
  git(root, "add", ".");
  assert.equal((await adapter.inspect({ filePath, source: baseline })).kind, "new");
  git(root, "commit", "-m", "baseline");
  const added = await write(root, "added.php", baseline); git(root, "add", ".");
  assert.equal((await adapter.inspect({ filePath: added, source: baseline })).kind, "new");
});

test("Git staged rename destinations retain their original HEAD baseline", async (t) => {
  const root = await repository(t);
  await write(root, "old.php", baseline); git(root, "add", "."); git(root, "commit", "-m", "baseline");
  const renamed = "中文 file\n[1].php";
  git(root, "mv", "old.php", renamed);
  const source = baseline.replace("$b = 2", "$b=20");
  const result = await new GitRepository().inspect({ filePath: path.join(root, renamed), source });
  assert.equal(result.kind, "existing", JSON.stringify(result));
  assert.deepEqual(result.ranges, [{ startLine: 3, endLine: 3 }]);
});

test("Git deletion-only hunks do not select the unchanged line beside a deletion", async (t) => {
  const root = await repository(t);
  const filePath = await write(root, "file.php", baseline); git(root, "add", "."); git(root, "commit", "-m", "baseline");
  const result = await new GitRepository().inspect({ filePath, source: baseline.replace("$b = 2;\n", "") });
  assert.equal(result.kind, "existing", JSON.stringify(result)); assert.deepEqual(result.ranges, []);
});

test("Git ignored, staged-deleted, binary, missing and symlink files are skipped", async (t) => {
  const root = await repository(t);
  await write(root, ".gitignore", "ignored/\n");
  const ignored = await write(root, "ignored/file.php", baseline);
  const filePath = await write(root, "file.php", baseline); git(root, "add", "."); git(root, "commit", "-m", "baseline");
  const adapter = new GitRepository();
  assert.equal((await adapter.inspect({ filePath: ignored, source: baseline })).code, "ignored");
  assert.equal((await adapter.inspect({ filePath, source: "\0" })).code, "binary");
  assert.equal((await adapter.inspect({ filePath: path.join(root, "absent.php"), source: baseline })).code, "missing-file");
  const linked = path.join(root, "link.php"); await fs.symlink(filePath, linked);
  assert.equal((await adapter.inspect({ filePath: linked, source: baseline })).code, "unsafe-path");
  git(root, "rm", "--cached", "file.php");
  assert.equal((await adapter.inspect({ filePath, source: baseline })).code, "deleted");
});

test("Git custom filters are skipped without running their clean command", async (t) => {
  const root = await repository(t);
  const filePath = await write(root, "file.php", baseline); git(root, "add", "."); git(root, "commit", "-m", "baseline");
  await write(root, ".gitattributes", "*.php filter=unsafe\n");
  git(root, "config", "filter.unsafe.clean", "exit 99");
  assert.equal((await new GitRepository().inspect({ filePath, source: baseline })).code, "unsupported-filter");
});

test("Git index conflicts are skipped even if the supplied buffer is valid PHP", async (t) => {
  const root = await repository(t);
  const filePath = await write(root, "file.php", baseline); git(root, "add", "."); git(root, "commit", "-m", "baseline");
  git(root, "checkout", "-b", "other"); await write(root, "file.php", baseline.replace("1", "8")); git(root, "commit", "-am", "other");
  git(root, "checkout", "main"); await write(root, "file.php", baseline.replace("1", "9")); git(root, "commit", "-am", "main");
  try { git(root, "merge", "other"); } catch { /* This fixture deliberately creates a real merge conflict. */ }
  assert.equal((await new GitRepository().inspect({ filePath, source: baseline })).code, "conflict");
});

test("Git workspace discovery handles subfolders, multiple repositories and nested roots", async (t) => {
  const a = await repository(t); const b = await repository(t);
  const inside = await write(a, "scope/a.php", baseline); await write(a, "outside.php", baseline);
  const second = await write(b, "b.php", baseline);
  const adapter = new GitRepository();
  const result = await adapter.listPhpCandidates([path.join(a, "scope"), b, path.join(a, "scope")]);
  assert.deepEqual(result.files, [inside, second].sort()); assert.deepEqual(result.diagnostics, []);
  assert.equal((await adapter.inspect({ filePath: inside, source: baseline, workspaceRoots: [b] })).code, "outside-workspace");
  const nested = path.join(a, "nested"); await fs.mkdir(nested); git(nested, "init", "-b", "main");
  const child = await write(nested, "child.php", baseline);
  const nestedResult = await adapter.inspect({ filePath: child, source: baseline });
  assert.equal(nestedResult.kind, "new"); assert.equal(nestedResult.repositoryRoot, nested);
  const roots = await adapter.listPhpCandidates([a, nested, b]);
  assert.equal(roots.files.filter((file) => file === child).length, 1);
});

test("Git linked worktrees use their own index and HEAD", async (t) => {
  const root = await repository(t);
  await write(root, "file.php", baseline); git(root, "add", "."); git(root, "commit", "-m", "baseline");
  const linked = path.join(root, "linked-worktree"); git(root, "worktree", "add", "-b", "linked", linked);
  const result = await new GitRepository().inspect({ filePath: path.join(linked, "file.php"), source: baseline.replace("2", "22") });
  assert.equal(result.kind, "existing", JSON.stringify(result)); assert.equal(result.repositoryRoot, linked);
  assert.deepEqual(result.ranges, [{ startLine: 3, endLine: 3 }]);
});

test("Git failures, output limits and invalid baseline encodings never produce a full-file fallback", async (t) => {
  const root = await repository(t); const filePath = await write(root, "file.php", baseline);
  assert.equal((await new GitRepository(new GitProcess("/does/not/exist")).inspect({ filePath, source: baseline })).code, "git-unavailable");
  assert.equal((await new GitRepository(new GitProcess("git", 10000, 1)).inspect({ filePath, source: baseline })).code, "too-large");
  assert.equal((await new GitRepository(undefined, 1).inspect({ filePath, source: baseline })).code, "too-large");
  await fs.writeFile(filePath, Buffer.from([0xff, 0xfe, 0x31])); git(root, "add", "."); git(root, "commit", "-m", "invalid utf8");
  assert.equal((await new GitRepository().inspect({ filePath, source: baseline })).code, "unsupported-encoding");
});

test("Git HEAD changes during inspection are rejected before handing scope to the formatter", async (t) => {
  const root = await repository(t); const filePath = await write(root, "file.php", baseline);
  git(root, "add", "."); git(root, "commit", "-m", "baseline");
  const real = new GitProcess(); let reads = 0;
  const runner = { async run(args, cwd) {
    const result = await real.run(args, cwd);
    if (args.includes("HEAD^{commit}") && ++reads === 2) result.stdout = Buffer.from("b".repeat(40) + "\n");
    return result;
  } };
  assert.equal((await new GitRepository(runner).inspect({ filePath, source: baseline })).code, "stale-repository");
});
