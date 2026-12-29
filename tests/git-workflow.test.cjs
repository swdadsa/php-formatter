const assert = require("node:assert/strict");
const { test } = require("node:test");
const { FormatDocument } = require("../dist/application/useCases/FormatDocument");
const { createFormatter, createDocumentFormatter } = require("../dist/container");
const { validateEditScope } = require("../dist/domain/formatting/EditPolicy");
const { fs, path, git, repository, write } = require("./gitHelpers.cjs");

/** Supplies fixed Git ranges and asserts that the original source reaches inspection exactly once. */
function workflow(ranges, captured = []) {
  return new FormatDocument(createFormatter(), { async inspect(request) {
    captured.push(request);
    return { kind: "existing", repositoryRoot: "/repo", relativePath: "file.php", baselineRevision: "a".repeat(40), ranges };
  } });
}

test("Git workflow disabled/full-file settings avoid Git calls and never require a repository", async () => {
  const noGit = { async inspect() { throw new Error("Git must not run"); } };
  const formatter = new FormatDocument(createFormatter(), noGit);
  const source = "<?php $x=1;";
  const off = await formatter.execute({ filePath: "/outside/file.php", source, enabled: false });
  assert.equal(off.status, "skipped"); assert.equal(off.text, source);
  const full = await formatter.execute({ filePath: "/outside/file.php", source, gitChangedLinesOnly: false });
  assert.equal(full.text, "<?php\n\n$x = 1;\n");
});

test("Git workflow errors never widen to the whole file", async () => {
  const formatter = { execute() { throw new Error("Formatter must not run"); } };
  for (const git of [
    { async inspect() { return { kind: "skipped", code: "not-repository", message: "No repository" }; } },
    { async inspect() { throw new Error("Git crashed"); } },
  ]) {
    const result = await new FormatDocument(formatter, git).execute({ filePath: "/a.php", source: "<?php $x=1;" });
    assert.equal(result.status, "skipped"); assert.deepEqual(result.edits, []);
  }
});

test("Git workflow keeps unchanged and deletion-only scopes empty", async () => {
  const source = "<?php\n$x=1;\n";
  const result = await workflow([]).execute({ filePath: "/a.php", source });
  assert.equal(result.status, "unchanged"); assert.equal(result.text, source);
});

test("Git workflow formats new files wholly but honors an explicit selection", async () => {
  const formatter = new FormatDocument(createFormatter(), { async inspect() { return { kind: "new", repositoryRoot: "/repo", relativePath: "a.php", baselineRevision: null }; } });
  const source = "<?php\n$x=1;\n$y=2;\n";
  const full = await formatter.execute({ source, filePath: "/a.php" });
  assert.equal(full.text, "<?php\n\n$x = 1;\n$y = 2;\n");
  const selected = await formatter.execute({ source, filePath: "/a.php", selectionRanges: [{ startLine: 3, endLine: 3 }] });
  assert.equal(selected.text, "<?php\n$x=1;\n$y = 2;\n");
});

test("Git workflow captures the buffer once and intersects selections with Git changes", async () => {
  const captured = [];
  const formatter = workflow([{ startLine: 2, endLine: 2 }], captured);
  const source = "<?php\n$x=1;\n$y=2;\n";
  const result = await formatter.execute({ filePath: "/a.php", source, selectionRanges: [{ startLine: 3, endLine: 3 }] });
  assert.equal(result.status, "unchanged"); assert.equal(captured.length, 1); assert.equal(captured[0].source, source);
});

test("Git workflow snapshots selection values before asynchronous Git inspection", async () => {
  let complete;
  const selectionRanges = [{ startLine: 2, endLine: 2 }];
  const formatter = new FormatDocument(createFormatter(), { inspect() { return new Promise((resolve) => { complete = resolve; }); } });
  const pending = formatter.execute({ filePath: "/a.php", source: "<?php\n$x=1;\n$y=2;\n", selectionRanges });
  selectionRanges[0].startLine = 3; selectionRanges[0].endLine = 3;
  complete({ kind: "existing", repositoryRoot: "/repo", relativePath: "a.php", baselineRevision: "a".repeat(40), ranges: [{ startLine: 2, endLine: 3 }] });
  assert.equal((await pending).text, "<?php\n$x = 1;\n$y=2;\n");
});

test("Git workflow formats only a changed body line, not unrelated braces or sibling lines", async () => {
  const source = "<?php\nfunction f() {\n$x=1;\n$y=2;\n}\n";
  const ranges = [{ startLine: 3, endLine: 3 }];
  const result = await workflow(ranges).execute({ filePath: "/a.php", source });
  assert.equal(result.text, "<?php\nfunction f() {\n    $x = 1;\n$y=2;\n}\n");
  validateEditScope(source, result.edits, ranges);
});

test("Git workflow reflows a wholly changed inline block atomically within the changed row", async () => {
  const source = "<?php\nfunction f() {\nif($x){foo();}\n$y=2;\n}\n";
  const ranges = [{ startLine: 3, endLine: 3 }];
  const result = await workflow(ranges).execute({ filePath: "/a.php", source });
  assert.equal(result.text, "<?php\nfunction f() {\n    if ($x) {\n        foo();\n    }\n$y=2;\n}\n");
  validateEditScope(source, result.edits, ranges);
});

test("Git workflow skips reflow of partial constructs but still applies safe local spacing", async () => {
  const source = "<?php\nfunction f() {\nif($x)\n{\nfoo();\n}\n}\n";
  const ranges = [{ startLine: 3, endLine: 3 }];
  const result = await workflow(ranges).execute({ filePath: "/a.php", source });
  assert.equal(result.text, "<?php\nfunction f() {\n    if ($x)\n{\nfoo();\n}\n}\n");
  validateEditScope(source, result.edits, ranges);
});

test("Git header normalization requires the opening tag boundary in scope", async () => {
  const source = "<?PHP\n$x=1;\n";
  const bodyOnly = await workflow([{ startLine: 2, endLine: 2 }]).execute({ filePath: "/a.php", source });
  assert.equal(bodyOnly.text, "<?PHP\n$x = 1;\n");
  const header = await workflow([{ startLine: 1, endLine: 2 }]).execute({ filePath: "/a.php", source });
  assert.equal(header.text, "<?php\n\n$x = 1;\n");
  const inline = await workflow([{ startLine: 2, endLine: 2 }]).execute({ filePath: "/a.php", source: "<?PHP\n    IF($x){foo();}\n" });
  assert.equal(inline.text, "<?PHP\nif ($x) {\n    foo();\n}\n");
});

test("Direct range mode remains line-preserving, including mixed blank-line whitespace", () => {
  const source = "<?php\nfunction f() {\n \r\n\t\n$x=1;\n}\n";
  const result = createFormatter().execute({ source, ranges: [{ startLine: 5, endLine: 5 }] });
  assert.equal(result.text, "<?php\nfunction f() {\n \r\n\t\n    $x = 1;\n}\n");
});

test("Direct range mode preserves an unsupported multiline cast atomically", () => {
  const source = "<?php\n$x = ( int\n)$y;\n";
  const result = createFormatter().execute({ source, ranges: [{ startLine: 2, endLine: 3 }] });
  assert.equal(result.status, "skipped");
  assert.equal(result.text, source);
  assert.deepEqual(result.text.match(/\r\n|\r|\n/g), source.match(/\r\n|\r|\n/g));
});

test("Git real-repository workflow leaves both worktree and staged content untouched", async (t) => {
  const root = await repository(t);
  const original = "<?php\nfunction f() {\n    $x = 1;\n    $y = 2;\n}\n";
  const filePath = await write(root, "file.php", original); git(root, "add", "."); git(root, "commit", "-m", "baseline");
  const index = git(root, "show", ":file.php");
  const source = original.replace("$x = 1", "$x=5");
  const result = await createDocumentFormatter().execute({ filePath, source });
  assert.equal(result.text, source.replace("$x=5", "$x = 5"));
  assert.equal(await fs.readFile(filePath, "utf8"), original);
  assert.equal(git(root, "show", ":file.php"), index);
});

test("Git default mode outside a repository is skipped instead of formatting all lines", async (t) => {
  const root = await repository(t); await fs.rm(path.join(root, ".git"), { recursive: true });
  const filePath = await write(root, "file.php", "<?php $x=1;");
  const result = await createDocumentFormatter().execute({ filePath, source: "<?php $x=1;" });
  assert.equal(result.status, "skipped"); assert.match(result.diagnostics[0], /not-repository/);
});
